import { describe, expect, it } from "vitest";
import pkg from "../../package.json";
import { RELEASE_NOTES } from "./releaseNotes";

describe("release notes", () => {
  it("has an entry for the current version, listed first", () => {
    expect(RELEASE_NOTES[0].version).toBe(pkg.version);
  });
});
