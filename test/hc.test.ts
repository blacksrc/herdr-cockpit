import { describe, expect, it } from "vitest";
import { justStopped, refusalOf } from "../src/core/hc.ts";

const ran = (code: number, stderr: string, stdout = "") => ({ code, stdout, stderr });

describe("refusalOf", () => {
  it("is null when hc did it", () => {
    expect(refusalOf(ran(0, "", '{"address":"t1"}'))).toBeNull();
  });

  it("reads hc's own words out of its JSON", () => {
    const said =
      '{"error":{"hint":"nothing was typed","kind":"status_mismatch","message":"t1 is done, not working"}}\n';
    expect(refusalOf(ran(10, said))).toEqual({
      kind: "status_mismatch",
      why: "t1 is done, not working",
    });
  });

  it("shows anything else as it is", () => {
    expect(refusalOf(ran(-1, "  No such file or directory "))).toEqual({
      kind: null,
      why: "No such file or directory",
    });
    expect(refusalOf(ran(2, "", "usage: hc"))).toEqual({ kind: null, why: "usage: hc" });
    expect(refusalOf(ran(2, '{"error":{}}'))?.why).toBe('{"error":{}}');
    expect(refusalOf(ran(2, "[1]"))?.why).toBe("[1]");
    expect(refusalOf(ran(2, "null"))?.why).toBe("null");
    expect(refusalOf(ran(7, ""))).toEqual({ kind: null, why: "hc exited with 7" });
  });
});

describe("justStopped", () => {
  it("tells an agent that isn't at work any more from a real failure", () => {
    expect(justStopped({ kind: "status_mismatch", why: "" })).toBe(true);
    expect(justStopped({ kind: "blocked", why: "" })).toBe(true);
    expect(justStopped({ kind: "not_found", why: "" })).toBe(false);
    expect(justStopped({ kind: null, why: "" })).toBe(false);
  });
});
