import type { Express } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("notes API", () => {
  it("creates and reads a note", async () => {
    const app = createApp();
    const created = await request(app).post("/notes").send({ title: "Hello", body: "world" });
    expect(created.status).toBe(201);
    const read = await request(app).get(`/notes/${created.body.id}`);
    expect(read.body.title).toBe("Hello");
  });

  it("rejects a note without a title", async () => {
    const res = await request(createApp()).post("/notes").send({ body: "x" });
    expect(res.status).toBe(400);
  });

  it("answers health", async () => {
    const res = await request(createApp()).get("/health");
    expect(res.body).toEqual({ status: "ok" });
  });
});

describe("POST /tags/:from/rename", () => {
  type NoteBody = { id: number; title: string; body: string; tags: string[]; createdAt: string; archived: boolean };

  async function seed(app: Express, title: string, tags: string[], archived = false): Promise<NoteBody> {
    const created = await request(app).post("/notes").send({ title, body: `${title} body`, tags });
    if (archived) await request(app).post(`/notes/${created.body.id}/archive`);
    return created.body;
  }
  // every note, archived ones included, in insertion order
  async function all(app: Express): Promise<NoteBody[]> {
    return (await request(app).get("/notes?archived=true")).body;
  }
  async function tagsOf(app: Express, id: number): Promise<string[]> {
    return (await request(app).get(`/notes/${id}`)).body.tags;
  }

  it("renames the tag on every note that has it (AC-1.1)", async () => {
    const app = createApp();
    const n1 = await seed(app, "n1", ["work", "a"]);
    const n2 = await seed(app, "n2", ["work"]);
    const n3 = await seed(app, "n3", ["b"]);

    const res = await request(app).post("/tags/work/rename").send({ to: "job" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ changed: 2 });
    expect(await tagsOf(app, n1.id)).toEqual(["job", "a"]);
    expect(await tagsOf(app, n2.id)).toEqual(["job"]);
    expect(await tagsOf(app, n3.id)).toEqual(["b"]);
  });

  it("renames on archived notes too and keeps them archived (AC-1.2)", async () => {
    const app = createApp();
    const archived = await seed(app, "old", ["work"], true);
    const live = await seed(app, "live", ["work"]);

    const res = await request(app).post("/tags/work/rename").send({ to: "job" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ changed: 2 });
    const a = (await request(app).get(`/notes/${archived.id}`)).body;
    const l = (await request(app).get(`/notes/${live.id}`)).body;
    expect(a.tags).toEqual(["job"]);
    expect(a.archived).toBe(true);
    expect(l.tags).toEqual(["job"]);
    expect(l.archived).toBe(false);
  });

  it("changes only tags and leaves notes without the tag unmodified (AC-1.3)", async () => {
    const app = createApp();
    await seed(app, "has", ["work", "a"]);
    await seed(app, "has not", ["b"], true);
    await seed(app, "no tags", []);
    const before = await all(app);

    const res = await request(app).post("/tags/work/rename").send({ to: "job" });

    expect(res.status).toBe(200);
    const after = await all(app);
    expect(after).toHaveLength(3);
    expect(after[0]).toEqual({ ...before[0], tags: ["job", "a"] });
    expect(after[1]).toEqual(before[1]);
    expect(after[2]).toEqual(before[2]);
  });

  it("puts the new tag where the old one was (AC-1.4)", async () => {
    const app = createApp();
    const n = await seed(app, "n", ["x", "work", "y"]);

    await request(app).post("/tags/work/rename").send({ to: "job" });

    expect(await tagsOf(app, n.id)).toEqual(["x", "job", "y"]);
  });

  it("moves the old tag's notes, archived or not, to the new tag in listings (AC-1.5)", async () => {
    const app = createApp();
    const archived = await seed(app, "old", ["work"], true);
    const live = await seed(app, "live", ["work"]);

    const res = await request(app).post("/tags/work/rename").send({ to: "job" });
    expect(res.status).toBe(200);

    const old = await request(app).get("/notes?tag=work&archived=true");
    expect(old.status).toBe(200);
    expect(old.body).toEqual([]);
    const renamed = await request(app).get("/notes?tag=job&archived=true");
    expect(renamed.body.map((n: NoteBody) => n.id)).toEqual([archived.id, live.id]);
  });

  it("merges into a tag the note already has, counting the note once (AC-2.1)", async () => {
    const app = createApp();
    const n = await seed(app, "n", ["a", "work", "job"]);

    const res = await request(app).post("/tags/work/rename").send({ to: "job" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ changed: 1 });
    expect(await tagsOf(app, n.id)).toEqual(["a", "job"]);
  });

  it("does not touch or count a note that has only the new tag (AC-2.2)", async () => {
    const app = createApp();
    await seed(app, "has job", ["job"]);
    await seed(app, "has work", ["work"]);
    const before = await all(app);

    const res = await request(app).post("/tags/work/rename").send({ to: "job" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ changed: 1 });
    expect((await all(app))[0]).toEqual(before[0]);

    const solo = createApp();
    await seed(solo, "has job", ["job"]);
    const soloBefore = await all(solo);
    const soloRes = await request(solo).post("/tags/work/rename").send({ to: "job" });
    expect(soloRes.status).toBe(200);
    expect(soloRes.body).toEqual({ changed: 0 });
    expect(await all(solo)).toEqual(soloBefore);
  });

  it("matches :from case-insensitively (AC-3.1)", async () => {
    const app = createApp();
    const n = await seed(app, "n", ["work"]);

    const res = await request(app).post("/tags/WORK/rename").send({ to: "job" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ changed: 1 });
    expect(await tagsOf(app, n.id)).toEqual(["job"]);
  });

  it("stores `to` trimmed and lower-cased (AC-3.2)", async () => {
    const app = createApp();
    const n = await seed(app, "n", ["work"]);

    const res = await request(app).post("/tags/work/rename").send({ to: "  Job " });

    expect(res.status).toBe(200);
    expect(await tagsOf(app, n.id)).toEqual(["job"]);
  });

  it("URL-decodes the :from segment (AC-3.3)", async () => {
    const app = createApp();
    const n = await seed(app, "n", ["my tag"]);

    const res = await request(app).post("/tags/my%20tag/rename").send({ to: "job" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ changed: 1 });
    expect(await tagsOf(app, n.id)).toEqual(["job"]);
  });

  it("answers 0 and changes nothing when from and to are the same tag once normalized (AC-3.4)", async () => {
    const app = createApp();
    await seed(app, "n", ["work"]);
    const before = await all(app);

    const res = await request(app).post("/tags/Work/rename").send({ to: " WORK " });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ changed: 0 });
    expect(await all(app)).toEqual(before);
  });

  it("answers 200 {changed:0} for a tag no note has, including an empty store (AC-4.4)", async () => {
    const empty = await request(createApp()).post("/tags/ghost/rename").send({ to: "job" });
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({ changed: 0 });

    const app = createApp();
    await seed(app, "a", ["work"]);
    await seed(app, "b", ["x"], true);
    const before = await all(app);
    const res = await request(app).post("/tags/ghost/rename").send({ to: "job" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ changed: 0 });
    expect(await all(app)).toEqual(before);
  });

  const badBody = { error: "to is required" };

  it("rejects a missing body, a missing `to` or a non-string `to` with 400 (AC-4.1)", async () => {
    const app = createApp();
    // no .send() at all: req.body stays undefined
    const noBody = await request(app).post("/tags/work/rename");
    expect(noBody.status).toBe(400);
    expect(noBody.body).toEqual(badBody);

    for (const body of [{}, { to: 5 }, { to: null }, { to: true }, { to: ["job"] }, { to: {} }]) {
      const res = await request(app).post("/tags/work/rename").send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body, JSON.stringify(body)).toEqual(badBody);
    }
  });

  it("rejects an empty or whitespace-only `to` with 400 (AC-4.2)", async () => {
    const app = createApp();
    for (const to of ["", "   "]) {
      const res = await request(app).post("/tags/work/rename").send({ to });
      expect(res.status, JSON.stringify(to)).toBe(400);
      expect(res.body, JSON.stringify(to)).toEqual(badBody);
    }
  });

  it("modifies nothing on a 400 and validates before looking at :from (AC-4.3)", async () => {
    const app = createApp();
    await seed(app, "a", ["work", "x"]);
    await seed(app, "b", ["work"], true);
    const before = await all(app);
    const bodies = [undefined, {}, { to: 5 }, { to: null }, { to: true }, { to: ["job"] }, { to: {} }, { to: "" }, { to: "   " }];

    for (const from of ["work", "ghost"]) {
      for (const body of bodies) {
        const req = request(app).post(`/tags/${from}/rename`);
        const res = await (body === undefined ? req : req.send(body));
        expect(res.status, `${from} ${JSON.stringify(body)}`).toBe(400);
        expect(res.body, `${from} ${JSON.stringify(body)}`).toEqual(badBody);
      }
    }
    expect(await all(app)).toEqual(before);
  });

  it("rejects a non-JSON Content-Type body with 400", async () => {
    const res = await request(createApp()).post("/tags/work/rename").set("Content-Type", "text/plain").send("to=job");
    expect(res.status).toBe(400);
    expect(res.body).toEqual(badBody);
  });

  it("rejects a JSON array body with 400", async () => {
    const res = await request(createApp()).post("/tags/work/rename").send(["job"]);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(badBody);
  });

  it("answers 0 and changes nothing when the same request is repeated (AC-4.5)", async () => {
    const app = createApp();
    await seed(app, "a", ["work"]);
    await seed(app, "b", ["work", "x"], true);
    const first = await request(app).post("/tags/work/rename").send({ to: "job" });
    expect(first.body).toEqual({ changed: 2 });
    const mid = await all(app);

    const again = await request(app).post("/tags/work/rename").send({ to: "job" });

    expect(again.status).toBe(200);
    expect(again.body).toEqual({ changed: 0 });
    expect(await all(app)).toEqual(mid);
  });
});
