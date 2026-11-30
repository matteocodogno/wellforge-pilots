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

  remove(id: number): boolean {
    return this.notes.delete(id);
  }

  search(text: string): Note[] {
    const q = text.toLowerCase();
    return this.list().filter((n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q));
  }
}
