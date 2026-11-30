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
