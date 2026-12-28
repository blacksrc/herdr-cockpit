// Putting Cockpit into a layout, and taking it out again: its strip in the
// status bar, and the column at the side that its pages can open in.
// Pure: a layout tree in, a new tree out, for the layout's file or a copy's.
// Herdr's status bar is the block with id "status", or the one showing
// workspace-status; Cockpit turns it into a row of that block and its own
// strip. A layout without one gets a bar of Cockpit's own along the bottom.
// The column goes next to Files and Changes, or else next to the terminals.

import { SIDE } from "./place.ts";

export type LayoutNode = Record<string, unknown>;

/** The strip's width in the status bar, and the height of a bar of its own. */
export const STRIP_PX = 580;
export const BAR_PX = 30;
/** The id of the column Cockpit wraps a layout in to give it a bottom bar. */
const WRAP_ID = "cockpit-root";
/** The id of the row it wraps the terminals in when they have none, for its column beside them. */
const BESIDE_ID = "cockpit-beside";
/** What a node is made of; anything else on the top node is the layout's look. */
const NODE_KEYS = new Set(["id", "type", "size", "children", "content", "resizable"]);
/** How much room a node takes in the row or column it's in. */
const ROOM_KEYS = new Set(["size", "min", "max", "hidden"]);

function isNode(v: unknown): v is LayoutNode {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function kids(n: LayoutNode): LayoutNode[] {
  return Array.isArray(n.children) ? n.children.filter(isNode) : [];
}

function contentOf(n: LayoutNode): LayoutNode | null {
  return isNode(n.content) ? n.content : null;
}

function copy<T>(v: T): T {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a JSON round trip of JSON
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Is this block Cockpit's (the mod in `mod`), in this role? */
function hasRole(n: LayoutNode, mod: string, role: "strip" | "side"): boolean {
  const c = contentOf(n);
  const props = c && isNode(c.props) ? c.props : null;
  return n.type === "block" && c?.mod === mod && props?.role === role;
}

interface Found {
  node: LayoutNode;
  parent: LayoutNode | null;
}

/** The first node that `is` what's looked for, and the one it's in. */
function find(
  n: LayoutNode,
  is: (n: LayoutNode, parent: LayoutNode | null) => boolean,
  parent: LayoutNode | null = null,
): Found | null {
  if (is(n, parent)) return { node: n, parent };
  for (const k of kids(n)) {
    const found = find(k, is, n);
    if (found) return found;
  }
  return null;
}

export function hasStrip(tree: unknown, mod: string): boolean {
  return isNode(tree) && find(tree, (n) => hasRole(n, mod, "strip")) !== null;
}

/** Cockpit's column at the side: null when the layout has none. */
export function findSide(tree: unknown, mod: string): { id: string; hidden: boolean } | null {
  const side = isNode(tree) ? find(tree, (n) => hasRole(n, mod, "side")) : null;
  if (typeof side?.node.id !== "string") return null;
  return { id: side.node.id, hidden: side.node.hidden === true };
}

function ids(n: LayoutNode, out = new Set<string>()): Set<string> {
  if (typeof n.id === "string") out.add(n.id);
  for (const k of kids(n)) ids(k, out);
  return out;
}

function freeId(base: string, taken: Set<string>): string {
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  taken.add(id);
  return id;
}

function strip(mod: string, id: string, px: number): LayoutNode {
  return { id, type: "block", size: { px }, content: { mod, props: { role: "strip" } } };
}

function isHerdrStatus(n: LayoutNode): boolean {
  return contentOf(n)?.mod === "workspace-status";
}

/** `n` in a new row or column that takes over the keys `up` says, with `added` after it. */
function wrap(
  n: LayoutNode,
  outer: { id: string; type: "row" | "column" },
  added: LayoutNode,
  up: (key: string) => boolean,
): LayoutNode {
  const over: LayoutNode = {};
  const inner: LayoutNode = {};
  for (const [k, v] of Object.entries(n)) (up(k) ? over : inner)[k] = v;
  return { ...over, ...outer, children: [inner, added] };
}

/** Is this a row or column that `wrap` made? */
function isWrap(n: LayoutNode): boolean {
  return [WRAP_ID, BESIDE_ID].some((id) => n.id === id || String(n.id).startsWith(`${id}-`));
}

/** The tree without the blocks that are `gone`, and without what Cockpit made to hold them. */
function without(n: LayoutNode, gone: (n: LayoutNode) => boolean): LayoutNode {
  if (!Array.isArray(n.children)) return n;
  const before = kids(n);
  const left = before.filter((k) => !gone(k)).map((k) => without(k, gone));
  n.children = left;
  const only = left[0];
  if (only === undefined || left.length !== 1 || before.length === 1) return n;
  // A status row left with only Herdr's status is that block again.
  if (n.type === "row" && isHerdrStatus(only)) {
    const { id: _inner, size: _none, ...block } = only;
    return { ...block, id: n.id, ...(n.size === undefined ? {} : { size: n.size }) };
  }
  if (!isWrap(n)) return n;
  const { id: _id, type: _type, children: _children, ...over } = n;
  return { ...over, ...only };
}

export interface Placement {
  tree: LayoutNode;
  /** In Herdr's status bar, or a bar of its own along the bottom. */
  where: "status" | "bottom";
}

/** The layout with Cockpit's strip in its status bar; null when it's there already. */
export function addStrip(tree: unknown, mod: string): Placement | null {
  if (!isNode(tree) || hasStrip(tree, mod)) return null;
  const root = copy(tree);
  const taken = ids(root);
  const found = find(root, (n) => n.id === "status" || (n.type === "block" && isHerdrStatus(n)));

  if (found?.node.type === "row") {
    // Someone's own status row: Cockpit goes at its right end.
    found.node.children = [...kids(found.node), strip(mod, freeId("cockpit", taken), STRIP_PX)];
    return { tree: root, where: "status" };
  }
  if (found?.node.type === "block" && found.parent) {
    // The row takes the bar's place and height; Herdr's status fills what Cockpit leaves.
    const { size, id, ...rest } = found.node;
    const row: LayoutNode = {
      id: id ?? "status",
      type: "row",
      size: size ?? { px: BAR_PX },
      resizable: false,
      children: [
        { ...rest, id: freeId("status-herdr", taken) },
        strip(mod, freeId("cockpit", taken), STRIP_PX),
      ],
    };
    found.parent.children = kids(found.parent).map((k) => (k === found.node ? row : k));
    return { tree: root, where: "status" };
  }

  // No status bar: a bar of Cockpit's own along the bottom.
  const bar = strip(mod, freeId("cockpit", taken), BAR_PX);
  if (root.type === "column") {
    root.children = [...kids(root), bar];
    return { tree: root, where: "bottom" };
  }
  const outer = { id: freeId(WRAP_ID, taken), type: "column" } as const;
  return { tree: wrap(root, outer, bar, (k) => !NODE_KEYS.has(k)), where: "bottom" };
}

/** The layout without Cockpit's strip, put back as it was; null when it isn't there. */
export function removeStrip(tree: unknown, mod: string): LayoutNode | null {
  if (!isNode(tree) || !hasStrip(tree, mod)) return null;
  return without(copy(tree), (n) => hasRole(n, mod, "strip"));
}

/** The layout with Cockpit's column at the side, open and this wide; null when it's there already. */
export function addSide(tree: unknown, mod: string, width: number): LayoutNode | null {
  if (!isNode(tree) || findSide(tree, mod)) return null;
  const root = copy(tree);
  const taken = ids(root);
  const side: LayoutNode = {
    id: freeId("cockpit-side", taken),
    type: "block",
    size: { px: width },
    min: SIDE.min,
    max: SIDE.max,
    content: { mod, props: { role: "side" } },
  };
  // Files and Changes are in the column "panel", beside the terminals.
  const { node, parent } = find(root, (n, up) => n.id === "panel" && up?.type === "row") ??
    find(root, (n) => contentOf(n)?.tab !== undefined) ?? { node: root, parent: null };
  if (parent?.type === "row") {
    parent.children = kids(parent).flatMap((k) => (k === node ? [k, side] : [k]));
    return root;
  }
  const outer = { id: freeId(BESIDE_ID, taken), type: "row" } as const;
  if (parent === null) return wrap(root, outer, side, (k) => !NODE_KEYS.has(k));
  const row = wrap(node, outer, side, (k) => ROOM_KEYS.has(k));
  parent.children = kids(parent).map((k) => (k === node ? row : k));
  return root;
}

/** The layout without Cockpit's column at the side, put back as it was; null when it isn't there. */
export function removeSide(tree: unknown, mod: string): LayoutNode | null {
  if (!isNode(tree) || !findSide(tree, mod)) return null;
  return without(copy(tree), (n) => hasRole(n, mod, "side"));
}

/**
 * The name for a copy of a layout with Cockpit in it ("main-cockpit"), made
 * safe for a file name in the layouts folder and not in use yet.
 */
export function copyNameFor(layout: string, taken: readonly string[]): string {
  const safe = layout.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+/, "") || "main";
  return freeLayoutName(`${safe}-cockpit`, taken);
}

/** A layout name not in use yet: "main-cockpit", then "main-cockpit-2"… */
export function freeLayoutName(base: string, taken: readonly string[]): string {
  let name = base;
  for (let i = 2; taken.includes(name); i++) name = `${base}-${i}`;
  return name;
}
