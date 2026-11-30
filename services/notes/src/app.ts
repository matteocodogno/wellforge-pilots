import express from "express";
import { NoteStore } from "./notes.js";

export function createApp(store = new NoteStore()) {
  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/notes", (req, res) => {
    const tag = typeof req.query.tag === "string" ? req.query.tag : undefined;
    res.json(store.list({ tag, includeArchived: req.query.archived === "true" }));
  });

  app.get("/notes/search", (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q : "";
    if (q.length < 2) {
      res.status(400).json({ error: "q must be at least 2 characters" });
      return;
    }
    res.json(store.search(q));
  });

  app.post("/notes", (req, res) => {
    const { title, body, tags } = req.body ?? {};
    if (typeof title !== "string" || title.trim() === "") {
      res.status(400).json({ error: "title is required" });
      return;
    }
    res.status(201).json(store.create(title, typeof body === "string" ? body : "", Array.isArray(tags) ? tags : []));
  });

  app.get("/notes/:id", (req, res) => {
    const note = store.get(Number(req.params.id));
    if (!note) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json(note);
  });

  app.post("/notes/:id/archive", (req, res) => {
    const note = store.archive(Number(req.params.id));
    if (!note) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json(note);
  });

  app.post("/tags/:from/rename", (req, res) => {
    const { to } = req.body ?? {};
    if (typeof to !== "string" || to.trim() === "") {
      res.status(400).json({ error: "to is required" });
      return;
    }
    res.json({ changed: store.renameTag(req.params.from, to) });
  });

  app.delete("/notes/:id",(req, res) => {
    if (!store.remove(Number(req.params.id))) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.status(204).end();
  });

  return app;
}
