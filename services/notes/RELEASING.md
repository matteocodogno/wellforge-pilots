# Releasing

How this project cuts a release. The generic procedure — preview, confirm, release, report —
is WellForge's: `/wellforge:release` in an agent session. This file holds only what is
specific to **this** project, and the team owns it.

Run release-it from this directory (`services/notes`); it tags `notes-v<version>` and writes
`CHANGELOG.md` from the Conventional Commits under this directory only:

    pnpm --package=release-it@^17 --package=@release-it/conventional-changelog@^8 dlx release-it

There were no release tags before adoption: the first release starts from `package.json`'s
version (0.3.0), and later versions come from the `notes-v*` tags.

**Commands go in `.release-it.json`, not here.** A step that is a command belongs in a
release-it hook, so it runs whenever anyone releases. This file is for what needs judgement,
and for the order a person has to respect.

## Before

- `pnpm test` and `pnpm lint` are green on the commit being released.

## After

- (none yet — notes is not deployed anywhere; e.g. "deploy to staging and smoke-test /health")

## Never

- Release from a branch other than `main` (release-it enforces it: `requireBranch`).
