import { describe, expect, it } from "vitest";
import {
  addStrip,
  BAR_PX,
  copyNameFor,
  freeLayoutName,
  hasStrip,
  removeStrip,
  STRIP_PX,
  type LayoutNode,
} from "../src/core/setup.ts";

function isNode(v: unknown): v is LayoutNode {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** The node with this id, anywhere in the tree. */
function find(tree: unknown, id: string): LayoutNode | undefined {
  if (!isNode(tree)) return undefined;
  if (tree.id === id) return tree;
  for (const c of Array.isArray(tree.children) ? tree.children : []) {
    const found = find(c, id);
    if (found) return found;
  }
  return undefined;
}

function childIds(n: unknown): unknown[] {
  return isNode(n) && Array.isArray(n.children)
    ? n.children.map((c) => (isNode(c) ? c.id : null))
    : [];
}

const STATUS: LayoutNode = {
  id: "status",
  type: "block",
  size: { px: 28 },
  content: { mod: "workspace-status" },
};

/** The shape of Herdr's shipped main layout (0.1.18), trimmed; parts can be swapped. */
function herdrMain(parts: { status?: LayoutNode | null; tabs?: LayoutNode } = {}): LayoutNode {
  const status = parts.status === undefined ? STATUS : parts.status;
  return {
    id: "root",
    type: "row",
    titlebar: "none",
    background: "chrome",
    children: [
      { id: "sidebar", type: "column", size: { px: 268 }, children: [] },
      {
        id: "work",
        type: "column",
        children: [
          parts.tabs ?? { id: "tabs", type: "block", size: { px: 42 }, content: { mod: "tabs" } },
          { id: "main", type: "block", content: { tab: "active" } },
          ...(status ? [status] : []),
        ],
      },
    ],
  };
}

describe("addStrip", () => {
  it("puts the strip at the right end of Herdr's status bar", () => {
    const placed = addStrip(herdrMain(), "cockpit");
    expect(placed?.where).toBe("status");
    expect(find(placed?.tree, "status")).toEqual({
      id: "status",
      type: "row",
      size: { px: 28 },
      resizable: false,
      children: [
        { id: "status-herdr", type: "block", content: { mod: "workspace-status" } },
        {
          id: "cockpit",
          type: "block",
          size: { px: STRIP_PX },
          content: { mod: "cockpit", props: { role: "strip" } },
        },
      ],
    });
    expect(hasStrip(placed?.tree, "cockpit")).toBe(true);
  });

  it("leaves the layout it was given alone, and every other part of it", () => {
    const before = herdrMain();
    const placed = addStrip(before, "cockpit");
    expect(before).toEqual(herdrMain());
    expect(placed?.tree.titlebar).toBe("none");
    expect(find(placed?.tree, "tabs")).toEqual(find(before, "tabs"));
  });

  it("does nothing when the strip is there already", () => {
    const once = addStrip(herdrMain(), "cockpit")?.tree;
    expect(addStrip(once, "cockpit")).toBeNull();
  });

  it("adds to a status row someone made themselves", () => {
    const mine: LayoutNode = {
      id: "status",
      type: "row",
      size: { px: 30 },
      children: [{ id: "mine", type: "block", content: { mod: "workspace-status" } }],
    };
    const placed = addStrip(herdrMain({ status: mine }), "cockpit");
    expect(childIds(find(placed?.tree, "status"))).toEqual(["mine", "cockpit"]);
  });

  it("gives a layout without a status bar a bar of its own along the bottom", () => {
    const placed = addStrip(herdrMain({ status: null }), "cockpit");
    expect(placed?.where).toBe("bottom");
    // The look stays on the top node; the old tree sits above Cockpit's bar.
    expect(placed?.tree).toMatchObject({ id: "cockpit-root", type: "column", titlebar: "none" });
    expect(childIds(placed?.tree)).toEqual(["root", "cockpit"]);
    expect(find(placed?.tree, "root")?.titlebar).toBeUndefined();
    expect(find(placed?.tree, "cockpit")).toMatchObject({
      size: { px: BAR_PX },
      content: { props: { role: "strip" } },
    });
  });

  it("picks ids nobody uses", () => {
    const taken = { id: "cockpit", type: "block", content: { mod: "x" } };
    const placed = addStrip(herdrMain({ tabs: taken }), "cockpit");
    expect(childIds(find(placed?.tree, "status"))).toEqual(["status-herdr", "cockpit-2"]);
  });
});

describe("removeStrip", () => {
  it("puts Herdr's status bar back exactly as it was", () => {
    const placed = addStrip(herdrMain(), "cockpit")?.tree;
    expect(removeStrip(placed, "cockpit")).toEqual(herdrMain());
  });

  it("unwraps the bottom bar's column too", () => {
    const placed = addStrip(herdrMain({ status: null }), "cockpit")?.tree;
    expect(removeStrip(placed, "cockpit")).toEqual(herdrMain({ status: null }));
  });

  it("does nothing when the strip isn't there", () => {
    expect(removeStrip(herdrMain(), "cockpit")).toBeNull();
  });
});

describe("freeLayoutName", () => {
  it("finds a name for a copy", () => {
    expect(freeLayoutName("main-cockpit", ["main"])).toBe("main-cockpit");
    expect(freeLayoutName("main-cockpit", ["main", "main-cockpit"])).toBe("main-cockpit-2");
  });
});

describe("copyNameFor", () => {
  it("names the copy after the layout", () => {
    expect(copyNameFor("main", ["main"])).toBe("main-cockpit");
    expect(copyNameFor("Herdr 98", [])).toBe("Herdr-98-cockpit");
  });

  it("can't reach outside the layouts folder", () => {
    expect(copyNameFor("../../etc/x", [])).toBe("etc-x-cockpit");
    expect(copyNameFor("..", [])).toBe("main-cockpit");
    expect(copyNameFor("", [])).toBe("main-cockpit");
  });
});
