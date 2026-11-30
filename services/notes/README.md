# notes

A small notes API (Express 5, TypeScript).

    pnpm install
    pnpm dev        # http://localhost:3000
    pnpm test

Endpoints: `GET /health`, `GET /notes[?tag=&archived=true]`, `GET /notes/search?q=`,
`POST /notes`, `GET /notes/:id`, `POST /notes/:id/archive`, `DELETE /notes/:id`, `POST /tags/:from/rename`.
