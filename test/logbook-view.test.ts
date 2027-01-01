import { describe, expect, it } from "vitest";
import { demoLogbook } from "../src/core/demo-logbook.ts";
import { DEMO_OPEN } from "../src/core/demo.ts";
import { dayKey } from "../src/core/history.ts";
import {
  emptyLogbook,
  nothingSpent,
  spentOn,
  type Conversation,
  type Logbook,
  type Spent,
} from "../src/core/logbook.ts";
import {
  FIRST_ASK,
  logbookModel,
  type Around,
  type Ask,
  type LogbookView,
} from "../src/core/logbook-view.ts";

// Friday 27 November 2026, 12:00 UTC (the tests run in UTC).
const NOW = Date.UTC(2026, 10, 27, 12) / 1000;
const DAY = 86_400;
const TODAY = "2026-11-27";
const YESTERDAY = "2026-11-26";
const LONG_AGO = "2026-11-10";

const AROUND: Around = { now: NOW, home: "/home/me", privacy: false, open: new Map() };

function book(more: Partial<Logbook>): Logbook {
  return { ...emptyLogbook(), scanned: true, ...more };
}

function talk(
  project: string,
  title: string | null,
  spent: Partial<Spent>,
  back = 0,
): Conversation {
  const day = [TODAY, YESTERDAY][back] ?? LONG_AGO;
  return {
    project,
    title,
    named: false,
    at: NOW - back * DAY,
    days: { [day]: { ...nothingSpent(), ...spent } },
  };
}

function view(b: Logbook, ask: Partial<Ask> = {}, around: Partial<Around> = {}): LogbookView {
  const m = logbookModel(b, { ...FIRST_ASK, ...ask }, { ...AROUND, ...around });
  if (m.view === null) throw new Error(`nothing to show: ${m.state}`);
  return m.view;
}

const TWO = book({
  projects: { a: { id: "1", dir: "/home/me/shop" }, b: { id: "2", dir: "/home/me/site" } },
  days: {
    [LONG_AGO]: { "1": [600, 9000] },
    [YESTERDAY]: { "1": [100, 1500], "2": [200, 3000] },
    [TODAY]: { "1": [96, 1000], "2": [4, 50] },
  },
  conversations: {
    s1: talk("1", "Checkout", { all: 600, big: 426, long: 200 }, 17),
    s2: talk("1", "Login", { all: 100 }, 1),
    s3: talk("2", null, { all: 200, cold: 60, breaks: 4 }, 1),
    s4: talk("1", "Search", { all: 96, big: 10 }),
    s5: talk("2", "It's old", { all: 4 }),
  },
});

/** So many conversations in one project, the last the biggest. */
const many = (count: number): Logbook =>
  book({
    projects: { a: { id: "1", dir: "/shop" } },
    days: { [TODAY]: { "1": [(count * (count + 1)) / 2, 1] } },
    conversations: Object.fromEntries(
      Array.from({ length: count }, (_, i) => [`s${i}`, talk("1", `T${i}`, { all: i + 1 })]),
    ),
  });

describe("the Logbook page", () => {
  it("waits for the first count, and says when there's nothing yet", () => {
    expect(logbookModel(null, FIRST_ASK, AROUND).state).toBe("counting");
    expect(logbookModel(emptyLogbook(), FIRST_ASK, AROUND).state).toBe("counting");
    expect(logbookModel(book({}), FIRST_ASK, AROUND).state).toBe("nothing");
  });

  it("shares the use out by project, the biggest first", () => {
    const v = view(TWO);
    expect(v.project).toBeNull();
    expect(v.rows.map((r) => [r.name, r.label, r.note])).toEqual([
      ["shop", "80%", null],
      ["site", "20%", null],
    ]);
    expect(v.rows[0]).toMatchObject({
      fraction: 1,
      tip: "~/shop: 11.5k new tokens on 3 days. Click for its conversations.",
      go: { kind: "project", project: "/home/me/shop" },
    });
    expect(v.rows[1]?.fraction).toBeCloseTo(204 / 796);
  });

  it("looks back as far as it's asked", () => {
    const labels = (span: Ask["span"]) => view(TWO, { span }).rows.map((r) => r.label);
    expect(labels("today")).toEqual(["96%", "4%"]);
    expect(labels("week")).toEqual(["51%", "49%"]);
    expect(labels("month")).toEqual(["80%", "20%"]);
    const none = view(book({ ...TWO, days: { [LONG_AGO]: { "1": [1, 1] } } }), { span: "week" });
    expect(none).toMatchObject({ rows: [], empty: "Nothing used in the last 7 days.", tip: null });
  });

  it("shares it out by conversation, with what made one dear in place of when it was used", () => {
    const v = view(TWO, { by: "conversations" });
    expect(v.rows.map((r) => [r.name, r.note, r.warn, r.label])).toEqual([
      ["Checkout", "shop", "71% over 200k tokens", "60%"],
      ["Untitled", "site", "went cold 4 times", "20%"],
      ["Login", "shop · yesterday", null, "10%"],
      ["Search", "shop · today", null, "10%"],
      ["It's old", "site · today", null, "<1%"],
    ]);
    expect(v.rows[0]?.tip).toMatch(/^Checkout, last used Tue 10 Nov\. 71% of it went to messages/);
  });

  it("opens a project: only its conversations, shared out among themselves", () => {
    const v = view(TWO, { project: "/home/me/site" });
    expect(v.project).toBe("site");
    expect(v.rows.map((r) => [r.name, r.note, r.warn, r.label])).toEqual([
      ["Untitled", "", "went cold 4 times", "98%"],
      ["It's old", "today", null, "2%"],
    ]);
    // One that's gone since: all of them.
    expect(view(TWO, { project: "/home/me/gone" }).project).toBeNull();
  });

  it("goes to a conversation that's open, and gives the command for one that isn't", () => {
    const rows = view(TWO, { by: "conversations" }, { open: new Map([["s4", "p7"]]) }).rows;
    const go = (name: string) => rows.find((r) => r.name === name)?.go;
    expect(go("Search")).toEqual({ kind: "focus", pane: "p7" });
    expect(go("Login")).toEqual({
      kind: "copy",
      command: "cd '/home/me/shop' && claude --resume s2",
    });
  });

  it("quotes the folder, and puts nothing but an id into a command", () => {
    const b = book({
      projects: { a: { id: "1", dir: "/home/me/it's $(here)" }, b: { id: "2", dir: null } },
      days: { [TODAY]: { "1": [3, 3], "2": [1, 1] } },
      conversations: {
        "s1; rm -rf ~": talk("1", "Bad", { all: 2 }),
        s2: talk("1", "Good", { all: 1 }),
        s3: talk("2", "No folder", { all: 1 }),
      },
    });
    const go = Object.fromEntries(view(b, { by: "conversations" }).rows.map((r) => [r.name, r.go]));
    expect(go.Bad).toBeNull();
    expect(go.Good).toMatchObject({
      command: "cd '/home/me/it'\\''s $(here)' && claude --resume s2",
    });
    expect(go["No folder"]).toMatchObject({ command: "claude --resume s3" });
  });

  it("shows the first eight, and the rest at a click", () => {
    // One more than eight isn't worth a click.
    expect(view(many(9), { by: "conversations" }).rows.map((r) => r.name)).toHaveLength(9);
    const v = view(many(20), { by: "conversations" });
    expect(v.rows).toHaveLength(9);
    expect(v.rows.at(-1)).toMatchObject({
      name: "12 more",
      label: "37%",
      go: { kind: "all", all: true },
    });
    const all = view(many(20), { by: "conversations", all: true });
    expect(all.rows).toHaveLength(21);
    expect(all.rows.at(-1)).toMatchObject({
      name: "Show fewer",
      label: "",
      go: { kind: "all", all: false },
    });
  });

  it("names nothing in privacy mode", () => {
    const projects = view(TWO, {}, { privacy: true });
    expect(projects.rows.map((r) => r.name)).toEqual(["Project 1", "Project 2"]);
    expect(projects.rows[0]?.tip).toBe(
      "Project 1: 11.5k new tokens on 3 days. Click for its conversations.",
    );
    const talks = view(TWO, { by: "conversations" }, { privacy: true });
    expect(talks.rows.slice(0, 2).map((r) => [r.name, r.note])).toEqual([
      ["Conversation 1", "Project 1"],
      ["Conversation 2", "Project 2"],
    ]);
    const inside = view(TWO, { project: "/home/me/shop" }, { privacy: true });
    const seen = JSON.stringify([projects, talks, inside], (key, v: unknown) =>
      key === "go" || key === "id" ? undefined : v,
    );
    expect(seen).not.toMatch(/shop|site|Checkout|Login|Search|It's|\/home/);
  });
});

/** What projects in these folders are called, in that order. */
function names(dirs: Array<string | null>, folders: string[] = []): string[] {
  const b = book({ days: { [TODAY]: {} } });
  dirs.forEach((dir, i) => {
    b.projects[folders[i] ?? `f${i}`] = { id: String(i + 1), dir };
    const day = b.days[TODAY];
    if (day) day[i + 1] = [100 - i, 1];
  });
  return view(b, { all: true }).rows.map((r) => r.name);
}

describe("projects", () => {
  it("go by their folder's name, with the one above where two are the same", () => {
    expect(names(["/home/me/work/app", "/home/me/play/app", "/home/me/site", "/home/me"])).toEqual([
      "work/app",
      "play/app",
      "site",
      "~",
    ]);
    expect(names(["/"])).toEqual(["/"]);
  });

  it("take in their worktrees, Claude Code's and Herdr's", () => {
    expect(
      names([
        "/home/me/shop/.claude/worktrees/fix-login",
        "/home/me/.herdr/worktrees/shop/checkout",
        "/home/me/shop",
        "/home/me/.herdr/worktrees/gone/a",
        "/home/me/.herdr/worktrees/gone/b",
      ]),
    ).toEqual(["shop", "gone"]);
  });

  it("go by Claude Code's name for the folder when no transcript named it", () => {
    expect(names([null, null], ["-home-me-old-shop", "-srv-app"])).toEqual([
      "old-shop",
      "-srv-app",
    ]);
  });

  it("too small to keep on a day are one line that doesn't open", () => {
    const b = book({ ...TWO, days: { [TODAY]: { "1": [90, 1], "0": [10, 5000] } } });
    expect(view(b).rows[1]).toMatchObject({
      name: "Smaller projects",
      tip: "5k new tokens on one day, in projects too small to list.",
      go: null,
    });
  });
});

/** TWO with an open conversation that used so much (0–1) of everything while it was long. */
const searching = (share: number): Logbook =>
  book({
    ...TWO,
    conversations: {
      ...TWO.conversations,
      s4: talk("1", "Search", { all: 96, long: share * 1000 }),
    },
  });

/** The tip after one conversation used 100. */
function tip(spent: Partial<Spent>, span: Ask["span"] = "month"): LogbookView["tip"] {
  const conversations = { s1: talk("1", "One", { all: 100, ...spent }) };
  return view(book({ ...TWO, days: { [TODAY]: { "1": [100, 1] } }, conversations }), { span }).tip;
}

describe("the tip", () => {
  it("is about the habit that costs the most, if it's worth a word", () => {
    expect(tip({ long: 9, cold: 4 })).toBeNull();
    expect(tip({ long: 18, cold: 7 })?.save).toBe("Save up to 18%");
    expect(tip({ long: 18, cold: 7 })?.how).toMatch(/^Long conversations are read again/);
    expect(tip({ long: 9, cold: 7 })?.save).toBe("Save up to 7%");
    expect(tip({ long: 18, cold: 30 })?.how).toMatch(/^After a long break/);
  });

  it("says nothing about a single day", () => {
    expect(tip({ long: 50 }, "today")).toBeNull();
    expect(tip({ long: 50 }, "week")).not.toBeNull();
  });

  it("names the conversation with the biggest part, and leads to them all", () => {
    expect(tip({ long: 18 })).toMatchObject({
      where: "In “One” alone it's 18%.",
      act: { label: "Show them", go: { kind: "conversations" } },
    });
    expect(view(TWO).tip?.where).toBe("In “Checkout” alone it's 20%.");
    // They're all there already.
    expect(view(TWO, { by: "conversations" }).tip?.act).toBeNull();
    expect(view(TWO, { project: "/home/me/shop" }).tip?.act).toBeNull();
  });

  it("begins with one that's open, if that one matters", () => {
    const open = new Map([["s4", "p7"]]);
    expect(view(searching(0.03), {}, { open }).tip).toMatchObject({
      save: "Save up to 23%",
      where: "In “Search”, which is open now, it's 3%.",
      act: { label: "Go to it", said: "Go to Search", go: { kind: "focus", pane: "p7" } },
    });
    expect(view(searching(0.03), { by: "conversations" }, { open }).tip?.act?.label).toBe(
      "Go to it",
    );
    expect(view(searching(0.01), {}, { open }).tip?.where).toBe("In “Checkout” alone it's 20%.");
  });

  it("names none when names are hidden", () => {
    expect(view(TWO, {}, { privacy: true }).tip?.where).toBe("In one conversation alone it's 20%.");
    const open = new Map([["s1", "p1"]]);
    const t = view(TWO, {}, { privacy: true, open }).tip;
    expect(t?.where).toBe("In one conversation, which is open now, it's 20%.");
    expect(t?.act?.said).toBe("Go to it");
  });

  it("is about one project's conversations inside it", () => {
    expect(view(TWO).tip?.save).toBe("Save up to 20%");
    expect(view(TWO, { project: "/home/me/site" }).tip?.save).toBe("Save up to 29%");
  });
});

describe("the sample", () => {
  const b = demoLogbook(NOW);

  it("is a year of days and a month of conversations, the same every time", () => {
    const days = Object.keys(b.days).toSorted();
    expect(days[0]?.slice(0, 7)).toBe("2025-11");
    expect(days.at(-1)).toBe(TODAY);
    expect(days.length).toBeGreaterThan(200);
    expect(demoLogbook(NOW + 60)).toBe(b);
    expect(demoLogbook(NOW + DAY)).not.toBe(b);
  });

  it("has conversations that add up to their projects", () => {
    for (const back of [0, 1, 9, 30]) {
      const day = dayKey(NOW - back * DAY);
      const sums: Record<string, number> = {};
      for (const c of Object.values(b.conversations))
        sums[c.project] = (sums[c.project] ?? 0) + spentOn(c, [day]).all;
      for (const [id, [weight]] of Object.entries(b.days[day] ?? {}))
        expect(sums[id]).toBeCloseTo(weight);
    }
  });

  it("fills the page, whatever it's asked", () => {
    const around = { home: "/home/you", open: DEMO_OPEN };
    const projects = view(b, {}, around);
    expect(projects.rows.map((r) => r.name)).toContain("shop-api");
    expect(projects.rows.length).toBeGreaterThan(3);
    expect(projects.tip).not.toBeNull();
    const talks = view(b, { by: "conversations" }, around);
    expect(talks.rows.some((r) => r.warn?.includes("over 200k tokens"))).toBe(true);
    expect(talks.rows.at(-1)?.go).toEqual({ kind: "all", all: true });
    const today = view(b, { by: "conversations", span: "today" }, around);
    expect(today.rows.filter((r) => r.go?.kind === "focus").length).toBeGreaterThan(2);
  });

  describe("with a day picked", () => {
    it("shows that day alone", () => {
      const v = view(TWO, { day: YESTERDAY });
      expect([v.day, v.choice, v.tip]).toEqual(["Thu 26 Nov", true, null]);
      expect(v.rows.map((r) => [r.name, r.label])).toEqual([
        ["site", "67%"],
        ["shop", "33%"],
      ]);
      expect(v.rows[0]?.tip).toBe("~/site: 3k new tokens. Click for its conversations.");
      const talks = view(TWO, { day: YESTERDAY, by: "conversations" });
      expect(talks.rows.map((r) => [r.name, r.label])).toEqual([
        ["Untitled", "67%"],
        ["Login", "33%"],
      ]);
      const inShop = view(TWO, { day: YESTERDAY, project: "/home/me/shop" });
      expect(inShop.rows.map((r) => [r.name, r.label])).toEqual([["Login", "100%"]]);
    });

    it("has only projects for a day whose conversations are gone", () => {
      const old = "2026-07-01";
      const long = book({ ...TWO, days: { ...TWO.days, [old]: { "1": [1, 100] } } });
      const v = view(long, { day: old, by: "conversations" });
      expect([v.day, v.choice]).toEqual(["Wed 1 Jul", false]);
      expect(v.rows.map((r) => [r.name, r.tip])).toEqual([
        ["shop", "~/shop: 100 new tokens. Click for its days."],
      ]);
      const inShop = view(long, { day: old, project: "/home/me/shop" });
      expect(inShop).toMatchObject({
        rows: [],
        empty: "Conversations are kept for a month. Older days show projects only.",
      });
    });

    it("says so when nothing was used", () => {
      expect(view(TWO, { day: "2026-11-25" }).empty).toBe("Nothing used on Wed 25 Nov.");
    });
  });
});
