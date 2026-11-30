export interface Note {
  id: number;
  title: string;
  body: string;
  tags: string[];
  createdAt: string;
  archived: boolean;
}

export class NoteStore {
  private notes = new Map<number, Note>();
  private nextId = 1;

  create(title: string, body: string, tags: string[] = []): Note {
    const note: Note = {
      id: this.nextId++,
      title: title.trim(),
      body,
      tags: [...new Set(tags.map((t) => t.toLowerCase()))],
      createdAt: new Date().toISOString(),
      archived: false,
    };
    this.notes.set(note.id, note);
    return note;
  }

  get(id: number): Note | undefined {
    return this.notes.get(id);
  }

  list(opts: { tag?: string; includeArchived?: boolean } = {}): Note[] {
    return [...this.notes.values()].filter(
      (n) => (opts.includeArchived || !n.archived) && (!opts.tag || n.tags.includes(opts.tag.toLowerCase())),
    );
  }

  archive(id: number): Note | undefined {
    const note = this.notes.get(id);
    if (!note) return undefined;
    note.archived = true;
    return note;
  }

  /**
   * Renames tag `from` to `to` on every note, archived ones included.
   * `from` is lower-cased (not trimmed). `to` is trimmed and lower-cased.
   * When a note already has `to`, `from` is removed and `to` keeps its position (merge).
   * Precondition: `to.trim()` is non-empty (the route rejects anything else with a 400).
   * Returns the number of notes whose tags changed. It is 0 when `from` and `to` normalize equal.
   */
  renameTag(from: string, to: string): number {
    const f = from.toLowerCase();
    const t = to.trim().toLowerCase();
    // Load-bearing: without it the merge branch below would drop the tag (plan R1, AC-3.4).
    if (f === t) return 0;
    let changed = 0;
    for (const note of this.notes.values()) {
      if (!note.tags.includes(f)) continue;
      note.tags = note.tags.includes(t)
        ? note.tags.filter((x) => x !== f)
        : note.tags.map((x) => (x === f ? t : x));
      changed++;
    }
    return changed;
  }

  remove(id: number): boolean {
    return this.notes.delete(id);
  }

  search(text: string): Note[] {
    const q = text.toLowerCase();
    return this.list().filter((n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q));
  }
}
