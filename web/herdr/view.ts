// Herdr's views for a browser: what runs a copy of Cockpit, draws it when it
// asks for that, and passes it the clicks and keys.

import { draw, keyEvent, pointerEvent, type Listener } from "./draw.ts";
import { Kept, paintPath, undrawn, type El, type Size } from "./elements.ts";

export interface Task {
  cancel(): void;
}
/** What a view can ask of Herdr while it's called. */
export interface Context {
  notify(view?: Kept): void;
  readonly new: (view: ViewClass, props: Props) => Kept;
  spawn(body: (cx: Context) => unknown, options?: { owner: null }): Task;
  sleep(ms: number): Promise<void>;
  readonly timer: { every(ms: number, then: (cx: Context) => void): Task };
  stop_propagation(): void;
  write_to_clipboard(text: string): void;
  focus_handle(): Focus;
  bind_keys(keys: readonly { keystroke: string; action: string; context?: string }[]): number;
}

/** A place the keyboard can go to. */
export class Focus {
  node: HTMLElement | null = null;
  focus(): void {
    this.node?.focus({ preventScroll: true });
  }
  is_focused(): boolean {
    return this.node?.contains(document.activeElement) ?? false;
  }
  release(): boolean {
    return true;
  }
}

export type Props = Record<string, unknown>;
export abstract class View {
  init(_props: Props | undefined, _cx: Context): void {}
  abstract render(cx: Context): El;
  close(_cx: Context): void {}
}

export type ViewClass = new () => View;

// ---- the window -----------------------------------------------------------------

/** The box that stands for Herdr's window. */
let screen: HTMLElement = document.body;
export function setScreen(el: HTMLElement): void {
  screen = el;
}
export const screenSize = (): Size => ({ width: screen.clientWidth, height: screen.clientHeight });
/** How much smaller the page shows it than it's drawn (on a phone). */
export const screenScale = (): number =>
  screen.getBoundingClientRect().width / (screen.offsetWidth || 1);

declare global {
  // Herdr's `window` is a global of its own; Cockpit asks two things of it.
  interface Window {
    paint_path: typeof paintPath;
    viewport_size: typeof screenSize;
  }
}
window.paint_path = paintPath;
window.viewport_size = screenSize;

// ---- copies ---------------------------------------------------------------------

/** The props of the copy that's running now. */
let current: Props = {};
export const currentProps = (): Props => current;

const running = new Set<Copy>();
/** Draws every copy again, as Herdr does when its theme or the layout changed. */
export function redraw(): void {
  for (const copy of running) copy.notify();
}

/** One running copy of a view, drawn in `into`. */
export class Copy implements Listener {
  private readonly view: View;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private open = true;
  private asked = false;
  private event: Event | null = null;
  private node: HTMLElement | null = null;
  private readonly cx: Context;

  constructor(
    Mod: new () => View,
    private readonly props: Props,
    private readonly into: HTMLElement,
  ) {
    this.cx = {
      notify: () => this.notify(),
      new: (Inner, given) => {
        const view = new Inner();
        view.init(given, this.cx);
        return new Kept(() => view.render(this.cx));
      },
      spawn: (body) => {
        Promise.resolve(this.run(() => body(this.cx))).catch(console.error);
        return { cancel() {} };
      },
      sleep: (ms) =>
        new Promise((done) => {
          const t = setTimeout(() => {
            this.timers.delete(t);
            done();
          }, ms);
          this.timers.add(t);
        }),
      timer: {
        every: (ms, then) => {
          const t = setInterval(() => this.run(() => then(this.cx)), ms);
          this.timers.add(t);
          return { cancel: () => clearInterval(t) };
        },
      },
      stop_propagation: () => this.event?.stopPropagation(),
      write_to_clipboard: (text) => void navigator.clipboard?.writeText(text).catch(() => {}),
      focus_handle: () => new Focus(),
      // Tab is the browser's.
      bind_keys: () => 0,
    };
    this.view = this.run(() => new Mod());
    this.run(() => this.view.init(props, this.cx));
    this.draw();
    running.add(this);
  }

  /** Runs `body` as this copy: `props()` answers for it. */
  private run<T>(body: () => T): T {
    const was = current;
    current = this.props;
    try {
      return body();
    } finally {
      current = was;
    }
  }

  notify(): void {
    if (this.asked || !this.open) return;
    this.asked = true;
    // Not on the next frame: a page in the background has none, and would fall behind.
    queueMicrotask(() => {
      this.asked = false;
      if (this.open) this.draw();
    });
  }

  private draw(): void {
    undrawn.clear();
    const node = draw(
      this.node,
      this.run(() => this.view.render(this.cx)),
      this,
    );
    // The keyboard goes to every control the panel builds, and would get lost on such a one.
    // It never goes to the status bar, which builds more than there's room for.
    if (this.props["role"] !== "strip")
      for (const { label } of undrawn) console.error(`"${label}" is built, but not shown`);
    if (node === this.node) return;
    this.node?.remove();
    this.into.append(node);
    this.node = node;
  }

  private hear(event: Event, body: () => void): void {
    this.event = event;
    try {
      this.run(body);
    } finally {
      this.event = null;
    }
  }
  clicked: Listener["clicked"] = (then, e, on) =>
    this.hear(e, () => then(pointerEvent(e, on, screen, screenScale()), this.cx));
  typed: Listener["typed"] = (then, e) => this.hear(e, () => then(keyEvent(e), this.cx));
  sized: Listener["sized"] = (then, size) => this.run(() => then(size, this.cx));

  close(): void {
    if (!this.open) return;
    this.open = false;
    running.delete(this);
    for (const t of this.timers) clearTimeout(t);
    this.run(() => this.view.close(this.cx));
    this.node?.remove();
  }
}
