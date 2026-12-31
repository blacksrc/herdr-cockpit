// A page of the panel from top to bottom, in lines. What scrolls can bring any
// one of its lines into sight for the keyboard, so a list is a line for each
// row, and a title is in one with what's right under it.

import { div, type Context, type NativeElement } from "gpui-kit";
import { v_flex } from "gpui-base";
import { MAX_ROWS } from "../core/place.ts";
import { boardNow } from "./keyboard.ts";
import { SIZE, SPACE } from "./tokens.ts";

export interface Shape {
  /**
   * The page scrolls as a whole: at the side, and in Settings. Any other is as
   * tall as what it shows, since Herdr sizes a window to that: on a short
   * screen its list gives way, and scrolls.
   */
  scrolls: boolean;
  /** Room above and below its lines, px. */
  pad: number;
  /** To size a window by them: told how tall a line is, window px, and how many there are. */
  sized?: { id: string; told: (line: number, height: number, lines: number, cx: Context) => void };
}

/** A list with its head, on top of its first row, and what a row of it looks like. */
interface List<T> {
  id: string;
  head: NativeElement;
  items: readonly T[];
  row: (item: T) => NativeElement;
  /** How tall a row is, px. */
  height: number;
  /** How much wider than the page's text the rows are on both sides, for their highlight, px. */
  reach: number;
}

export class Lines {
  private readonly lines: NativeElement[] = [];

  /** Starts after the top bar, whose controls don't scroll. */
  constructor(private readonly shape: Shape) {
    boardNow()?.line(null);
    this.push(div().flex_none().h(shape.pad), "top");
  }

  /** Adds a line under the last one, as another section, or `gap` px below it. */
  add(el: NativeElement, gap: number = SPACE.section, reach = 0): void {
    boardNow()?.line(this.shape.scrolls ? this.lines.length : null);
    this.push(this.under(gap, reach).flex_none().child(el));
  }

  /** Adds a list as a section: a line for each row, or a window's that scrolls. */
  list<T>({ id, head, items, row, height, reach }: List<T>): void {
    const [first, ...rest] = items;
    if (first === undefined) {
      this.add(head, SPACE.section, reach);
    } else if (this.shape.scrolls) {
      this.add(v_flex().child(head).child(row(first)), SPACE.section, reach);
      for (const item of rest) this.add(row(item), 0, reach);
    } else {
      this.add(head, SPACE.section, reach);
      const rows = items.map((item, i) => {
        const el = row(item);
        boardNow()?.line(i);
        return el;
      });
      this.give(this.rows(id, rows, height, MAX_ROWS), 0, reach);
    }
  }

  /** Adds what gives way on a short screen, since there are `rows` in it. */
  give(el: NativeElement, gap: number = SPACE.section, reach = 0): void {
    if (this.shape.scrolls) this.add(el, gap, reach);
    else this.push(this.under(gap, reach).flex_initial().min_h(0).child(el));
  }

  /** A list's rows, `height` px each: all of them, or in a window up to `most`, and then they scroll. */
  rows(id: string, rows: readonly NativeElement[], height: number, most: number): NativeElement {
    const list = v_flex()
      .id(id)
      .children([...rows]);
    if (this.shape.scrolls) return list;
    list
      .flex_initial()
      .min_h(0)
      // A scroll area needs a set height: with none it lays out at zero.
      .h(Math.min(rows.length, most) * height)
      .overflow_y_scrollbar();
    return boardNow()?.scrolls(list, rows.length) ?? list;
  }

  /** Puts them into the page's body. */
  into(body: NativeElement): NativeElement {
    // Its name has their number, so its height is told again when there are fewer.
    this.push(div().flex_none().h(this.shape.pad), `end-${this.lines.length}`);
    const el = body.children(this.lines);
    const board = this.shape.scrolls ? boardNow() : null;
    return board === null ? el : board.scrolls(el, this.lines.length);
  }

  private under(gap: number, reach: number): NativeElement {
    return v_flex()
      .px(SIZE.pad - reach)
      .pt(this.lines.length === 1 ? 0 : gap);
  }

  private push(el: NativeElement, name = String(this.lines.length)): void {
    const { sized } = this.shape;
    const line = this.lines.length;
    if (sized)
      el.id(`${sized.id}-${name}`).on_size_change((size, cx) =>
        sized.told(line, size.height, this.lines.length, cx),
      );
    this.lines.push(el);
  }
}
