---
spec: 20261203
status: draft
---

# Design: Product search by name prefix

Scope: US-3 and US-4 only (US-1/US-2 are API). Single surface: the search box on the existing
route `/` under the existing page `Title` (D5). No new route, navigation or dialog.
Behavior is fixed by spec and plan (`deriveSearchView`); this document fixes layout, copy,
announcements and focus only.

## Flows

**F1 Search (US-3: AC-3.1 to 3.5, 3.8 to 3.11).** Open `/` -> idle (hint, empty input, no
request) -> type -> loading starts at the first keystroke (strict AC-3.8, confirmed by the
maintainer: loading shows during every 300 ms debounce) -> one request after 300 ms of quiet
-> results (or empty, or error). Further typing returns to loading, never to old results.
Clearing or deleting to whitespace -> idle immediately, pending debounce and request discarded
(AC-3.9). Input stops accepting characters at 100 (AC-3.10); no message is shown, the cap is
silent by spec.

**F2 No match (AC-3.6).** Loading -> empty message with the trimmed prefix; no pagination.

**F3 Failure and retry (AC-3.7, AC-4.6).** Loading -> error alert + "Retry", no stale items.
Retry -> loading -> same request (same prefix and page index). Typing instead leaves the error
(loading, then new outcome).

**F4 Paging (US-4: AC-4.1 to 4.7).** Results with `totalPages > 1` -> Next/Previous. Activate
-> focus moves to the results region (see Accessibility), loading is shown with both buttons
disabled -> new page results ("Page X of Y", X 1-based). Changing the text resets to page 1
(AC-4.4). Page size is fixed at 20 and has no control (AC-4.7).

## Screens & states

One container (`ProductSearch`), stacked top to bottom: input (label + hint) -> results region.
The results region is always mounted, `tabIndex={-1}`, with a minimum height so the page does
not jump between states.

| State (`view.kind`) | Shows | Must not show |
|---|---|---|
| idle (AC-3.1, 3.2) | Input with label and hint | status, list, empty text, alert, pagination |
| loading (AC-3.4) | Inline `Loader` + "Searching..." (`role=status`, `aria-busy=true`). When paging, the pagination row stays visible with both buttons disabled (AC-4.5) | list, count, empty text, alert |
| results (AC-3.5) | Count line, list of names in API order, pagination row when `totalPages > 1` | status, alert |
| empty (AC-3.6) | Empty message with prefix | pagination, list |
| error (AC-3.7) | Alert + Retry button | list, count, pagination |

Pagination row (AC-4.1, 4.2): `Previous`, "Page X of Y", `Next`, in that order, one line, wrapping
under 360 px. Previous disabled on page 1; Next disabled on the last page. Hidden entirely
when `totalPages <= 1`.

Layout rules: Mantine components carry all visuals, Tailwind only for spacing and wrapping.
Long product names and a long echoed prefix use `break-words` (up to 100 characters with no
spaces must not overflow at 320 px). Names are plain text rows, not links (spec non-goal).

Loading flicker (plan R6): the loading indicator is small and in a fixed-height row, with no
fade or transition animation, so the repeated debounce-loading does not shift the layout. This
softens the look only; it does not delay or suppress the loading state.

Note: while a page request is in flight the pagination row shows the values of the previous
page (plan: placeholder data). That is accepted; the label updates when the page resolves.

### Copy strings (single language, English, as the scaffold)

| Where | String |
|---|---|
| Input label (accessible name) | `Search products by name` |
| Hint (input `description`, always visible) | `Matches start at the beginning of a product name, for example "app" finds "Apple Watch".` |
| Loading | `Searching...` (use the ellipsis character) |
| Count | `{n} products`, singular `1 product` |
| Empty | `No products start with "{prefix}"` (prefix is the trimmed text, rendered as a text node) |
| Error title/body | `Something went wrong while searching.` (the server message is never shown) |
| Retry | `Retry` |
| Pagination | `Previous`, `Next`, `Page {X} of {Y}` |
| Pagination landmark name | `Search results pages` |
| Live announcement, results | `{n} products. Page {X} of {Y}.` (page part only when `totalPages > 1`; `1 product.` singular) |
| Live announcement, empty | the empty message |

## Component inventory

Library in use: Mantine `@mantine/core` ^7.15 + `@mantine/hooks`, Tailwind v3 for layout only
(AGENTS.md, `frontend/package.json`). `frontend/src/` holds only `features/home/HomePage.tsx`
and `lib/`; there is no in-repo component to reuse beyond the page shell.

| Element | Component | Reuse / NEW |
|---|---|---|
| Page shell, title | `src/features/home/HomePage.tsx` (existing `Title`) | REUSE (placeholder `Text` swapped for `<ProductSearch />`, per plan) |
| Search input, label, hint, `maxLength` | Mantine `TextInput` `type="search"` | REUSE (library) |
| Layout stack/row | Mantine `Stack`, `Group`; Tailwind spacing | REUSE |
| Results list | Mantine `List` | REUSE |
| Count line, empty text, page label | Mantine `Text` | REUSE |
| Loading spinner | Mantine `Loader` | REUSE |
| Error | Mantine `Alert` (renders `role="alert"`) + `Button` | REUSE |
| Previous / Next | Mantine `Button` (not `Pagination`: it offers page-number jumps, a non-goal) | REUSE |
| Pagination landmark | `<nav aria-label>` wrapper | in `SearchPagination` |
| `ProductSearch`, `SearchResults`, `SearchPagination`, `SearchStatus`, `SearchEmpty`, `SearchError` | feature slice | NEW (plan inventory; nothing in the repo fits) |
| `SearchAnnouncer` (persistent visually hidden live region, Mantine `VisuallyHidden` inside) | feature slice component | NEW: a screen reader needs a live region that exists before its text changes; `SearchStatus` mounts only while loading and cannot announce results |
| `useResultsFocus` hook (ref + `focus()` for the results region) | feature slice hook | NEW: moves focus on paging/retry (below); one hook per file |

Ratio: 8 library/in-repo reuses (page shell + 7 Mantine primitives) to 8 NEW (6 from the plan,
2 added here, both a11y-driven). All NEW are feature-slice glue, no new visual primitive.

## Accessibility

**Labels.** `TextInput` has a real `<label>` "Search products by name" (not placeholder-only;
no placeholder is used). Hint is the Mantine `description`, wired by `aria-describedby`.
`type="search"` gives role `searchbox`; the native clear button (X) is allowed and must behave
as clearing (AC-3.9). Do not disable autocomplete suggestions of the app's own; no custom
dropdown exists.

**Live regions.**
- Loading: `SearchStatus` is `role="status"` + `aria-busy="true"` with the "Searching..." text
  (AC-3.4). It exists only while loading; the plan's tests assert no `status` role in idle,
  so no other element may use `role="status"`.
- Results/empty: `SearchAnnouncer` uses `aria-live="polite"` and `aria-atomic="true"` and has
  no `role`, so it does not collide with the `status` role queries. Its text is empty while
  idle, loading and error, and set to the announcement strings when a result or empty state is
  shown. Because loading repeats on every debounce, the announcer is not updated while
  loading, so a typist hears at most one "Searching..." and one outcome.
- Error: `Alert` has `role="alert"`, announced by itself; the announcer stays empty.

**Keyboard.** Tab order: input -> (Retry | Previous -> Next). The list is not focusable (rows
are not interactive). Retry, Previous and Next are native buttons: Enter and Space. Disabled
buttons (`disabled`) leave the tab order, which is correct while a page loads. No keyboard
trap; no shortcuts.

**Focus after paging and retry (design requirement, not in the spec ACs).** Activating Next,
Previous or Retry makes that button disabled or removes it, which would drop focus to
`<body>`. So the click handler first calls `useResultsFocus().focus()`, moving focus to the
results region (`tabIndex={-1}`, programmatic only, visible focus outline kept as the Mantine
default, `aria-label="Search results"`). After the page resolves, the polite announcement
gives the new page and count. Typing never moves focus away from the input.

**Contrast and motion.** Mantine default theme colors only; the disabled Previous/Next use
Mantine's disabled style, which is exempt from contrast rules but is not the only cue: the
"Page X of Y" label states the position. The loader's spin respects the OS
reduced-motion setting where Mantine supports it; no custom animation is added.

**Mobile.** Input is full width; pagination row wraps; touch targets are Mantine `Button`
default size (at least 36 px high), acceptable and not smaller.

## Gaps and drift

- **No drift against spec or plan.** Every state and string above maps to an AC and to the
  plan's `deriveSearchView`; behavior is unchanged.
- **Scope note (report only):** the focus-after-paging behavior and the `SearchAnnouncer`
  have no AC. They are accessibility requirements for AC-3.5, 3.6, 4.3 and 4.6 to be usable
  with a keyboard or screen reader. `tasks.md` should cover them with FC1 tests (focus lands
  on the results region after Next/Retry; the announcer text per state; no second
  `role="status"`). The plan's frontend inventory should list the two NEW files.
- **Hint wording is new copy** (spec AC-3.1 only gives an example label and asks for "a short
  hint"). Confirm at the design gate.
- **Plan R6 stands.** Loading on every debounce is a UX cost the maintainer accepted; only the
  visual softening above is added.
- **No browser inspection was done** (budget); the existing UI is a single title page, read
  from source.
