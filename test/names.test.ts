import { describe, expect, it } from "vitest";
import { agentName, cleanTitle, type NameParts } from "../src/core/names.ts";

const parts = (over: Partial<NameParts>): NameParts => ({
  address: "t2f",
  paneName: null,
  tabName: "7",
  tabIndex: 7,
  title: "✳ Fix the login redirect",
  programName: "Claude Code",
  programKey: "claude",
  ...over,
});

describe("agentName", () => {
  it("prefers a name someone gave the pane, then the tab", () => {
    expect(agentName(parts({ paneName: "reviewer" }))).toBe("reviewer");
    expect(agentName(parts({ tabName: "fix login" }))).toBe("fix login");
  });

  it("uses the session's title for an unnamed tab", () => {
    expect(agentName(parts({}))).toBe("Fix the login redirect");
  });

  it.each(["t2f", "Claude Code", "~/projects/api", "/home/dev", "dev@host: ~", "✳ ", "claude"])(
    "falls back to the program for the title %j",
    (title) => {
      expect(agentName(parts({ title }))).toBe("Claude Code");
    },
  );
});

describe("cleanTitle", () => {
  it("drops leading status glyphs", () => {
    expect(cleanTitle("⠋ Building")).toBe("Building");
    expect(cleanTitle("✳ 日本語のタイトル")).toBe("日本語のタイトル");
    expect(cleanTitle("~/code")).toBe("~/code");
  });
});
