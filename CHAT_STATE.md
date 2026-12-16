# CHAT_STATE.md

## Current Objective

New session (after diff `0016`). The user asked for four things, delivered
as diffs `0017`-`0020`, plus this docs update (`0021`):
1. Every area must use a unit chosen from ACRE, KATHA, CHATTAK, SQ FEET,
   DECIMAL (mandatory).
2. Cards laid out Purchaser / details / Seller.
3. Relation choices beyond F/O: M/O, W/O, H/O.
4. A landing page and secure sign-in; only authorised users; sign in
   again after closing the website.

## Work Completed In This Chat

See PROJECT_CONTEXT.md "Current Project Status -> Added in diffs
0017-0020" and "Authentication & Authorization" for what each diff does.

Decisions taken without asking (stated to the user):
- Units: KATHA, CHATTAK and SQ FEET treated as three separate units.
  (Later: DECIMAL is the default and units convert - see "Area conversion"
  in PROJECT_CONTEXT.md.) Area value remains free text; unit stored in a sibling
  field (`areaUnit`, `areaTransferredUnit`) rather than changing `area`'s
  type, so search/highlight/print code paths keep working.
- Relations: now S/O, D/O, W/O only (F/O, M/O, H/O retired later at the
  user's request); relative's name stays in `fatherName`.
- Card: Purchaser block at the very top (above the deed number).
- Auth: admin-issued accounts only (CLI + env bootstrap), shared data,
  1h idle / 12h absolute session limits, sign-out when the last
  DeedTracker tab closes.

## Verification Done

- `vite build` passes after every diff.
- Server tested end-to-end against FerretDB 1.24 (MongoDB wire-compatible,
  SQLite backend) because MongoDB binaries can't be downloaded in this
  sandbox: bootstrap admin, login ok/wrong/unknown, CSRF header required,
  401 on all data routes when signed out, lockout after 5 failures, unlock,
  logout, password change revokes sessions, idle timeout, unit validation
  (deed create/update, relationship create), relation enum, Excel export
  shows units and relations, legacy deed without unit/relation loads.
- Browser-tested with headless Chrome against the production build:
  landing page, sign-in error + success, reload keeps session, second tab
  joins session, closing all tabs -> landing page and old cookie gets 401,
  new card layout, relation dropdown, missing-unit save blocked.
- Not tested: `$text` "all fields" search (FerretDB lacks text indexes),
  printing dialogs, real Render deployment.

## Open Issues Noticed

All issues previously listed here were fixed in the bug-fix pass (see
PROJECT_CONTEXT.md "Current Project Status"). Remaining known gaps:
- Canvas.jsx and SearchWorkspace.jsx duplicate ~300 lines of layout /
  pan / zoom code; a shared hook would remove it.
- The bug-fix pass was verified with `vite build` and a 25-check API test
  against a scratch mongod, not with an in-browser run of the canvas.

## Exact Next Steps

1. Exercise the canvas in a browser: Ctrl+S, Save with links, drag cards,
   switch tabs with unsaved drafts.
2. Optionally extract the shared canvas hook.

## User Requirements For The Current Task

- Deliver changes as separate incremental `.diff` files, numbered
  sequentially (now through `0021`), with exact apply commands.
- Keep PROJECT_CONTEXT.md and CHAT_STATE.md updated alongside changes.
