// Putting Cockpit's strip into a layout's status bar, and taking it out again.
// Pure: a layout tree in (Herdr's layout()), a new tree out (for layout.set or
// a copy's file). Herdr's status bar is the block with id "status", or the one
// showing workspace-status; Cockpit turns it into a row of that block and its
// own strip. A layout without one gets a bar of Cockpit's own along the bottom.

export type LayoutNode = Record<string, unknown>;

/** The strip's width in the status bar, and the height of a bar of its own. */
export const STRIP_PX = 580;
export const BAR_PX = 30;
/** The id of the column Cockpit wraps a layout in to give it a bottom bar. */
const WRAP_ID = "cockpit-root";
/** What a node is made of; anything else on the top node is the layout's look. */
const NODE_KEYS = new Set(["id", "type", "size", "children", "content", "resizable"]);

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

/** Is this block Cockpit's strip (the mod in `mod`, with role "strip")? */
export function isStrip(n: LayoutNode, mod: string): boolean {
  const c = contentOf(n);
  const props = c && isNode(c.props) ? c.props : null;
  return n.type === "block" && c?.mod === mod && props?.role === "strip";
}

export function hasStrip(tree: unknown, mod: string): boolean {
  if (!isNode(tree)) return false;
  return isStrip(tree, mod) || kids(tree).some((k) => hasStrip(k, mod));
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

/** Herdr's status bar and where it sits. */
function findStatus(
  n: LayoutNode,
  parent: LayoutNode | null = null,
): { node: LayoutNode; parent: LayoutNode | null } | null {
  if (n.id === "status" || (n.type === "block" && isHerdrStatus(n))) return { node: n, parent };
  for (const k of kids(n)) {
    const found = findStatus(k, n);
    if (found) return found;
  }
  return null;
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
  const found = findStatus(root);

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
  const look: LayoutNode = {};
  const inner: LayoutNode = {};
  for (const [k, v] of Object.entries(root)) (NODE_KEYS.has(k) ? inner : look)[k] = v;
  return {
    tree: { ...look, id: freeId(WRAP_ID, taken), type: "column", children: [inner, bar] },
    where: "bottom",
  };
}

/** The layout without Cockpit's strip, put back as it was; null when it isn't there. */
export function removeStrip(tree: unknown, mod: string): LayoutNode | null {
  if (!isNode(tree) || !hasStrip(tree, mod)) return null;
  const root = copy(tree);

  const prune = (n: LayoutNode): LayoutNode => {
    if (!Array.isArray(n.children)) return n;
    const left = kids(n)
      .filter((k) => !isStrip(k, mod))
      .map(prune);
    n.children = left;
    // A status row left with only Herdr's status is that block again.
    const only = left[0];
    if (n.type === "row" && left.length === 1 && only && isHerdrStatus(only)) {
      const { id: _inner, size: _none, ...block } = only;
      return { ...block, id: n.id, ...(n.size === undefined ? {} : { size: n.size }) };
    }
    return n;
  };
  const out = prune(root);

  // Unwrap the column Cockpit put around a layout for its bottom bar.
  const inner = kids(out)[0];
  if (out.id === WRAP_ID && kids(out).length === 1 && inner) {
    const look: LayoutNode = {};
    for (const [k, v] of Object.entries(out)) if (!NODE_KEYS.has(k)) look[k] = v;
    return { ...look, ...inner };
  }
  return out;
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
