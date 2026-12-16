# PROJECT_CONTEXT.md

## Project Overview

**DeedTracker** is a web app for tracking the lineage of land deeds as a
graph. Land is often bought as one large parcel, then subdivided and resold
repeatedly over years, sometimes by multiple co-owners, sometimes
recombined from several sellers into a single new deed. The purpose of this
app is to let a user record that chain of custody and see it visually.

**Core concept:** a deed can have any number of *source* deeds (it
converged from several earlier deeds - e.g. one buyer purchasing from 3
different sellers) and any number of *derived* deeds (it diverged into
several later deeds - e.g. the land was subsequently subdivided and sold
piecemeal). This is a DAG (directed acyclic graph), not a tree: a node can
have multiple parents and multiple children simultaneously.

**Target user:** a single person (no multi-user auth) managing land records
for one or more distinct tracts, each tracked as its own "workspace".

**Origin:** this is a full rewrite of an earlier Firebase/single-tree
version of the same idea (that version stored each deed as a strict
single-parent tree node; this rewrite replaces that with the graph model
above). The original app's deed field schema (purchasers, sellers, deed
info, land parcels/khatians/plots) was preserved as-is by request; only the
relationship model and stack changed.

## Tech Stack

- **Frontend:** React 18 + Vite 5, Tailwind CSS 3. Plain `fetch`-based API
  client (no React Query/Redux/etc - state is local `useState`/`useEffect`
  per component).
- **Backend:** Node.js + Express 4, REST API (no GraphQL).
- **Database:** MongoDB via Mongoose 8. Chosen because deeds are naturally
  document-shaped (nested purchasers/sellers/land parcels) and
  relationships are a simple thin collection of ObjectId references.
- **Authentication:** server-side sessions (diff `0020`) - username +
  scrypt-hashed password, HttpOnly session cookie, no public sign-up.
  See "Authentication & Authorization" below.
- **Key libraries:** `mongoose` (ODM), `exceljs` (Excel export),
  `cors`, `dotenv` on the server; no extra client libraries beyond
  React/Vite/Tailwind - specifically **no** node-graph library (react-flow
  etc.) was used; the node-editor canvas is hand-built with SVG + absolute
  positioning (see Architecture).
- **Deployment/hosting:** not yet deployed anywhere. No CI/CD, no
  Dockerfile, no hosting config exists in the repo yet. Designed to run as
  two local dev servers (Vite on 5173 proxying `/api` to Express on 4000)
  plus a MongoDB instance (local or Atlas).
- **Versions:** see `server/package.json` / `client/package.json` for exact
  pinned versions (React ^18.3.1, Express ^4.19.2, Mongoose ^8.5.1,
  Vite ^5.3.4, Tailwind ^3.4.7, exceljs ^4.4.0).

## Project Architecture

Standard three-tier MERN, no message queues, no server-side rendering, no
websockets:

```
React SPA (client/)  <--HTTP/JSON-->  Express API (server/)  <--Mongoose-->  MongoDB
```

- The client never talks to MongoDB directly; everything goes through the
  Express REST API under `/api/...`.
- In dev, Vite proxies `/api/*` to `http://localhost:4000` (see
  `client/vite.config.js`), so the client always calls relative paths like
  `/api/workspaces`.
- All API responses are JSON. Excel export is the one exception: it streams
  an `.xlsx` binary with a `Content-Disposition: attachment` header instead
  of JSON.
- **No caching layer** - every list/detail view fetches fresh from the API
  on mount via `useEffect`.

### Key data flow: the node-editor canvas

This is the least conventional part of the app and worth understanding
before touching `Canvas.jsx`:

1. Card **positions** are computed two ways: (a) an auto-layout algorithm
   (`client/src/layout.js`, function `computeLayers` + `computePositions`)
   assigns every deed a layer (generation depth from its earliest root
   ancestor) and lays layers out top-to-bottom; (b) a deed can override this
   with a manually-dragged `position: {x, y}` stored on the Deed document
   itself. `resolvedPos()` in `Canvas.jsx` picks the manual position if
   present, else falls back to the computed auto-layout position.
2. Card **connector dots** (top = input/"derives from", bottom =
   output/"derives into") are real DOM elements. Their pixel positions are
   **measured directly via `getBoundingClientRect()`** (see
   `recomputeAnchors` in `Canvas.jsx`), not computed mathematically. This
   was originally to keep wires glued to dots as a card expanded inline
   for editing; on-canvas cards are now fixed-height summary chips (see
   Important Decisions), so it's no longer load-bearing for that reason,
   but it's still the simplest correct approach and was left as-is.
3. Dragging a wire between dots, or dragging a card to reposition it, both
   work via manual `window.addEventListener("mousemove"/"mouseup", ...)`
   during the gesture (not native HTML5 drag-and-drop, not a library).
4. New deeds and new relationship links are held in local React state
   (`draftDeeds`, `pendingEdges`) and are **not** persisted to the server
   until the user clicks "Save" - at which point drafts are POSTed first
   (to get real `_id`s), then pending edges are POSTed with those real ids
   substituted in for the temporary draft ids. A manually dragged card
   **position**, however, persists immediately on drop for already-saved
   deeds (it does not wait for the batch Save), since it's considered a
   low-risk, easily-undone action.
5. `LineageGraph.jsx` (the read-only "View" mode) shares the exact same
   `layout.js` auto-layout functions as the edit canvas, so the two stay
   visually consistent. It does NOT reflect manual per-card positions from
   the canvas - it always shows the pure auto-arranged layout.

## Repository Structure

```
/
├── .gitignore
├── README.md                  Setup instructions (MongoDB, server, client)
├── server/
│   ├── .env.example            MONGODB_URI, PORT
│   ├── package.json
│   └── src/
│       ├── server.js           Express app entrypoint; mounts all routers,
│       │                        generic error handler (Mongoose
│       │                        ValidationError/CastError -> clean 400s)
│       ├── utils/db.js         Mongoose connection helper
│       ├── utils/asyncHandler.js  Wraps async route handlers so a
│       │                        rejected promise reaches the error
│       │                        handler instead of hanging the request
│       ├── models/
│       │   ├── Workspace.js    { name, description }
│       │   ├── Deed.js         Full deed schema (see Database section)
│       │   └── Relationship.js Directed edge between two deeds
│       └── routes/
│           ├── workspaces.js   CRUD for workspaces (cascading delete)
│           ├── deeds.js        CRUD for deeds within a workspace
│           ├── relationships.js CRUD for edges within a workspace
│           ├── search.js       Field-scoped + global search across deeds
│           └── export.js       Streams the two-sheet Excel export
└── client/
    ├── index.html
    ├── vite.config.js          Dev proxy: /api -> localhost:4000
    ├── tailwind.config.js / postcss.config.js
    └── src/
        ├── main.jsx             ReactDOM root
        ├── App.jsx              Top-level tab router (canvas/search/lineage)
        ├── api.js               Thin fetch wrapper - the ONLY place that
        │                        knows API URLs; all components go through it
        ├── layout.js            Shared auto-layout algorithm (computeLayers,
        │                        computePositions) - used by both Canvas and
        │                        LineageGraph, keep them in sync if editing
        ├── index.css            Tailwind directives
        └── components/
            ├── WorkspaceList.jsx  Landing page: list/create/rename/delete
            ├── Canvas.jsx         THE main editing surface - node-editor
            │                      (see Architecture above). Largest/most
            │                      complex file in the project.
            ├── DeedCard.jsx       One deed's compact on-canvas summary
            │                      chip only - click it to select it, which
            │                      opens DeedSidebar. No edit state of its
            │                      own (moved to DeedSidebar.jsx - see
            │                      Important Decisions).
            ├── DeedSidebar.jsx    Full deed detail/edit panel shown beside
            │                      the canvas for whichever card is
            │                      selected. Owns the local-buffered-edit
            │                      pattern with explicit Save/Discard that
            │                      used to live in DeedCard.jsx (see
            │                      Important Implementation Details - this
            │                      buffering is still load-bearing, it just
            │                      moved files)
            ├── DeedForm.jsx       The actual field-by-field edit form
            │                      (purchasers/sellers/land parcels/etc) +
            │                      exports `blankDeed()` factory used when
            │                      adding a new deed
            └── LineageGraph.jsx   Read-only "View" mode - auto-arranged
                                   diagram + click-to-inspect side panel
```

## Database

MongoDB, three collections, all accessed only via Mongoose models in
`server/src/models/`.

### `workspaces`
```
{ _id, name, description, createdAt, updatedAt }
```
One workspace = one land tract/area a user is tracking. No further nesting.

### `deeds`
```
{
  _id,
  workspaceId,        // ref Workspace, indexed
  title,               // free-text label, default "New Deed"
  purchasers: [{ name, fatherName, relation }],  // relation: S/O|D/O|W/O|"Rep By", "" = not chosen
  sellers:    [{ name, fatherName }],
  deedInfo: { deedNumber, volumeNumber, pageNumber, officeNumber },
  landParcels: [{
    area, areaUnit, mouja, sheetNo, schedule, // areaUnit: ACRE|KATHA|CHATTAK|SQ FEET|DECIMAL
    khatiyas: [{ rs, lr, number }],     // number: only on deeds saved before the RS/LR split
    plots: [{ rs, lr, area, areaUnit }],
  }],
  position: { x, y } | null,   // manual canvas placement; null = use auto-layout
  createdAt, updatedAt
}
```
This schema is a direct carry-over from the original (pre-rewrite) app's
field names - do not rename these fields without checking `DeedForm.jsx`,
`export.js`, and `search.js`, all of which reference them by exact path.
`deedInfo.deedNumber` is required (server-side validation, non-blank).

A **text index** still exists on the searchable string fields (bottom of
`Deed.js`) but search no longer uses it: every topic, including
`topic=all`, is a case-insensitive escaped-regex substring match across
the topic's fields (`all` = every field in `TOPIC_FIELDS`), sorted by deed
number. `$text` only matched whole words, so "12" never found "I-1234".

### `relationships`
```
{
  _id,
  workspaceId,      // ref Workspace, indexed
  sourceDeedId,     // ref Deed, indexed - the earlier/parent deed
  targetDeedId,     // ref Deed, indexed - the later/derived deed
  note,             // free-text remark - optional; `remark` in the API
  areaTransferred, areaTransferredUnit, // old links only, see linkRemark.js
  createdAt, updatedAt
}
```
Directed edge meaning "targetDeed derives from sourceDeed". A unique
compound index on `(workspaceId, sourceDeedId, targetDeedId)` prevents
duplicate edges in the same direction between the same pair. Reverse edges
and multi-hop cycles (A→B→C→A) are rejected server-side (BFS check against
existing + same-batch edges in `relationships.js` - see Major Features).

**Relationships:** Deed → Workspace (many-to-one). Relationship → Workspace
(many-to-one), Relationship → Deed × 2 (many-to-one each, as source and
target). Deletion cascades application-side (not via Mongo transactions):
deleting a workspace deletes its deeds and relationships; deleting a deed
deletes any relationship referencing it as source or target.

## API

Base path `/api`. All bodies/responses are JSON except `GET .../export`.
No authentication on any route (see Authentication section).

| Method | Route | Purpose |
|---|---|---|
| GET | `/workspaces?page=&limit=` | List workspaces, paginated. Returns `{ workspaces, total, page, limit }` (default `limit=20`, max 100) |
| GET | `/workspaces/:id` | Get one workspace |
| POST | `/workspaces` | Create workspace `{ name, description }` |
| PATCH | `/workspaces/:id` | Rename/update description |
| DELETE | `/workspaces/:id` | Delete workspace + cascade its deeds/relationships |
| GET | `/workspaces/:workspaceId/deeds` | List deeds in a workspace. Returns a bare array, unpaginated - see Known Issues for why |
| POST | `/workspaces/:workspaceId/deeds` | Create one or many deeds - body `{ deeds: [...] }` (or a single deed object as fallback). 400 on missing/blank deed number |
| PUT | `/workspaces/:workspaceId/deeds/:deedId` | Update a deed (partial `$set` of whatever fields are sent, including `position`). Server strips `_id`/`__v`/`createdAt`/`updatedAt`/`workspaceId` from the body before the `$set`, regardless of what the client sends |
| DELETE | `/workspaces/:workspaceId/deeds/:deedId` | Delete a deed + cascade its relationships |
| GET | `/workspaces/:workspaceId/relationships` | List edges in a workspace |
| POST | `/workspaces/:workspaceId/relationships` | Create one or many edges - body `{ relationships: [...] }`. Rejects any edge that is a self-loop or would close a multi-hop cycle (400, all-or-nothing). Duplicate edges are silently skipped (207 response) |
| DELETE | `/workspaces/:workspaceId/relationships/:relationshipId` | Delete one edge |
| GET | `/search?q=&topic=&workspaceId=&page=&limit=` | Search deeds, paginated. `topic` is one of `all, purchaser, seller, deedNo, volumeNo, pageNo, officeNo, mouja, sheetNo, schedule, khatiyaNo, khatiyaNoRS, khatiyaNoLR, plotNoRS, plotNoLR`. `workspaceId` is optional - omit to search across all workspaces. Returns `{ results, total, page, limit }`; each result has its immediate parent/child deed ids attached for context |
| POST | `/auth/login` | Public. `{ username, password }` -> `{ user }` + session cookie. 401 generic error, 429 when locked/throttled |
| POST | `/auth/logout` | Public. Revokes the current session, clears cookie |
| GET | `/auth/me` | Public. `{ user }` or 401 |
| GET | `/workspaces/:workspaceId/export` | Streams an `.xlsx` file: "Deeds" sheet (flattened fields + computed root-ancestor column) and "Relationships" sheet (source/target/remark) |

Pagination is on `/workspaces` and `/search` only. The per-workspace deed
list stays unpaginated on purpose - see Known Issues.

## Authentication & Authorization

**Added in diff `0020`, at the user's request** (landing page + secure
sign-in; only authorised users; must sign in again after closing the site).

- **Accounts:** `User` model (`username`, `passwordHash`, `failedLogins`,
  `lockUntil`, `lastLoginAt`). **No public sign-up route.** Accounts are
  created by an admin with `npm run users -- add|passwd|remove|unlock|list`
  (`server/scripts/manage-users.js`), or on first start from
  `ADMIN_USERNAME`/`ADMIN_PASSWORD` env vars (`utils/bootstrapAdmin.js`,
  only creates, never modifies). All signed-in users share all workspaces -
  this is access control, not per-user data ownership.
- **Passwords:** Node built-in `crypto.scrypt` (N=16384), per-user salt,
  `timingSafeEqual`; min 10 chars. Unknown usernames are checked against a
  dummy hash so timing doesn't reveal which usernames exist.
- **Sessions:** `Session` model stores only the SHA-256 of a random 32-byte
  token; the browser holds the token in cookie `dt_session` (HttpOnly,
  SameSite=Strict, Secure in production, **no Expires/Max-Age** so it dies
  with the browser). Idle timeout 1h, absolute 12h (`middleware/auth.js`),
  TTL index cleans up. Changing a password or removing a user deletes their
  sessions.
- **"Closing the website signs you out"** (`client/src/auth/tabSession.js`):
  each signed-in tab sets a sessionStorage marker and answers pings on a
  `BroadcastChannel`. A new tab with no marker pings; if another
  DeedTracker tab answers it joins the session, otherwise (every tab was
  closed) it calls `/auth/logout` to revoke any surviving cookie and shows
  the landing page. Reloads keep the session. Sign-out in one tab signs out
  all tabs.
- **Brute force:** 5 consecutive wrong passwords lock the account for 15
  min; 20 login attempts per IP per 15 min (in-memory, single instance).
- **Route protection:** `requireAuth` on every data router in `server.js`;
  only `/api/auth/*` and `/api/health` are public. Unknown `/api/*` -> 404.
- **CSRF:** SameSite=Strict + every non-GET `/api` request must send
  `X-Requested-With: DeedTracker` (`api.js` adds it). `cors()` was removed -
  the app is same-origin in dev (Vite proxy) and prod (Express serves
  `client/dist`). The `cors` package is still in package.json, unused.
- **Headers:** CSP (`script-src 'self'`; `style-src` allows inline because
  print windows write `<style>`; Google Fonts allowed), X-Frame-Options
  DENY, nosniff, Referrer-Policy, HSTS in production, `Cache-Control:
  no-store` on `/api`. `trust proxy` is on in production (Render).
- **Client:** `App.jsx` gates everything: checking -> `LandingPage` ->
  `LoginPage` -> app. Any 401 from `api.js` returns to sign-in with a
  notice. Username + "Sign out" in the header and on the workspace list.

## Major Features

- **Workspaces** - top-level containers, one per land tract. Create,
  rename (inline edit), delete (cascades).
- **Node-editor canvas** (`Canvas.jsx`) - the main deed-entry screen. Fills
  the full remaining viewport height below the top nav (see Important
  Decisions - `App.jsx` is now a `h-screen` flex layout for this); the
  canvas pane and the sidebar (when open) sit side by side and each manage
  their own scrolling independently.
  - "+ Add Deed" drops a new blank draft card and immediately opens it in
    the sidebar.
  - Drag from a card's bottom dot to another card's top dot to mark
    "derives from"; a small popover asks for an optional remark
    before the link is queued.
  - Cards are freely draggable to reposition (position persists per-deed
    immediately on drop); a plain click (no movement) instead selects the
    card and opens `DeedSidebar` - see `startCardDrag`'s click/drag
    disambiguation in `Canvas.jsx`. "Reset Layout" clears all manual
    positions back to auto-arrange.
  - Pan (drag empty background) and zoom (40%-150%, toolbar +/-/reset) on
    the canvas viewport. The viewport's content box grows to cover any
    manually-dragged card position, not just the auto-layout's own
    footprint - a mismatch there was the cause of a real crash caught in
    the first live test (see Known Issues).
  - Cards are 400px wide (`NODE_W` in `Canvas.jsx`, kept in sync with
    `DeedCard.jsx`'s width class) - a fixed-height summary chip (deed
    number + buyer) only; clicking one opens the full form in the sidebar
    rather than expanding the card itself (see Important Decisions).
  - New deeds/links are drafts until "Save" is clicked (batch-commits
    drafts then links, resolving temp ids to real ones). A save is
    rejected server-side (and the error shown inline) if any deed is
    missing a deed number, or any link would close a cycle.
  - Selecting a card opens `DeedSidebar.jsx` beside the canvas with the
    full form and Save/Discard/Delete/Close. For an already-saved deed,
    edits are buffered locally and only PUT to the server on an explicit
    "Save changes" click (see Important Implementation Details for why);
    switching to a different card (or adding one, or closing the sidebar)
    while an edit is unsaved asks for confirmation first.
  - A banner warns (non-blocking) if two deeds in the workspace share the
    same deed number.
- **Lineage view** (`LineageGraph.jsx`, reached via the "View" button) -
  read-only, auto-arranged top-to-bottom diagram of the same
  workspace. Clicking a node opens a side panel with full deed detail plus
  clickable lists of its parent/child deeds, letting you walk the chain.
- **Search** (`SearchWorkspace.jsx` + Ctrl+K `CommandPalette.jsx`) - field-scoped or all-fields search, can
  be scoped to the current workspace or global, paginated (Prev/Next).
  Clicking a result jumps straight into the Lineage view for that deed,
  switching workspaces first if the result belongs to a different one.
- **Excel export** - per-workspace two-sheet `.xlsx` (Deeds, Relationships)
  including a computed "root ancestor deed(s)" column per deed.

## Important Implementation Details

- **`DeedSidebar.jsx`'s local edit buffering is load-bearing, not
  optional.** Earlier in development, saved-deed edits fired a PUT + full
  list reload on every keystroke, which reset the input's cursor position
  and made typing unusable. The fix: for a saved (non-draft) deed,
  `DeedSidebar` keeps its own `localDeed`/`dirty` state and only calls the
  parent's `onSave` when the user clicks "Save changes"; the parent-provided
  `deed` prop is only re-synced into local state when not dirty (so a
  background reload doesn't clobber an in-progress edit). This buffering
  used to live in `DeedCard.jsx` before the sidebar redesign moved all
  editing off the canvas card itself - the pattern is unchanged, only the
  file moved. Do not "simplify" this back to a direct `onChange` → API
  call. `Canvas.jsx` mirrors `DeedSidebar`'s dirty flag into its own
  `sidebarDirty` state (via the `onDirtyChange` prop) purely so it can
  confirm before silently discarding an in-progress edit when the user
  selects a different card, adds a new deed, or closes the sidebar - see
  `trySelect` in `Canvas.jsx`.
- **`Canvas.jsx`'s anchor measurement stays DOM-based, not
  math-based**, even though on-canvas cards no longer expand (see Important
  Decisions) and so no longer vary in height much in practice. The vertical
  layout math (`layout.js`) still only assumes a fixed estimated node
  height (`NODE_H_ESTIMATE`) for spacing between layers/columns; wires are
  drawn using real `getBoundingClientRect()` measurements of the dot
  elements (`recomputeAnchors`), re-triggered via a `ResizeObserver` on
  each card wrapper plus a `useLayoutEffect`. Left as-is deliberately -
  it's simple, correct, and gives headroom if a card's summary text ever
  wraps to an extra line. If you change card markup, make sure the
  top/bottom dot `ref`s stay attached directly to the dot elements (not a
  wrapping element), or wire positions will be wrong.
- **Pending (unsaved) relationship edges must carry their own index.**
  `graphEdges` in `Canvas.jsx` tags each pending edge with `pendingIndex`
  at map-time specifically so click-to-delete can find it again -
  `pendingEdges.indexOf(edgeObject)` does NOT work because the rendered
  edge objects are freshly spread copies, not the same reference as what's
  in `pendingEdges`. This was a real bug caught during development; if
  you're touching this code, preserve `pendingIndex` (or replace it with
  another stable identifier), don't reach for `indexOf`.
- **Auto-layout uses "longest path" layering** (`computeLayers` in
  `layout.js`): a deed's layer/generation = 1 + the max layer of its
  parents (0 if it has none). This guarantees a converging deed always sits
  visually after every one of its source deeds. It has a cycle guard
  (returns layer 0 if it detects revisiting a node mid-computation) but
  cycles shouldn't be possible given the app never lets you link a deed to
  itself - see Known Issues re: multi-hop cycles.
- **`DeedForm.jsx` exports `blankDeed()`** - the canonical shape of a new,
  empty deed. Anywhere a new deed is created client-side goes through this
  function; keep it in sync with the Mongoose schema defaults in `Deed.js`
  if fields are added/changed.
- Mongo `_id`, `__v`, `createdAt`, `updatedAt`, `workspaceId` are explicitly
  stripped out client-side before PUTing a deed back (see the destructuring
  in `Canvas.jsx`'s `onSave` handler) so they don't get sent back as part of
  the update payload.

## Important Decisions

- **Graph model over tree, no separate "sibling" edge type.** Originally
  scoped as "sibling or child" relationships, but the real use case
  (deeds converging from multiple sources and diverging into multiple
  derived deeds) is better modeled as a single directed edge type
  (`derives from` / DAG), where "siblings" fall out naturally as deeds
  sharing a common source - no dedicated sibling relationship was built.
- **MongoDB over a relational DB**, chosen for the natural document fit of
  nested deed fields, despite the user being open to either.
- **No authentication for v1**, single-user assumption, explicitly
  deferred rather than overlooked.
- **Vertical (top-to-bottom) auto-layout**, matching a reference
  screenshot the user provided of a GitHub-Actions-style workflow diagram,
  after an earlier left-to-right version was built and then replaced.
- **Manual card position persists immediately; deed/relationship edits do
  not** - deliberately inconsistent on purpose: repositioning is
  low-stakes and easily undone (drag it back, or "Reset Layout"), whereas
  batch-committing new deeds/links avoids half-finished data hitting the
  server and gives the user an explicit "I'm done" moment.
- **Client and edit-canvas share one layout algorithm** (`layout.js`)
  specifically so the read-only "View" mode is a faithful representation
  of the same graph, per an explicit user request ("View" should show "a
  read-only version of this same canvas").
- **Deed detail/editing moved off the canvas card into a sidebar
  (`DeedSidebar.jsx`), diff `0012`.** Originally a card expanded inline in
  place when clicked, which grew the card and (even after diff `0011`'s
  row-height fix) still shrank/reflowed the surrounding canvas in a way
  the user found disruptive. Now a card is a small fixed-height summary
  chip; clicking it selects it (highlighted border) and opens a fixed-width
  sidebar next to the canvas with the full form and Save/Discard/Delete -
  the canvas itself never resizes when a card is inspected. `App.jsx` was
  changed to a `h-screen` flex layout so the canvas tab can claim the full
  remaining viewport height (needed for the sidebar to sit at full height
  beside a scrollable/zoomable canvas, per the user's explicit request that
  "the canvas takes the rest of the page" and stays scrollable/zoomable
  independent of the sidebar).
- **Delivery workflow**: the user is on Claude's free tier without Claude
  Code, so all changes are delivered as git-apply-able `.diff` files rather
  than direct repo access, built and reviewed against a local scratch copy
  of the repo before being handed over.
- **Visual direction: dark "data-flow" redesign, chosen over the original
  light Tailwind UI.** The user shared a dribbble.com reference (Mateusz
  Wozniak's "Dynamic Data Flow" shot for widelab) as the target aesthetic -
  dark canvas, draggable/directional-flow-styled nodes, side panel for
  editing the selected node's properties. That maps onto this app's
  existing `Canvas.jsx`/`DeedSidebar.jsx` structure closely enough that
  it's expected to be a visual reskin (colors, connector-wire styling, card
  chrome) rather than an architecture change. Sequencing: a bug-fix/audit
  pass first (diff `0014`), then the redesign - the user explicitly chose
  this order so styling work isn't built on top of, then redone around,
  latent bugs. Deployment was explicitly deprioritized for now ("we have a
  lot of time").

## Current Project Status

**Completed:**
- Workspace CRUD (create/list/rename/delete), paginated list
- Deed CRUD, full field parity with the original app's schema, required-field
  validation (deed number)
- Relationship CRUD (directed edges, converge/diverge support), multi-hop
  cycle prevention
- Node-editor canvas: add deed, drag-to-wire, drag-to-reposition, batch
  save, duplicate deed-number warning, pan (drag background) + zoom
  (40%-150%), wider default viewport
- Read-only Lineage/View mode with click-to-inspect panel
- Field-scoped + cross-workspace search (substring regex for every topic,
  including "all fields"), paginated,
  with click-through navigation
- Two-sheet Excel export with root-ancestor tracing
- Consistent error handling: async route errors are caught and Mongoose
  validation/cast errors surface as clean 400s instead of hanging or 500ing
- **Dark "data-flow" visual redesign (diff `0015`)** - the light Tailwind
  UI was replaced across every client component (`Canvas.jsx`,
  `DeedCard.jsx`, `DeedSidebar.jsx`, `DeedForm.jsx`, `LineageGraph.jsx`,
  `WorkspaceList.jsx`, `SearchPanel.jsx`, `App.jsx`) with the palette/font
  tokens defined in `tailwind.config.js` (`canvas`, `surface`, `border`,
  `ink`, `brass`, `verdigris`, `brick`; Fraunces for deed numbers/headings,
  Inter for UI chrome, both loaded via Google Fonts in `index.html`).
  Wires got a soft glow duplicate-path treatment; each `DeedCard` has a
  left accent bar (brass = unsaved draft, verdigris = selected, faint =
  default) that also doubles as a future per-status/per-workspace color
  hook if wanted. See Important Decisions above for the color/font
  reasoning. This was a pure restyle - no component's logic, state, or
  handlers changed; verified by diffing every edited file against its
  pre-redesign version.

**Partially completed:**
- No automated tests exist anywhere in the repo (manual/static review only,
  and as of the last conversation turn the user had not yet run the app
  end-to-end against a live MongoDB instance)
- A full static-audit pass was done in diff `0014`'s session, reading every
  route and component (not just the ones touched by recent diffs) and
  unit-testing the pure logic that could be tested without a live DB/
  browser (`layout.js`'s `computeLayers`/`computePositions`, and the two
  fixes below) with standalone Node scripts. This is real verification of
  that logic in isolation, but still not the same as a live end-to-end
  pass - see Known Issues for what it found/fixed.
- **`client/node_modules` in the uploaded zip is a Windows (win32-x64)
  install**, so `rollup`'s and `esbuild`'s native binaries don't run in
  this (Linux) sandbox - `npm run build` / `vite build` / `vite dev`
  can't actually execute here, same as every prior session's "no live
  browser" constraint, just now root-caused precisely. Diff `0015`'s
  redesign was instead syntax-verified with `@babel/parser` directly
  (pure JS, ships as a dependency of `@vitejs/plugin-react`, no native
  binary needed) against every `.jsx` file touched, and every edit to an
  existing file was diffed against the pre-edit version to confirm only
  `className`/color/font lines changed, not logic - real verification,
  but still not the same as an actual rendered browser check. On the
  user's own (Windows) machine, `npm run build` should work normally.

**Added in diffs `0017`-`0020` (this session):**
- `0017` Area units: every area (parcel total, plot, link "area
  transferred") must have a unit from ACRE / KATHA / CHATTAK / SQ FEET /
  DECIMAL (default, see "Area conversion" below). Enforced client-side
  (red picker, save blocked: `utils/units.js` `deedAreaErrors`/`needsUnit`)
  and server-side (`server/src/utils/units.js`, checked in the deeds and
  relationships routes, plus schema `enum`). Area value stays free text.
  Shown as "2.5 ACRE" everywhere (cards, wires, lineage, table, prints,
  Excel). Older unit-less data still displays; it must get a unit the next
  time it's edited. Also: DeedSidebar now shows save errors (previously a
  failed PUT was silent), saved-link popover now loads the existing note
  (previously blank, so saving wiped it), DeedTableView converted from
  Windows-1252 to UTF-8 and its ↑/↓ headers restored.
- `0018` Relation type: purchaser/seller relative can be F/O, M/O, W/O,
  H/O (`relation` field, dropdown in DeedForm). Relative's name is still
  stored in `fatherName` (field name kept deliberately - see Important
  Constraints). Missing relation = F/O (legacy data). Labels changed from
  "Father's Name" to "Relative's Name" in search/print.
- `0019` Card layout: DeedCard (and the poster-print card) now read top to
  bottom Purchaser(s) -> deed details (number, ref, vol/page/office,
  parcels/plots) -> Seller(s).
- `0020` Landing page, sign-in, sessions - see Authentication section.

Relation/spelling change (supersedes the `0018` relation list):
- Relations offered are now S/O, D/O, W/O and "Rep By" (represented by),
  with no default. "Heir of" was offered briefly and is retired too. F/O, M/O
  and H/O are never shown. Older deeds holding them (or nothing) show just
  the relative's name until someone picks a relation; the stored value is
  left alone, and the schema still accepts it (`RETIRED_RELATIONS`) so those
  deeds stay editable.
- UI/print/Excel wording is "Mouza" and "Khatian". The database fields,
  API topics and code identifiers are still `mouja` / `khatiyas` /
  `khatiyaNo` - renaming them would need a data migration.

Khatian RS/LR, plot totals, link remarks:
- Khatians have RS and LR numbers like plots. A pre-split `number` is still
  shown and searchable (under both RS and LR); the form offers to file it as
  RS or LR.
- A parcel's own area is labelled "Total Purchase Area" (was "Total Area").
- "Total Area" (sum of plot areas) per parcel is computed, never stored
  (`plotAreaTotal` in both `utils/units.js`). Blank or non-numeric areas
  count as 0; the total is always in DECIMAL.
- A link has one free-text `remark` in the API, stored in `note`. The old
  `areaTransferred`/`Unit` fields are folded into the remark when read
  (`server/src/utils/linkRemark.js`) and cleared when it is next edited.
- Area conversion: new areas start in DECIMAL; changing the unit in the form
  converts the number. Areas are stored in the unit picked and shown as
  "2 KATHA (3.3 DECIMAL)" (`displayArea` in both `utils/units.js`).
  Rates come from the user's "Measurements & Conversion" chart, each pair
  using the chart's own line, so 1 ACRE is 100 DECIMAL but also 60 KATHA /
  43,200 SQ FEET (99 decimal). The user confirmed keeping that mismatch -
  don't "fix" it. Old areas with no unit are never assumed to be decimal.
- Don't change the Deed text index: MongoDB allows one per collection, so a
  new field list conflicts with the deployed one. Search doesn't use it.

Bug-fix pass (after `0021`, committed directly, no diff file):
- Canvas: Ctrl+S used a stale closure (could save old drafts and drop
  newer ones) - window listeners now read handlers from `latestRef`.
- Canvas Save: if deeds were created but links failed, the next Save
  re-created the deeds (duplicates). Created deeds now leave the draft
  list immediately and queued links are re-pointed to their real ids.
- Card drag commit moved out of a setState updater (double PUT); position
  change is optimistic with rollback + error banner.
- Client-side cycle check when wiring; all canvas API calls surface errors
  instead of unhandled rejections; loading state.
- App: switching tab/workspace, opening a search result or signing out
  with unsaved canvas work now asks first (Canvas reports via
  `onUnsavedChange`); `beforeunload` warning too. Added a Lineage tab.
- SearchWorkspace sidebar can now save edits; DeedSidebar hides
  Delete/Derive when the host doesn't provide them.
- DeedTableView: garbled ?-glyphs fixed, dead "Date" column replaced by
  "Updated", load errors shown, O(n*m) link counting removed.
- Print poster honours manually dragged card positions.
- Confirm dialog: Enter/Escape/backdrop, and Escape no longer leaks to
  the canvas. CommandPalette ignores out-of-order responses.
- Server: links must reference deeds in the same workspace (previously
  could cross workspaces / point at nothing); duplicate links dropped up
  front and the 207 response now includes `created`; request bodies can't
  set `_id`/`workspaceId` on create; deed create 404s for a missing
  workspace; malformed JSON -> 400; 500s don't leak messages in
  production; auth middleware runs once per request (was twice for
  nested routes); UTF-8 export filenames; clear EADDRINUSE message.
- Removed unused `SearchPanel.jsx` and `FullDeedRecord.jsx`.

**Not implemented:**
- Per-user data ownership / roles (all authorised users share everything)
- Self-service password change / "forgot password" (admin uses the CLI)
- Dockerfile / CI
- Bulk import (e.g. migrating data out of the old Firebase version)
- Any confirmation/undo beyond native `confirm()` dialogs

## Known Issues

- **[FIXED] Field-scoped search (`GET /search?topic=...`) crashed with a 500
  on any query containing regex metacharacters.** `search.js` built a
  `RegExp` directly from the raw `q` query param. Land-record values
  routinely contain characters that are regex-special but domain-meaningful
  here - a khatian number like `45(a)`, a decimal area like `2.5`, a plot
  note like `3+4` - and a search-as-you-type flow will pass through
  intermediate states that are outright invalid regex (`45(a` before the
  user finishes typing the `)`). Found by static audit + a standalone unit
  test (not a live repro), fixed in diff `0014` by escaping regex
  metacharacters in the query before constructing the `RegExp`. `topic=all`
  (the `$text`-index path) was never affected - only the per-field regex
  path.
- **[FIXED, defensive] `export.js`'s `findRootAncestors` had no cycle guard.**
  Cycles are rejected at write time by `relationships.js`, so this should
  be structurally unreachable through normal use - but export reads
  whatever is actually in the database, and unbounded recursion into an
  inconsistent/cyclic dataset (a direct DB edit, a future bug, imported
  data) would stack-overflow the whole export request. Fixed in diff
  `0014` with the same `visiting`-set pattern `layout.js`'s `computeLayers`
  already uses. Verified with a standalone unit test using a deliberately
  cyclic graph (returns gracefully instead of crashing); normal
  converging/diverging graphs were also re-verified to produce the same
  root-ancestor results as before the change.
- **[FIXED, diff `0013`, INCOMPLETE - see below] Canvas crashed with
  "Maximum update depth exceeded" on load, reintroduced by diff `0011`.**
  `0011` put `recomputeCardHeights` (which sets `cardHeights`) in the same
  `useLayoutEffect` as `recomputeAnchors`, keyed on `autoPositions` -  but
  `autoPositions` is itself derived from `cardHeights`, so every
  `cardHeights` update re-ran the effect that could update `cardHeights`
  again. The per-update equality guards (`heightsEqual`) reduce spurious
  loops but don't prevent a genuine one where successive real DOM
  measurements legitimately differ pass to pass (confirmed live by the
  user - blank page, console showed the classic React nested-update
  error). Fixed by splitting into two effects:
  `recomputeAnchors` still reacts to `autoPositions` (needed, so wires
  follow rows that grew/shrank), but `recomputeCardHeights` now only runs
  when the rendered card set changes (`allKeys`) - it no longer has any
  dependency on its own derived output, so the cycle is structurally
  impossible now, not just guarded against. The existing `ResizeObserver`
  (unchanged) independently catches a genuine size change to an existing
  card via the browser's native resize signal, with no React
  dependency-cycle risk either way.
  **This fix was never live-tested until diff `0015`'s session - and the
  same crash, at the same two lines, recurred.** The structural fix
  above was correct and necessary but not sufficient: `heightsEqual`/
  `anchorsEqual` compare floating-point `getBoundingClientRect()` values
  with exact `!==`, and measuring an element inside a CSS
  `transform: scale(zoom)` container (which `contentRef` is) can return
  slightly different floats across otherwise-identical measurements -
  subpixel rounding in the transform matrix, more pronounced under
  non-100% OS display scaling (plausible here; the user's `node_modules`
  is a Windows install, and Windows commonly runs at 125%/150% display
  scaling). A "different" measurement that isn't really different still
  passes the equality guard as a real change, triggers `setState`, which
  the `ResizeObserver` picks back up, and the loop is back. **Fixed in
  diff `0016`** by rounding every measured coordinate/height to the
  nearest half-pixel before storing/comparing, so subpixel noise can't
  register as a change. While in that code, also fixed a real (separate,
  non-crash-causing) bug found in the process: `recomputeAnchors` never
  divided its post-transform measurements back out by `zoom`, so wires
  would drift out of position at any zoom level other than 100% - the
  same divide-by-zoom fix was applied to `recomputeCardHeights` too, for
  the same reason (both feed the unscaled content-coordinate layout math
  elsewhere in the file). Verified with a standalone script confirming
  the rounding collapses realistic subpixel-jitter pairs to equal values,
  and that dividing a scaled measurement back out by zoom recovers the
  true value. **Fixed definitively**: `anchors` was completely converted from
  a React state to a pure `useMemo` calculated directly from resolved card
  coordinates (`x + NODE_W / 2`, `y`, `y + height`), exactly matching the SVG
  container's coordinate space without any DOM measurements, zoom divisions, or
  `useLayoutEffect`. `cardHeights` updates now use unscaled integer `offsetHeight`
  in a single `ResizeObserver` with an equality guard, completely eliminating the
  recursive DOM measurement loop in both `Canvas.jsx` and `SearchWorkspace.jsx`.
- **[SUPERSEDED] Expanded (mid-edit) cards could visually overlap the card
  below them** in the same auto-layout row - this was diff `0011`'s fix
  (measuring real card height per row and growing spacing to fit). Diff
  `0012` then moved all editing off the canvas card entirely into
  `DeedSidebar.jsx` (see Important Decisions), so on-canvas cards are now
  a fixed-height summary chip that never expands - the overlap this fixed
  can no longer happen. `0011`'s row-height-measurement machinery in
  `Canvas.jsx` (`cardHeights`/`autoPositions`/`rowLayoutHeight`) was left
  in place rather than ripped out: it's harmless (card height is now
  effectively constant, so it settles immediately) and still gives some
  robustness if a card's summary text ever wraps to an extra line.
- **Server-side validation covers deed number only** (required + non-blank).
  Other fields (area/plot numbers, etc.) remain free-text with no format
  validation - by design for now, since the domain data (khatian/plot
  numbers, areas) doesn't have a single canonical format worth enforcing.
- **The deed-list endpoint (`GET /workspaces/:id/deeds`) is deliberately
  unpaginated** - the canvas/lineage view needs the complete graph to lay
  out correctly, so paginating it would silently hide deeds. Workspace list
  and search are paginated; this one is a conscious exception, not a gap.
- **[FIXED] Canvas could crash with "Maximum update depth exceeded"**
  when a card was positioned near/past the auto-layout's assumed canvas
  boundary. The content box's size only accounted for auto-arranged
  positions, not manually-dragged ones, so an overflowing card combined
  with an unguarded anchor-remeasurement effect could cascade into a
  render loop. Fixed by growing the content box to cover every card's
  actual position (including live drag) and equality-guarding the anchor
  state update. Found during the project's first live test; fix has not
  yet been re-confirmed live as of this writing.
- **The app has had two live end-to-end test attempts so far.** The first
  connected to MongoDB successfully but hit a canvas crash (the boundary/
  content-box one above) before the rest of the feature set could be
  exercised. The second (diff `0015`'s session) hit the render-loop crash
  described above. Treat everything past "create a workspace, add a deed"
  as still "should work" rather than "confirmed working" until a full
  pass completes without hitting either crash.

## Development Conventions

- **Diff-based delivery**: changes to this project are delivered as
  git-apply-able unified diffs, numbered sequentially
  (`000N-description.diff`), each representing one focused change,
  committed individually in the working history.
- **Component style**: functional components + hooks only, no class
  components. No external state management - local `useState`/`useEffect`,
  props drilled directly (no context API in use yet).
- **Styling**: Tailwind utility classes inline in JSX, no CSS modules, no
  styled-components. Sparse color palette: slate for neutral UI, blue for
  primary actions/links, green for save/success, red for
  delete/destructive, amber for warnings.
- **API client discipline**: all client-server calls go through
  `client/src/api.js` - components never call `fetch` directly. Add new
  endpoints there first.
- **Server routes**: one router file per resource under
  `server/src/routes/`, mounted with `{ mergeParams: true }` where nested
  under `:workspaceId` so nested routers can read the parent param.
- **Cascading deletes are handled in route handlers**, not Mongoose
  middleware/hooks - if you add a new child collection under Deed or
  Workspace, remember to add its cleanup to the relevant DELETE handler.
- **Schema field names are load-bearing** across client and server
  (`DeedForm.jsx`, `Deed.js`, `search.js`, `export.js` all reference exact
  paths like `deedInfo.deedNumber`, `landParcels[].khatiyas[].number`) -
  treat renames as a cross-cutting change, not a local one.

## Environment Setup

Server (`server/.env`, based on `server/.env.example`):
- `MONGODB_URI` - Mongo connection string (local `mongodb://localhost:27017/deedtracker`
  or an Atlas SRV URI). **Required**, server exits on startup if missing.
- `PORT` - defaults to `4000` if unset.
- `NODE_ENV=production` - enables Secure cookies, HSTS, trust proxy.
- `ADMIN_USERNAME` / `ADMIN_PASSWORD` - optional first-run admin account
  (created only if missing; remove the password afterwards).

No client-side `.env` is currently required (the Vite dev proxy hardcodes
`http://localhost:4000` in `vite.config.js`).

No secrets are committed. Runtime secrets: the Mongo URI and (first run
only) `ADMIN_PASSWORD`.

## Deployment

Render (`render.yaml`, free web service): root `npm run build` builds the
client, `npm start` runs Express, which serves `client/dist` plus the API
from one origin. Env vars on Render: `MONGODB_URI`, `NODE_ENV=production`,
and `ADMIN_USERNAME`/`ADMIN_PASSWORD` for the first account (Render's free
tier has no shell, so further users are added by running
`npm run users -- add <name>` locally with `MONGODB_URI` pointed at the
same Atlas database). No Dockerfile or CI.

## Important Constraints

- Do not add a public sign-up route - accounts are admin-issued only (the
  user asked for "only authorised users").
- Any new `/api` router must be mounted behind `requireAuth` in server.js,
  and any new client call must go through `api.js` (it adds the CSRF header).
- Area and plot area must keep their units (`areaUnit`) - add both sides of `utils/units.js` together.
- Do not rename existing Deed schema fields without updating all
  dependent files (`DeedForm.jsx`, `search.js`'s `TOPIC_FIELDS`,
  `export.js`'s column mapping) in the same change.
- Preserve the local-edit-buffering pattern in `DeedSidebar.jsx` - do not
  revert to direct onChange-triggers-API-call for saved-deed edits (see
  Important Implementation Details for why).
- Keep `Canvas.jsx` and `LineageGraph.jsx` using the same `layout.js`
  functions - they're meant to stay visually consistent by design.
- This project has no automated tests - manual verification (or writing
  tests) is currently the only safety net against regressions.
