# My Finance — frontend

Next.js (App Router) dashboard for the personal expense management system.

## Getting started

```bash
pnpm install
pnpm dev --port 3001   # http://localhost:3001
```

The backend API runs on port 3000, so start the frontend on another port while
both are running, e.g. `pnpm dev --port 3001`. The backend's `FRONTEND_URL`
must include `http://localhost:3001` so cookie-authenticated requests
(sign in, preferences, onboarding, log out) pass its CORS and origin checks.

Other scripts: `pnpm build`, `pnpm start`, `pnpm lint`. There is no test runner
configured in this package yet.

### Environment

| Variable              | Default                              | Purpose                                                                 |
| --------------------- | ------------------------------------ | ----------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3000`              | Backend origin for the Next.js `/api/*` proxy and server-side API calls. Baked in at **build time** (Docker build arg) |
| `API_URL`             | falls back to `NEXT_PUBLIC_API_URL`  | Optional server-only runtime override for Server Component API calls     |
| `NEXT_PUBLIC_LOCALE`  | `en-US`                              | Locale used for grouping/symbol placement                               |

Browser API calls go to same-origin `/api/v1/...` URLs; `next.config.ts`
rewrites `/api/*` to the backend origin. This keeps the HttpOnly auth cookies
first-party (no CORS, loopback/Private Network Access, or third-party cookie
issues) while the backend still checks the browser `Origin` against its
`FRONTEND_URL` for CSRF protection.

### Production deployment (Fly.io)

Next.js resolves `NEXT_PUBLIC_API_URL` during `next build`, so a runtime-only
Fly secret is not enough. The Dockerfile accepts it as a build arg, and
`fly.toml` sets it for production:

```toml
[build.args]
  NEXT_PUBLIC_API_URL = "https://myfinance-backend.fly.dev"
```

After changing this value, deploy with a rebuild (`fly deploy --remote-only`;
a plain `fly secrets set NEXT_PUBLIC_API_URL=...` will not update the built
bundle). On the backend, set
`FRONTEND_URL=https://myfinance.fly.dev` so its CSRF `Origin`/`Referer` checks
accept the production frontend. The runtime `NEXT_PUBLIC_API_URL` Fly secret is
now redundant but harmless; `API_URL` can still override the backend origin
for server-side calls.

For local development no proxy env is required: the default rewrite forwards
`/api/*` from `http://localhost:3001` to `http://localhost:3000`, and the
backend's `FRONTEND_URL` must include `http://localhost:3001`.

Every amount uses the signed-in user's saved currency (set during onboarding
and changeable in Settings), threaded through `CurrencyProvider` from the
protected app shell. The helpers respect each currency's fraction digits
through `Intl.NumberFormat` (e.g. `RWF` has none), and all money arithmetic
(net, sums, validation) runs on integer minor units with `BigInt` — floats are
only used for chart pixel heights.

## Structure

```
src/
  app/
    layout.tsx        # root layout (fonts, pre-paint sidebar script)
    globals.css       # design tokens, focus-ring utility, reduced motion
    (auth)/           # split-screen auth layout (`/login`, `/signup`)
    onboarding/       # full-page 3-step onboarding (`/onboarding`)
    (app)/            # protected application shell (sidebar + main content)
      page.tsx        # redirects `/` → `/dashboard`
      dashboard/      # dashboard composition
      loading.tsx     # route-level skeleton
      error.tsx       # error state with retry
      settings/       # profile summary + editable financial preferences
      transactions/   # responsive table, toolbar filters, pagination, CRUD
      categories/     # collapsible sections, spending, search/type/period filters, CRUD dialogs
      reports/        # reports composition (URL-synced period model)
  components/
    auth/             # brand panel, auth layout, login/signup forms, password input
    onboarding/       # progress, layout, selectors, category picker, review, flow
    settings/         # financial preferences form
    dashboard/        # provider, sections, chart, transaction dialog, skeletons
    transactions/     # orchestrator, filter toolbar, table/list, pagination, delete dialog
    categories/       # orchestrator, toolbar, rows + mobile menu, form/delete dialogs
    reports/          # orchestrator, period filter + mobile bottom sheet, yearly overview and
                      # category spending cards, skeletons
    layout/           # shell, collapsible sidebar, mobile nav, profile menu
    ui/               # button, card, empty state, field, form alert, skeleton, spinner, toast host,
                      # segmented control, filter chips, date-range filter, pagination, confirm dialog
  lib/
    api/              # typed backend client + auth/dashboard/transactions/categories endpoints, contract types
    auth/             # validation, friendly error mapping, server session guards, notices
    data/             # dashboard chart helpers (periods and visible months)
    currencies.ts     # ISO currency/region data + locale suggestions
    onboarding.ts     # onboarding steps + category draft storage
    currency.ts       # shared currency/amount helpers (the only formatter)
    date.ts           # date/month formatting helpers
    navigation.ts     # sidebar/drawer navigation items
    sidebar.ts        # sidebar preference store + pre-paint init script
    transactions.ts   # transactions filter model + URL/query serialization
    categories.ts     # category form validation, duplicate check, payload diffing, spending periods, filter model
    reports.ts        # reports period model, URL serialization, labels, BigInt money helpers
    utils.ts          # class names, editable-target helpers
```

## Data and backend integration

The dashboard, transactions, categories and reports pages are backed by the
real API through `src/lib/api/*`, using `credentials: "include"` for the
HttpOnly `access_token` cookie:

- **Dashboard:** `GET /api/v1/dashboard/summary`,
  `GET /api/v1/dashboard/monthly`, `GET /api/v1/dashboard/recent` and
  `GET /api/v1/categories`.
- **Transactions:** `GET /api/v1/transactions` with server-side search, type,
  category, inclusive date-range, sorting and pagination (page size selectable
  from 10/20/50/100); `PATCH /api/v1/transactions/:id` for edits and
  `DELETE /api/v1/transactions/:id` for confirmed deletes. Filters, sort, page
  and page size are mirrored in the URL with the native History API (parameters
  documented under [Transactions page](#transactions-page)).
- **Add / Edit Transaction:** `POST /api/v1/transactions` and
  `PATCH /api/v1/transactions/:id`. Amounts stay decimal strings through the
  form and validation, are converted to a positive JSON number only at the
  API boundary, and are displayed in the user's saved currency.
- **Categories:** `GET /api/v1/categories` returns the user's categories
  alphabetically by name; type, search and spending-period filtering run
  locally over the loaded list (the spending period drives the spending
  request) and are mirrored in the URL. `GET /api/v1/dashboard/categories` is
  fetched independently for expense-only spending per category (optional
  `startDate`/`endDate` built from local date parts; no range for All time),
  and refetched on period changes and after mutations. `POST /api/v1/categories`,
  `PATCH /api/v1/categories/:id` (changed fields only) and
  `DELETE /api/v1/categories/:id` back the add/edit/delete flows. Deleting a
  category keeps its transactions and the backend marks them uncategorized;
  duplicate names (also checked client-side per type, case-insensitive) and
  type changes on categories referenced by transactions (both 409) are
  explained inline.
- **Reports:** `GET /api/v1/dashboard/monthly?year=<year>&months=<elapsed>`
  powers the yearly overview (income, expenses, net cash flow, insights,
  monthly chart and breakdown table). The current year requests only elapsed
  months (local month 1–12); past years request 12, so future zero months are
  never shown as completed months. `GET /api/v1/dashboard/categories` with
  optional `startDate`/`endDate` (local `YYYY-MM-DD` parts, inclusive; both
  omitted for All time) powers the expense-only Spending by Category card.
  The shared period (`year` plus `period`/`month`/`from`/`to`) is mirrored in
  the URL with the native History API; current-year and default values are
  omitted (parameters documented under [Reports page](#reports-page)).
  `GET /api/v1/reports/export` backs the Export report dialog and streams the
  server-generated PDF or CSV attachment; the client only builds the query and
  hands the returned bytes to the browser as a download.

Authentication, onboarding and financial preferences are also backed by the
real backend (see below). Every navigation destination is backed by the real
API.

## Authentication and onboarding

| Route         | Access                                                                 |
| ------------- | ---------------------------------------------------------------------- |
| `/login`      | Guests only; signed-in users go to `/onboarding` or `/dashboard`       |
| `/signup`     | Guests only; creates an account without signing in, then sends the user to `/login?registered=1` |
| `/onboarding` | Signed-in users with incomplete onboarding; completed users go to `/dashboard` |
| `/dashboard` and other `(app)` routes | Signed-in users with completed onboarding; guests go to `/login` |

- **Sessions:** the backend sets an HttpOnly `access_token` cookie. Server
  Components read it via `cookies()` and forward it to `GET /api/v1/auth/me`
  (`src/lib/auth/server.ts`); browser code never reads the cookie and sends
  `credentials: "include"` through `src/lib/api/client.ts`. Session guards
  distinguish missing, expired (`?reason=expired`) and unavailable
  (`?reason=unavailable`) sessions and show a friendly banner on `/login`.
- **Login:** validates email/password, shows inline friendly errors for invalid
  credentials, validation, network and server failures, and routes to
  `/onboarding` or `/dashboard` based on `onboardingCompleted`.
- **Signup:** mirrors the backend rules (name 2–100 chars, email ≤255,
  password 8–128 with uppercase, lowercase, number and special character) with a
  live checklist and strength hint. Registration never starts a session.
- **Onboarding (`/onboarding`, 3 steps):**
  1. *Financial preferences* — searchable ISO 4217 currency picker (all
     supported currencies, name + code + symbol), optional country/region, date
     format. Initial values are suggestions from the saved profile or
     `Accept-Language` (never auto-converted). **Continue** persists them via
     `PATCH /api/v1/users/me/preferences` before advancing.
  2. *Categories* — the user's real categories (`GET /api/v1/categories`,
     prefetched on the server with a client retry), split into Income and
     Expense. Toggles are kept as a per-user `sessionStorage` draft until finish.
  3. *Review and finish* — summary with Edit actions back to each step.
     **Finish setup** calls `POST /api/v1/onboarding/complete`, which atomically
     saves preferences, removes deselected categories and sets
     `onboardingCompleted`, then redirects to `/dashboard`.
  The current step is reflected in `?step=` (browser Back/Forward works), a
  refresh keeps saved preferences and the draft, and failed requests keep the
  entered values with an inline retryable message.
- **Settings (`/settings`):** profile summary and an editable **Financial
  preferences** form reusing the onboarding currency, region and date-format
  selectors; saves through `PATCH /api/v1/users/me/preferences`.
- **Log out:** the profile menu calls `POST /api/v1/auth/logout`, which clears
  the cookie, then returns to `/login`.

## Dashboard behaviour

- **Data flow:** `DashboardProvider` (client) orchestrates the summary, chart
  and recent-transactions requests independently. Each section shows its own
  loading skeleton, inline error with Retry (re-fetching only that section), or
  empty state. A successful Add Transaction closes the dialog, returns focus to
  the opener, shows a "Transaction added" toast and re-fetches all three
  sections in parallel via `refreshAll`.
- **Sidebar (`md+`, 768px and up):** expanded 240px / collapsed 72px, toggled
  near the brand or with `[`. The preference is persisted in `localStorage`
  (`myfinance:sidebar-collapsed`). Without a saved preference desktop starts
  expanded and tablet (768–1023px) starts collapsed, where an expanded sidebar
  overlays content. A pre-paint inline script sets the geometry so there is no
  first-paint flash. Below 768px the top bar + slide-in drawer is unchanged.
- **Chart:** monthly income vs expenses for the selected year. Current year
  shows only elapsed months; past years show all twelve. The sub-header names
  the actual span (`Jan – Dec 2026`, or `Jan – Jul 2026` for the current year).
  The year selector offers the current year and previous four only, updates
  `?year=` via `history.replaceState`, and never navigates. Tooltips (hover,
  keyboard focus, touch) include full-precision
  Income, Expenses and signed **Net**; a visually hidden table mirrors the data.
  Monthly `balance` values are net cash flow, not balance history.
- **Add Transaction:** desktop header button or mobile FAB (56px, hidden while
  the dialog or navigation drawer is open). Shortcut `N` opens the dialog from
  anywhere outside an input or another dialog. Amount is a text input with
  `inputMode="decimal"`, validated as a positive decimal string with at most
  the currency's fraction digits.
- **Accessibility:** tokens keep readable text on `text-ink-secondary`
  (`#64748B`); `--color-brand-strong` / `--color-income-strong` and
  `--color-expense-strong` provide AA-safe text colours while graphics/bars use
  `--color-brand`, `--color-income` and `--color-expense`. Interactive elements
  use the shared `.focus-ring` (2px green outline, 2px offset) and 44px minimum
  touch targets on mobile, with `prefers-reduced-motion` respected globally.

## Transactions page

- **Layout:** the page header holds the title, subtitle and Add Transaction
  button (the card itself has no duplicate title). One white card holds the
  filter toolbar, active-filter chips, the transactions list and the pagination
  footer. Below `md` transactions are compact cards with a 44px `⋯` menu
  (Edit / Delete), no horizontal scroll, and the Add Transaction button becomes
  a floating action button. From `md` up they form a semantic fixed-layout
  table with a sticky uppercase header, 60px rows and a 32px icon-chip +
  description + category line (uncategorized is muted italic with a neutral
  icon), date, type pill (hidden between `md` and `lg` to fit a tablet beside
  the collapsed sidebar), signed amount (`+` / U+2212 `−`), and actions that
  appear on hover/focus and stay visible on touch devices. Clicking a row opens
  Edit. Long text truncates with the full value in `title`.
- **Toolbar (desktop/tablet):** description search (300 ms debounce, max 255
  chars, Escape or the clear button empties it), an All / Income / Expense
  segmented control, a category select grouped by type (filtered to the
  selected type; an incompatible category is reset when the type changes), a
  sort select (`Newest first`, `Oldest first`, `Recently added`) and a Dates
  popover. Any filter change resets to page 1. The Date column header is a sort
  button whose arrow and `aria-sort` stay in sync with the sort select.
- **Date filter:** presets Today, Last 7 days, Last 30 days, This month, Last
  month, This year and All time, computed once on mount from the local
  calendar date; ranges are inclusive local `YYYY-MM-DD` dates. The active
  preset gets a green check; a custom From/To range requires both dates in
  ascending order and shows inline validation ("Start date must be before end
  date"). Presets are arrow-key navigable; Escape or an outside click closes
  the popover, and focus returns to the trigger after closing or selecting.
- **Active-filter chips:** shown below the toolbar only when search, type,
  category or date filters are active (sort is not counted). Each chip has a
  `Remove filter: <label>` button and wraps on narrow screens, with `Clear all`
  on the right. Clearing filters keeps the sort order and rows-per-page
  preference.
- **Mobile filters (below `md`):** the toolbar keeps the full-width search and
  a Filters button showing the active-filter count. It opens a bottom sheet
  with Type, Category, Sort, date presets, custom From/To range, Reset (restores
  the sheet's draft defaults in place) and Show results (applies the draft and
  closes). Chips render below the search.
- **Pagination footer:** summary (`Showing 11–20 of 42 transactions`, or
  `No transactions` when empty), rows-per-page select for 10 / 20 / 50 / 100
  (default 10, desktop only), Previous / Next and numbered pages with ellipses
  and `aria-current="page"` (below `md`: `Page X of Y` with 44px Previous/Next
  buttons). Page controls are hidden when there is only one page; the summary
  and rows-per-page select stay. Changing page scrolls the card into view and
  moves focus to the page heading; changing rows per page resets to page 1.
  Deleting the last row on the last page moves back one page.
- **Create / Edit / Delete:** Add and Edit share the dashboard Add Transaction
  dialog (edit mode shows "Edit transaction" / "Save changes" and enforces the
  type/category rule). Success shows `Transaction updated` (or
  `Transaction added`) and refetches the list. Delete opens an alert dialog
  titled "Delete this transaction?" with the description, signed amount, date
  and "This can't be undone."; Delete is red, shows a spinner and disables the
  dialog while pending, and failures keep the dialog open with an inline error.
  On success it shows `Transaction deleted`, refetches, and focuses the next
  row's first control (falling back to the table/list or page heading).
- **States:** 8 skeleton rows on first load; refetches keep the previous rows
  visible at 60% opacity with `aria-busy="true"`; inline retryable error; the
  two empty states "No transactions yet." and "No transactions match your
  filters." (with Clear filters); and a polite live region announcing the
  result count.
- **URL parameters:** filters and pagination are mirrored with the native
  History API, so refresh, Back/Forward and shared links restore the view.
  Missing or invalid values fall back to the defaults.

  | Param      | Values                                        | Default  |
  | ---------- | --------------------------------------------- | -------- |
  | `q`        | description search text                       | empty    |
  | `type`     | `income` or `expense` (case-insensitive)      | all      |
  | `category` | category UUID                                 | all      |
  | `from`     | inclusive start date, `YYYY-MM-DD`            | no range |
  | `to`       | inclusive end date, `YYYY-MM-DD`              | no range |
  | `sort`     | `newest`, `oldest`, `recent`                  | `newest` |
  | `page`     | 1-based page number                           | `1`      |
  | `limit`    | `10`, `20`, `50`, `100`                       | `10`     |

  `from` and `to` only apply together and only when `from <= to`; anything else
  falls back to no date filter. Default values (`sort=newest`, `page=1`,
  `limit=10`) are omitted from the URL. Keyboard shortcut `N` still opens Add
  Transaction outside inputs and dialogs.

## Categories page

- **Layout:** the page header keeps the title, subtitle and Add Category button
  (the card has no duplicate title). One white card starts with the toolbar,
  followed by collapsible **Expense** then **Income** sections. Each slim
  section header has an icon chip (up-right for Expense, down-left for Income),
  the title, a live row count and a collapse chevron button
  (`aria-expanded`/`aria-controls`); collapse state is remembered in
  `sessionStorage` for the session. Rows are 60px tall with a 36px category
  icon chip, a linked name, a one-line truncated description (full text in
  `title`) and, for expense rows, the selected-period spending. Within sections
  categories sort alphabetically; **Uncategorized** is pinned to the bottom of
  Expense only when the spending response has a `categoryId: null` row with a
  positive amount. Below `md` the header action becomes the floating Add
  Category button and shortcut `N` opens the dialog outside inputs and other
  dialogs.
- **Toolbar:** a quiet muted total count line above one row of 40px controls:
  search (name and description, case-insensitive, 200 ms debounce, max 100
  chars, clear X or Escape), the shared `SegmentedControl`
  `All n / Expense n / Income n` with live counts (tinted green/red only when
  selected; icons shown from `lg` up to fit tablets), and a `Spent:` select
  (This month / This year default / All time) hidden while filtering to Income.
  Below `md` the controls stack with 12px gaps and equal-width segments.
- **Spending:** expense rows show the unsigned amount in the shared currency
  format with the backend's rounded share underneath (`<1%` under 1%; share
  hidden below `lg`), a muted `—` when there is no spending, and a skeleton bar
  while the independent spending request loads. The spending period maps to
  local-calendar ranges (This month: first day through today; This year:
  January 1 through today; All time: no range). If spending fails, rows show
  `—` while the list stays usable, and an inline `Couldn't load spending.`
  notice with Retry appears above the list. Spending refetches on period
  changes, retries and after add/edit/delete. Income rows show no spending
  block (there is no income-by-category endpoint).
- **Links and actions:** the name (linked) and desktop View transactions button
  navigate to `/transactions?category=<id>` with `from`/`to` matching the
  selected period (omitted for All time, and while filtering to Income where
  the period selector is hidden); the Transactions page already reads those
  parameters. Desktop shows three 32px icon buttons (View transactions, Edit,
  Delete; labels include the category name) at reduced opacity that become
  fully visible on row hover/focus, with their space reserved and always
  visible on touch. Below `md` they collapse into a 44px `⋯` menu (View
  transactions / Edit / Delete). Uncategorized has no actions because the
  Transactions page cannot filter uncategorized transactions.
- **States and sections:** when searching, sections without matches are hidden
  and the section header is hidden too when a type filter already narrows the
  list to the remaining section. A section with zero categories keeps its
  header with `0 categories` and shows `No expense categories yet.` /
  `No income categories yet.` with an `Add one` link that opens the dialog with
  that type preselected. First load shows two section skeletons with six 60px
  rows each; category load errors show an inline retryable error; empty states
  cover "No categories yet." (with Add Category) and
  `No categories match "xyz".` (with Clear search, which preserves the type
  filter and spending period); `Updating…` appears during refresh after
  mutations; a polite live region announces `N categories found` when
  search/type filters are active.
- **Add / Edit Category:** shared compact modal (bottom sheet below `sm`,
  centered from `sm`, width `min(440px, calc(100vw - 32px))`): the shared
  `SegmentedControl` for type (Expense default; kept editable in edit mode as
  the backend allows unless a 409 type-in-use conflict is returned), name
  autofocused (trimmed, 2–100 chars, client duplicate-name check per type,
  case-insensitive, excluding the edited category, showing
  `A category with this name already exists.` after touch or submit), and
  optional two-row description (max 500 with a live counter; clearing sends
  `null`). Submit labels are `Add category` / `Save changes` with `Adding…` /
  `Saving…` and a spinner while disabled; Enter submits, Escape closes, and
  failures keep the dialog open with an inline `role="alert"` message (plus a
  toast). Success closes, shows `Category added` / `Category updated`,
  refetches the list and spending, and returns focus to the opener; a saved
  category hidden by active filters resets type/search while keeping the
  spending period.
- **Delete:** thin wrapper around the shared `ConfirmDialog`: title
  `Delete "<name>"?`, body `Transactions in this category won't be deleted.
  They'll become Uncategorized.`, Cancel and a red Delete with pending spinner
  and inline error. A concurrent delete (404) shows an info toast and refreshes;
  success shows `Category deleted`, refetches the list and spending, and moves
  focus to the page heading. Closing or cancelling returns focus to the opener
  (falling back to Add Category, then the heading).
- **URL parameters:** filters and the spending period are mirrored with the
  native History API, so refresh, Back/Forward and shared links restore the
  view. Missing or invalid values fall back to the defaults.

  | Param    | Values                       | Default  |
  | -------- | ---------------------------- | -------- |
  | `type`   | `EXPENSE` or `INCOME`        | all      |
  | `search` | name/description search text | empty    |
  | `period` | `month`, `year` or `all`     | `year`   |

  The default `year` period is omitted from the URL. List/create/update/delete
  `401` responses redirect to `/login?reason=expired`; spending `401` responses
  do the same. Spending error details are described in the inline spending
  notice while the list stays usable.

## Reports page

- **Layout and period model:** header (`Reports`, "Understand your spending
  with category breakdowns over time.") followed by two independently loading
  cards with 24px spacing. One shared period object drives both cards: `year`
  (current year + previous four, never future, set by the Yearly Overview year
  selector) and `categoryPeriod`. `categoryPeriod` defaults to `{ mode: "year" }`
  (whole selected year, following the year selector). Other modes are
  `month` (set by clicking a chart column or breakdown row), `preset`
  ("This month", "Last month", "Last 3 months", "All time") and `custom`
  (validated From/To range). Presets are relative to the local clock and use
  local `YYYY-MM-DD` date parts (This month: 1st → today; Last month: 1st →
  last day of previous month, leap years handled; Last 3 months: 1st of the
  month two months back → today; All time: no bounds). Changing the year
  resets `year`/`month` modes to the default year mode but keeps a selected
  preset or custom range.
- **Yearly Overview card:** title, period subtitle ("Jan – Dec 2026" for past
  years, "Jan – {month} 2026" for the current year), muted "Amounts in
  {currency code}" note, and the compact year selector (`aria-label="Select
  year"`). Three KPI tiles in one row from `md` up (stacked single-line rows
  on mobile): Total Income (`+` chip), Total Expenses (`−` chip) and Net cash
  flow (neutral wallet chip, signed with a real minus sign, navy; label
  tooltip explains it is income minus expenses for the year, not an account
  balance). Totals and insights use `BigInt` minor units only.
- **Insights strip:** slim row of three stats separated by thin vertical
  dividers (stacked on mobile): Avg. monthly spending (total expenses ÷
  elapsed months), Savings rate ((income − expenses) ÷ income, one decimal
  with a real minus sign, tooltip "Share of your income left after
  expenses.") and Highest-spending month ("March · FRw 20,000"). Unavailable
  values show "—". Hidden when the year has no activity.
- **Chart:** the shared dashboard monthly income (green) vs expenses (red)
  grouped bar chart, updated once for both pages: 208px on mobile / 256px from
  `md` up, compact no-currency axis ticks (`60K`, `1.2M`, `0`, 5 ticks),
  short month labels thinned below 420px, light slate hover/selected band,
  white tooltip with signed full-precision Income/Expenses/Net rows, min-3px
  bars, `role="img"` visual layer with an aria-label summary and transparent
  month buttons on top (so the interactive controls are not nested inside the
  image role); an sr-only data table carries exact figures. Touch first tap
  opens the tooltip with a "Show categories" button. On Reports, clicking a
  column (or activating it with the keyboard) applies that month and opens the
  "Showing: March 2026" chip; clicking the selected month again clears back to
  year mode. Reduced motion disables bar transitions.
- **Monthly breakdown table:** collapsed by default behind the "Show monthly
  breakdown" text toggle (`aria-expanded`, chevron). Columns Month, Income,
  Expenses, Net right-aligned tabular; zero values show a muted "—" and the
  bold Total footer matches the KPI figures. Rows cover elapsed months only;
  month names are buttons labelled "Show categories for March" (row click
  also works) and apply/toggle the month period, with the selected row tinted
  light green. Below 640px each month renders as a two-line row (month + net,
  then muted income and expenses) with no horizontal scroll.
- **Spending by Category card:** title, exact period subtitle ("Jan 1 – Dec 31,
  2026" / current "Jan 1 – Dec 18, 2026", "March 2026", preset range or "All
  time") and the period filter. From `md` up it reuses the shared
  `DateRangeFilter` popover with presets ("Selected year (<year>)", "This
  month", "Last month", "Last 3 months", "All time") plus a validated custom
  From/To range. The trigger always shows the active period and takes a subtle
  green tint when the period is not the default year mode. Below `md` a
  full-width trigger opens a bottom-sheet `<dialog>` (presets apply
  immediately; custom range uses the pinned Apply button; 44px touch targets;
  Escape/backdrop/close button dismiss and return focus to the trigger). A
  clicked month shows a removable `Showing: <Month Year>` chip beneath the
  header that returns to year mode and moves focus to the card heading.
- **Category donut and list:** the card body pairs a decorative donut
  (`aria-hidden`) with the ranked list. From `md` up they sit in two columns
  (220px donut, vertically centered; list fills the rest, 32px gap); below
  `md` the 180px donut stacks centered above the list. The donut has a 30px
  ring with 2px white gaps between slices, a center label ("Total expenses",
  12px muted, above the period total at 20–24px semibold tabular, scaled down
  from a character-count formula so long amounts such as
  `FRw 1,234,567,890` never overflow the hole), and a white tooltip (category
  name, amount, integer-computed share) on hover/focus/tap. Its top five
  categories get individual slices; all remaining categories merge into one
  neutral **"Remaining categories"** slice. Fewer than two categories hides
  the donut entirely. Colors come from the single `chartCategoryPalette`
  token list in `globals.css` (`--color-chart-category-1..5` plus
  `--color-chart-remaining`, neither income green nor expense red), shared by
  the slices, the 10px row dots and the 6px row bars. Shares are computed from
  `BigInt` minor units (never the API's rounded `percentage`) and shown as
  "<1%" below one percent. The old full-width total strip is folded into the
  donut center label; an sr-only "Total expenses" line in the card body keeps
  the total available to assistive technology since the donut is decorative.
- **Category rows:** the top 8 categories in API order (amount descending,
  then name). Each categorized row is a link to
  `/transactions?category=<id>&type=expense&from=<date>&to=<date>` (`from`/`to`
  omitted for All time) named `View <name> transactions`; it shows a 36px
  slate icon chip, a 10px palette dot before the truncated name (title on
  hover), unsigned navy amount, a 6px share bar in the row's palette color
  (minimum 2% for non-zero shares, slate-100 track) and the percentage label.
  Rows beyond the top five use the neutral "Remaining" color. Hover/focus
  tints the row and reveals a chevron. The donut and list are linked:
  hovering or keyboard-focusing a row highlights its slice and fades the
  others to 40% opacity; hovering a slice highlights the matching row(s)
  (all expanded rows beyond the top five for "Remaining categories").
  Clicking a slice follows its row's Transactions link (Uncategorized is not
  a link, matching its row; clicking "Remaining categories" expands or
  collapses the lower rows); touch first reveals the tooltip, the next tap
  activates. Uncategorized (`categoryId: null`) is ranked in place with a
  neutral help-circle icon and the helper line "Assign a category to see
  where this money goes."; because Transactions has no uncategorized filter it
  is not a link. More than 8 categories shows "Show N more categories" /
  "Show less" (expansion resets when the period changes).
- **Export report dialog:** a secondary "Export report" button (Download icon,
  40px from `sm` up; 44px icon-only with `aria-label="Export report"` below
  `sm`) sits to the right of the header title block on every viewport size. It
  opens a compact modal (`min(480px, calc(100vw - 32px))`, 460px tall from
  `sm` up so scrolling stays inside the body, max-height `min(85vh, 600px)`)
  that becomes a bottom sheet below 640px (up to `90dvh`, safe-area footer
  padding, pinned 44px footer buttons, Month/Year stacked). Fields: **Report
  type** Monthly | Yearly (default Monthly); **Period** Month + Year selects
  monthly or one Year select yearly (current year + previous four, future
  months disabled for the current year; changing year or switching back to
  Monthly re-validates the month to the current month when needed; muted
  "Month to date"/"Year to date" notes for the current period); **Format**
  PDF | CSV (default PDF); **Options** — PDF: "Include
  transaction list" (checked for Monthly, unchecked for Yearly, reset to the
  type default on type change); CSV: "What to export" radios Transactions /
  Monthly summary (disabled with a "Yearly reports only" hint while Monthly is
  selected; falls back to Transactions) / Category breakdown. A muted 13px
  line above the footer shows the period's transaction count from
  `GET /api/v1/transactions?limit=1` with the period's local start/end dates
  ("March 2026 · 42 transactions"), debounced 300ms, stale requests aborted,
  a skeleton while checking, silently omitted on failure, and
  "No transactions in this period." (primary button disabled) when `total`
  is 0. `downloadReport(params, { signal })` in `src/lib/api/reports.ts`
  requests `GET /api/v1/reports/export` with cookie credentials and the
  `AbortSignal`, sending `month` for monthly only, `kind` for CSV only,
  `includeTransactions` for PDF only, plus `currency` (shared currency config)
  and `tz` (resolved IANA zone). Non-OK responses throw `ApiError` with status,
  `code` and the server message (generic when the body isn't JSON). On success
  it parses `Content-Disposition` (`filename*=` preferred, then `filename=`)
  with a backend-matching generated fallback, downloads through a temporary
  object URL + anchor and revokes the URL. While working the footer button
  shows a spinner and "Preparing…" and the status line shows "Preparing your
  report…" (after 8s: "Still preparing… large reports can take a little
  longer."); Cancel, Escape, backdrop/X and any selection change abort the
  request. Success closes the dialog, shows the "Report downloaded" /
  "CSV downloaded" toast and returns focus to the Export report button. Errors
  stay inline (`role="alert"`, selections preserved, linked via
  `aria-describedby`): 400 shows the server message, 422 `NO_DATA` shows "No
  transactions in this period.", 422 `TOO_MANY_TRANSACTIONS` shows the server
  message plus "Try a shorter period, or export without the transaction
  list.", 429 shows "Too many exports at once. Please wait a moment and try
  again.", network/5xx show "Couldn't generate the report. Please try again."
  with Retry, and 401 redirects to `/login?reason=expired`. Segmented controls
  are labelled `radiogroup`s with arrow-key support, and Enter triggers the
  enabled primary action from the options as well as the footer; status changes
  are announced through a polite live region. No report data is stored or
  logged client-side.
- **States:** each card loads, fails and retries independently. Loading shows
  KPI skeletons, insights and a chart-height plot skeleton; category loading
  shows a ring placeholder beside five skeleton rows (stacked on mobile), and
  the donut and list load, fail and retry together as one section. A year with
  no activity keeps its zero KPIs and shows "No activity recorded for {year}."
  at chart height, hiding insights and the breakdown toggle. Category empty
  state shows "No expenses in this period." plus "Show full year" when the
  period is not the default year mode. A polite live region announces
  category period changes ("Showing spending for March 2026"). `401`
  responses from either endpoint redirect to `/login?reason=expired`.
- **URL parameters:** mirrored with the native History API; missing or
  invalid values fall back to defaults without errors.

  | Param    | Values                                                                 | Default                       |
  | -------- | ---------------------------------------------------------------------- | ----------------------------- |
  | `year`   | one of the available years (current + previous four)                   | current year (omitted)        |
  | `period` | `month`, `this-month`, `last-month`, `last-3-months`, `all-time`, `custom` | year mode (omitted)        |
  | `month`  | `YYYY-MM` (with `period=month`; must match `year` and be elapsed)      | —                             |
  | `from`   | `YYYY-MM-DD` inclusive start (with `period=custom`; `from <= to`)      | —                             |
  | `to`     | `YYYY-MM-DD` inclusive end (with `period=custom`)                      | —                             |
