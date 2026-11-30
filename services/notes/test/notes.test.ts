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

describe("renameTag", () => {
  it("renames the tag in place on every note that has it, archived ones included (AC-1.1, AC-1.2, AC-1.4)", () => {
    const s = new NoteStore();
    const n1 = s.create("n1", "", ["work", "a"]);
    const n2 = s.create("n2", "", ["work"]);
    const n3 = s.create("n3", "", ["b"]);
    const n4 = s.create("n4", "", ["x", "work", "y"]);
    s.archive(n2.id);

    expect(s.renameTag("work", "job")).toBe(3);

    expect(s.get(n1.id)?.tags).toEqual(["job", "a"]);
    expect(s.get(n2.id)?.tags).toEqual(["job"]);
    expect(s.get(n2.id)?.archived).toBe(true);
    expect(s.get(n3.id)?.tags).toEqual(["b"]);
    expect(s.get(n4.id)?.tags).toEqual(["x", "job", "y"]);
  });

  it("merges into a tag the note already has: no duplicate, `to` keeps its position, counted once (AC-2.1)", () => {
    const s = new NoteStore();
    const n = s.create("n", "", ["a", "work", "job"]);

    expect(s.renameTag("work", "job")).toBe(1);

    expect(s.get(n.id)?.tags).toEqual(["a", "job"]);
  });

  it("leaves a note that has `to` but not `from` untouched and uncounted (AC-2.2)", () => {
    const s = new NoteStore();
    const a = s.create("a", "", ["job"]);
    const b = s.create("b", "", ["work"]);
    const aTags = a.tags;

    expect(s.renameTag("work", "job")).toBe(1);

    expect(s.get(a.id)?.tags).toBe(aTags);
    expect(s.get(a.id)?.tags).toEqual(["job"]);
    expect(s.get(b.id)?.tags).toEqual(["job"]);
    expect(new NoteStore().renameTag("work", "job")).toBe(0);
    const only = new NoteStore();
    only.create("only", "", ["job"]);
    expect(only.renameTag("work", "job")).toBe(0);
  });

  it("is a no-op when from and to normalize equal: nothing changes, returns 0 (AC-3.4, guard for R1)", () => {
    const s = new NoteStore();
    const n = s.create("n", "", ["work"]);
    const tags = n.tags;

    expect(s.renameTag("Work", " WORK ")).toBe(0);

    expect(s.get(n.id)?.tags).toBe(tags);
    expect(s.get(n.id)?.tags).toEqual(["work"]);
  });

  it("changes only tags: other fields kept, notes without the tag keep the same array (AC-1.3)", () => {
    const s = new NoteStore();
    const touched = s.create("t", "body", ["work", "a"]);
    const other = s.create("o", "ob", ["b"]);
    const otherTags = other.tags;
    const before = structuredClone(touched);
    const otherBefore = structuredClone(other);

    s.renameTag("work", "job");

    expect(s.get(touched.id)).toEqual({ ...before, tags: ["job", "a"] });
    expect(s.get(other.id)?.tags).toBe(otherTags);
    expect(s.get(other.id)).toEqual(otherBefore);
  });
});
