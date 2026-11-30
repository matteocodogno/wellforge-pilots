import { describe, expect, it } from "vitest";
import { NoteStore } from "../src/notes.js";

describe("NoteStore", () => {
  it("creates notes with increasing ids and normalised tags", () => {
    const s = new NoteStore();
    const a = s.create("  First ", "body", ["Work", "work", "home"]);
    const b = s.create("Second", "");
    expect(a.id).toBe(1);
    expect(b.id).toBe(2);
    expect(a.title).toBe("First");
    expect(a.tags).toEqual(["work", "home"]);
  });

  it("filters by tag and hides archived notes", () => {
    const s = new NoteStore();
    s.create("a", "", ["x"]);
    const b = s.create("b", "", ["y"]);
    s.archive(b.id);
    expect(s.list({ tag: "X" }).map((n) => n.title)).toEqual(["a"]);
    expect(s.list().length).toBe(1);
    expect(s.list({ includeArchived: true }).length).toBe(2);
  });
});
