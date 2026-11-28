// What to call an agent in Cockpit's list, the way Herdr's own agents list
// does: a pane's or tab's own name if someone gave one, otherwise the
// terminal's live title (Claude Code sets it to the session's title), unless
// that title says nothing (an address, a path, the program's name).

export interface NameParts {
  address: string;
  paneName: string | null;
  tabName: string;
  tabIndex: number;
  title: string;
  programName: string;
  programKey: string;
}

/** A title without the status glyphs agents put in front ("✳ Fix login" → "Fix login"). */
export function cleanTitle(title: string): string {
  return title.replace(/^[^\p{L}\p{N}~/]+/u, "").trim();
}

export function agentName(a: NameParts): string {
  if (a.paneName) return a.paneName;
  const tabNamed = a.tabName !== String(a.tabIndex) && a.tabName !== a.programName;
  if (tabNamed) return a.tabName;
  const live = cleanTitle(a.title);
  const telling =
    live !== "" &&
    live !== a.address &&
    live !== a.programName &&
    live.toLowerCase() !== a.programKey &&
    !/^[~/]|^[A-Za-z]:\\/.test(live) &&
    !live.includes("@");
  return telling ? live : a.programName || a.tabName;
}
