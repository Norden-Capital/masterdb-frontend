# masterdb-frontend
Frontend for MasterDB, a platform for managing, cleaning, filtering, and segmenting email contact databases.

Frontend of MasterDB (Next.js 16, App Router, Turbopack, shadcn base). Deployed on Vercel at
https://db.nordencapital.ca.

## Run

```bash
npm install
npm run dev        # http://localhost:3000, needs BACKEND_URL in .env.local (see .env.example)
npm test           # unit tests (Node's built-in runner, lib/*.test.ts)
npm run lint
npm run build
```

## How it is put together

- **`app/api/[...path]/route.ts`**: the only way to the backend. Same-origin proxy that
  forwards the visitor's IP as `X-Client-IP` on Vercel (`lib/proxy-guards.ts`).
- **`proxy.ts`** (Next 16's name for middleware): pages behind the login without the
  `md_session` cookie go to `/login?next=...`. Only an optimistic check; the backend decides.
- **Design**: `app/md.css` holds the tokens and component classes (plan/design-direction.md); its last
  section ("Design pass") is the 2026-11-09 look: light theme only (dark tokens kept for later), a 64px
  icon rail with one item per module, the module's pages as tabs under the top bar, a bottom tab bar
  on phones, the user's name linking to My account and a log-out icon with a confirm (shadcn
  AlertDialog, `components/ui/alert-dialog.tsx`). The sign-in pages, 403 and 404 use a near-black
  look with orange buttons (`.am`); their errors show as toasts. Tables: drag a header to move a
  column (kept per table in the browser), chevrons for sorting, the card fills the page height.
  `app/globals.css` maps the shadcn colour names to the same palette. Font: Plus Jakarta Sans.
  Icons: lucide-react.
- **Pages** (`app/(auth)` public, `app/(app)` behind the login with the app frame):

  | Mock | Route |
  | --- | --- |
  | 01 Log in | `/login` |
  | 02 2FA code / recovery code | `/login/2fa` |
  | 03 2FA setup (QR, confirm, recovery codes) | `/login/setup-2fa` |
  | 04 Forgot password | `/forgot-password` |
  | 05 Reset password | `/reset-password#<token>` |
  | 06 Accept invite | `/accept-invite#<token>` |
  | 07 Users | `/users` |
  | 08 Invite user | modal on `/users` |
  | 09 User detail | `/users/[id]` |
  | 10 Permissions editor | `/users/[id]/permissions` |
  | 11 My account / security | `/account`, `/account/security` |
  | 12 Activity log | `/activity` |
  | 13 Session expired | `/session-expired` |
  | Choose a workspace (after sign-in and 2FA; skipped with exactly one; the one used last preselected) | `/choose-workspace?next=` |
  | Workspaces (Owner: rename, add, delete; a workspace with data, brands included, can't be deleted) | `/workspaces` |
  | 14 403 / 404 | `Forbidden` component, `app/not-found.tsx` |
  | DNS: Namecheap account (no mock) | `/dns/namecheap` |
  | DNS: Add domain + "Fetch from Namecheap" modal | `/dns/add-domain` |
  | DNS: Domain list | `/dns/domains` |
  | DNS: one domain (health, managed records, before/after, snapshots; mail IP from a linked server) | `/dns/domains/[id]` |
  | Servers: Add VPS server (MasterDB's SSH public key + copy-paste command, then the form) | `/servers/add` |
  | Servers: Server list (search, SSH / health / expiry filters, 14-day expiry warning, bulk re-check, delete) | `/servers/list` |
  | Servers: one server (details, edit, Connect → check fingerprint once → Trust, optionally with the root password used once to add MasterDB's key; changed key = blocked, Owner accepts; health per check with Re-check; linked domain and HELO / MAIL FROM) | `/servers/list/[id]` |
  | MTA: Install MTA (choose a ready server, pick its OS (default AlmaLinux 9; a mismatch stops before any change), optionally a new DKIM key, optional webmail, live steps / progress ring / scrubbed output, then the DNS preview → write card) | `/mta/install?server=&job=` |
  | MTA: MTA list (service states, versions, queue size, when read; refresh, remove from list) | `/mta/list` |
  | Contacts: the workspace's contacts (only those linked to one of its brands; search by address or name, brand / first source / domain filters, add by hand for a brand) | `/contacts` |
  | Contacts: one contact (shared details, this business's brands with each first source, its lists here, latest validation here, timeline newest first; edit, link a brand, merge a duplicate, erase for the Owner with the address typed to confirm) | `/contacts/[id]` |
  | Contacts: Brands of the workspace (add, edit name / domains / time zone / language, archive, restore; never deleted) | `/contacts/brands` |
  | Contacts: Consent wordings per brand, every version (add a wording, new version from the current one; versions are never edited) | `/contacts/consent` |
  | Contacts: Do Not Email of the workspace (global blocks + this business's and its brands'; filters, search, block an address, remove with a reason, export CSV) | `/contacts/do-not-email` |
  | Contacts: Tags of the workspace (add, rename, delete; contact counts link to the filtered Contacts list) | `/contacts/tags` |
  | Audiences: Audience builder (brand + segments to include / exclude, live counts per Sending Rule, export CSV; nothing is sent) | `/audiences` |
  | Audiences: Exports (who, when, brand, segment versions, counts; download again for 7 days) | `/audiences/exports` |
  | Audiences: Segments (saved filters, live preview while editing) and one segment with its versions | `/audiences/segments`, `/audiences/segments/[id]` |
  | Audiences: Sending rules (always-applied checks, business rules, per-brand rules, versions) | `/audiences/rules` |
  | Lists: Add list (name, ESP, country, brand (preselected when the business has one), remove duplicates, vertical, split by; a .txt/.csv from the PC or a Google Drive link; then the real upload progress, the email column, the import progress and the report) | `/lists/add` |
  | Lists: List emails (search, ESP / country / vertical / source / status filters, latest validation, delete with typed confirm) | `/lists/emails` |
  | Lists: one list (details with its brand and "Set brand", edit, import report with "erased, skipped", latest validation, parts, addresses page by page with the file's own columns, export CSV; an unfinished upload goes on here with the same file) | `/lists/emails/[id]` |
  | Validation: Email validation (one address through one server: category, reason, the provider's reply, SMTP conversation; history 90 days) | `/validation/check` |
  | Validation: Bulk validation (a list or one part, no size limit, read on the server; or paste / open a .txt/.csv for a quick test; choose servers, start; pacing per provider and pauses running now). "Validate" on a list or part opens it with the list chosen | `/validation/bulk?list=&part=` |
  | Validation: Results (one row per job) and one job live (round chart of the six categories, counters, servers, stop / resume / retry unknown / delete, exports per category + detailed CSV, addresses; a job on a list links to it, shows "Preparing" while its addresses are copied, and adds CSVs with the list's own columns) | `/validation/results`, `/validation/results/[id]` |
  | Validation: List status (every address by its latest result, in six sections) | `/validation/status` |
  | MTA: MTA manager (start / stop / restart / reset per service or all, stop and restart confirmed; mail queue and flush; recent logs) | `/mta/manager?server=` |

- **Big uploads** (`lib/lists.ts`, `app/(app)/lists/import-flow.tsx`): Vercel caps a request
  body at about 4.5 MB, so a list file goes through the same `/api` proxy (with the proxy
  secret, like every call) in 3 MB chunks, `PUT /api/v1/lists/{id}/upload?offset=N`, one after
  the other. The ring shows only `received`, the bytes the server says it has saved; a failed
  chunk is retried (1, 2, 4… s), a 409 offset answer moves to the server's position, and a
  stopped upload goes on from the list's page when the same file is chosen again. The browser
  never calls the API directly.
- **Roles**: the Owner, and Admins (everyone else) with the modules the Owner ticks. Invite
  offers "Full access" (the one shortcut, from the catalogue) or "Choose permissions"; the
  Owner also ticks the new Admin's workspaces there. The user page shows Role, permissions and
  **Workspaces** (Owner: tick and save; others: read only).
- **Workspaces** (one per business, `lib/workspaces.ts`): the current one is kept by the
  backend **on the sign-in session**, so the browser sends nothing extra with each call; the
  API checks on every request that the user may still use it. After 2FA, `afterSignIn` opens
  `/choose-workspace` when the user has several (or none); one goes straight in. The top bar
  has the switcher (`components/md/workspace-switcher.tsx`; a plain label with one workspace;
  the Owner also gets "Manage workspaces"): it calls `POST /api/v1/workspaces/current`, reloads
  `/me` and remounts the page (`key` on the page in `app-frame.tsx`) so every list and number
  is fetched again; a list or job page of the old workspace goes back to its list. Lists and
  validation without a workspace show "No workspace yet" / "Choose a workspace" instead of
  calling the API. Any 403 `WORKSPACE_REQUIRED` (e.g. the Owner took the workspace away) sends
  the user to the picker. A list or job of another workspace opened by link shows "in another
  workspace" (404, switch to it) or "isn't in your workspaces" (403). The dashboard has a card
  with the current workspace's numbers; the activity log a Workspace column.
- **Dashboard** (`app/(app)/dashboard.tsx`; backend README "Dashboard"): `/api/v1/dashboard/summary`
  (team, activity) and `/api/v1/dashboard/overview` (module cards of the current business) are
  polled every minute; a card shows only when the server sent it (the person's module grants). The
  refresh button sends `?refresh=true` (a recount; otherwise the numbers may be up to 2 minutes old,
  shown as "Counted … ago"). Trend: two one-series charts (`components/md/line-chart.tsx`: hover or
  arrow keys read each week, "Show as table"), colours `--series-contacts` / `--series-blocks`
  (checked for colour-blind separation in light and dark). No sending numbers.
- **Brands and contacts** (`lib/contacts.ts`; backend README "Brands" and "Contacts"): the
  contact record is shared by every business, but each workspace only lists the contacts linked to
  its own brands, and the timeline shows only its own entries plus the ones about the shared
  record (created, edited, merged). Contacts and Brands are per-workspace pages
  (`isWorkspacePage`): a switch remounts them, and a contact page goes back to `/contacts`.
  Permissions: `CONTACTS:VIEW` (pages), `CREATE` (add), `EDIT` (edit, link a brand), `DELETE`
  (merge), Owner only (erase); `BRANDS:VIEW/CREATE/EDIT` for the Brands tab. The brand pickers
  read `GET /api/v1/brands/options`, open to anyone working in the workspace. A list's brand
  links its imported contacts; a list without one can get it later from the list page.
- **Consent and Do Not Email** (`lib/donotemail.ts`; backend README "Consent" and "Do Not Email"):
  the contact page has a **Consent** card (status per brand: valid, expired, withdrawn, none; the
  latest proof; all opt-ins; "Record opt-in" with the wording version, source, IP and/or form) and a
  **Do Not Email** card (active blocks with "Block" and "Remove"). The Contacts list has a "Do not
  email" column and filter (`blocked=ANY|GLOBAL|BUSINESS|NONE`); the timeline shows consent and
  block entries. A list's import report counts **Do Not Email** and **Usable** members, its
  addresses show "Blocked: …", and "Export without blocked" leaves them out. Permissions:
  `CONSENT:VIEW` (Consent tab), `CONSENT:CREATE` (add a wording version, record an opt-in);
  `DO_NOT_EMAIL:VIEW` (the page, read-only), `CREATE` (block), `DELETE` (remove a business or brand
  block), `EXPORT` (CSV); a **global** block's Remove only shows for the Owner (`canRemove`). The
  consent card itself needs only `CONTACTS:VIEW`.
- **Consent-checked imports** (`lists/import-review.tsx`, `lib/lists.ts`; backend README "Consent-checked
  imports"): the import shows a third step, "checking every row". When rows are held (on Do Not Email,
  or no valid consent where the brand's "Imports need consent" is on) the list waits in **Waiting
  for review**: counts per reason (held / released / dropped), erased rows counted, "Release all" /
  "Drop all" per reason or chosen rows in the held-rows table (a note is required), then "Import N
  rows". On a ready list the card stays while rows are held, and a release adds them at once. A file
  already imported into this business fails with the server's message. Permissions:
  `IMPORT_REVIEW:VIEW` (held addresses), `IMPORT_REVIEW:EDIT` (release / drop), `LISTS:CREATE` (commit).
  Add list is unchanged (no remove-duplicates, split or vertical options).
- **Validation freshness** (`lib/validation.ts`): contacts show Fresh / Stale / Never checked (column,
  filter `freshness=`, contact detail); a list's "Latest validation" card shows the members by
  freshness. Validation → Bulk has the **Nightly re-check** card (on/off, daily cap; OFF by default;
  editing needs `SETTINGS:EDIT`). Re-check jobs show "nightly re-check" in Results.
- **Tags, segments, Sending Rules, Audience Builder** (`lib/audiences.ts`; backend README "Tags",
  "Segments", "Sending rules", "Audience builder"): Contacts list has a Tag filter and column, row
  checkboxes with Tag / Untag in the bulk bar, and "Tag all N matching" when a filter or search is on
  (`TAGS:EDIT`); the contact page has a **Tags** card; timeline shows Tagged / Untagged. The segment
  editor (sheet) counts live while you edit; the builder previews per rule and exports (download
  through the site). Permissions: `TAGS:*`, `SEGMENTS:*`, `SENDING_RULES:VIEW|EDIT`, `AUDIENCES:VIEW|EXPORT`.
- **Session**: `components/md/session.tsx` loads `/api/v1/auth/me` (user, effective
  permissions, current workspace and the ones the user may use). `can("USERS:EDIT")` hides menu items and buttons; the API checks again. Any
  401 `UNAUTHENTICATED` while a page is open → `/session-expired`, and the page you were on is
  opened again after logging in.
- **Errors**: `lib/api.ts` turns every problem+json answer into `ApiError` with its `code`;
  pages switch on the code (`INVALID_CREDENTIALS`, `ACCOUNT_LOCKED` with a live countdown,
  `RATE_LIMITED`, `INVALID_TWO_FACTOR_CODE`, `LOGIN_CHALLENGE_INVALID`, `LINK_INVALID`,
  `CURRENT_PASSWORD_INCORRECT`, `CONFLICT`, `FORBIDDEN`, `WORKSPACE_REQUIRED`, `WORKSPACE_IN_USE`,
  `CONTACT_ERASED`, `BRAND_ARCHIVED`,
  `VALIDATION_FAILED` per field, network
  and 5xx with the request id).
- Email links carry their token after `#`; the page reads it once and removes it from the
  address bar, so it never reaches a server log or the browser history.
