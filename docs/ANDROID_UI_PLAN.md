# Marutham FMS — Android UI plan

**Goal:** a phone-first interface for the Android app (easier scrolling, readable
figures, big touch targets) with **exactly the same data, logic and options** as
the web app. **The web UI does not change.** This document is a plan only — no
screen is changed by it.

Related: [`FEATURE_PARITY.md`](FEATURE_PARITY.md) (every feature, used as the parity
checklist in §8) and [`ANDROID.md`](ANDROID.md) (the Capacitor shell).

---

## 1. How the app picks the native UI — evaluated

### 1.1 What the code looks like today (measured)

| Fact | Consequence |
|---|---|
| Every page is a single `"use client"` component that fetches its own data, holds its own state, renders its own `<Sidebar>` and its own markup. Largest: `crops/[id]` 5,377 lines / 207 `useState` / 69 Supabase calls; `machinery/tractor/[id]` 1,462 / 42 / 18; `land-details/[id]` 1,230 / 42 / 11; `MilkCollectionSection` 1,553 / 36 / 15. | Logic and presentation are interleaved → must be separated before a second UI can share it. |
| `app/layout.tsx` and pages never read `headers()`/`cookies()`. | Pages are still statically renderable; we should keep it that way. |
| `proxy.ts` already runs on every request (auth + soft-lock). | A routing decision there costs nothing extra. |
| The shell already appends `MaruthamFMS-Android` to the WebView user agent (`capacitor.config.ts`), and Capacitor's HTML proxy forwards that header. | The server can tell app requests from browser requests on the very first byte — no flash. |
| Pure logic already lives in `lib/` and is unit-tested: `farmOrder`, `recordGrouping`, `buyers`, `notificationSections`, `motorTurnCalculator`, `tractorOilStatus`, `activityLog`, `istTime`, `validation`, `saveFile`/`fileExport`, `recovery`. | Good base; the gap is per-screen data/state, not calculations. |

### 1.2 Proposed approach (a refinement of the brief's)

The brief suggests detecting the app (`Capacitor.isNativePlatform()` + a UA marker)
and rendering a native layout per screen. Detection: **confirmed**. Where the
switch happens: **I recommend routing, not branching inside pages.**

| Option | Verdict |
|---|---|
| A. Each page checks `Capacitor.isNativePlatform()` on the client | ❌ First paint is the web layout, then it swaps → visible flash; both UIs ship in every page bundle. |
| B. Root layout reads `headers()` (UA) and each page branches | ⚠️ No flash, but `headers()` makes **every** route dynamic (no static prerender) and every web page file gets edited → risk to the web UI. |
| **C. `proxy.ts` rewrites app requests to a separate native route tree** | ✅ **Recommended.** |

**Option C in detail**

```
app/app/                  ← web pages: unchanged
app/app/native/           ← new: native pages (same URL structure)
    layout.tsx            ← AppBar + BottomNav shell, safe areas, theme tokens
    page.tsx              ← Dashboard (native)
    livestock/…  crops/…  machinery/…  more/…
app/proxy.ts              ← adds: if UA contains "MaruthamFMS-Android" and a native
                            page exists for this path → NextResponse.rewrite('/native' + path)
```

- **Same URLs** (`/crops/123` in both); the rewrite is internal, so deep links,
  notifications (Phase 3) and back-button logic are unaffected. Client-side
  navigations (RSC requests) carry the same UA and are rewritten the same way.
- **No flash**: the very first HTML is already the native layout.
- **Web untouched**: no web page file changes for routing; browsers never hit `/native/*`
  (direct requests to `/native/*` without the app UA return 404).
- **Gradual rollout**: `proxy.ts` rewrites only paths listed in an allow-list
  (`NATIVE_ROUTES`). A screen not yet built simply shows today's web page inside the
  app, so every stage ships and can be checked on the phone.
- **Escape hatch**: a "Use classic layout" switch in Settings (cookie `ui=web`) that
  `proxy.ts` respects — if a native screen ever misbehaves, the user is one tap from
  the known-good web screen without reinstalling.
- `Capacitor.isNativePlatform()` is still used **inside** native components for
  device features (haptics, share sheet, native speech in Phase 2).

### 1.3 Sharing logic: "only presentation is duplicated"

For each screen, logic moves out of the page into **headless hooks + action
modules**; both the web page and the native page call them.

```
app/features/<module>/
    use<Thing>.ts      data loading, derived values, state machines (no JSX)
    <thing>Actions.ts  save / update / delete + validation + activity logging
    *.test.ts          unit tests of the pure parts
```

Rules that keep the web UI identical:
1. Extraction is **mechanical and behaviour-preserving**: the web page keeps its JSX
   byte-for-byte; only `useState`/`supabase` blocks move behind a hook with the same
   names. Each extraction is its own commit.
2. Before/after **Playwright screenshot diffs** of every web screen (1280 px + 390 px)
   must be pixel-identical, plus the existing e2e suites (favourites, activity log,
   exports, buyer autocomplete, record lists) must stay green.
3. Validation messages, toasts, activity-log descriptions and Supabase payloads come
   from the shared action modules, so the two UIs can't drift apart.

**Feasible with the current code: yes.** Effort is dominated by extracting the crop
page; everything else is moderate. The alternative — one responsive UI — can't give a
genuinely different phone layout without changing the web UI, which is ruled out.

---

## 2. Design direction (defaults confirmed, with three adjustments)

I agree with the proposed direction. Adjustments:

1. **Bottom nav "More" also holds Machinery's other tools.** The web "Machinery" hub
   has Tractor, Kalappai and Rotavator. The bottom-nav tab is named **Tractor**
   (most used) but opens the Machinery hub when there is more than one machine type,
   so Kalappai/Rotavator stay one tap away. Chat moves from a floating bubble to a
   **More → Assistant** screen **and** keeps an optional floating button on Home only
   (it otherwise collides with the FAB).
2. **Bell stays in the top app bar on every screen** (motor/water first, unchanged
   order and logic) — not under More; motor turns are time-critical.
3. **Swipeable tabs only where sections are peers** (crop page, tractor, land details,
   cows). Swipe-between-tabs conflicts with horizontal chip rows and with the drag
   handle, so those areas stop horizontal swipe propagation.

---

## 3. Components and design tokens

### 3.1 Components (new, under `app/components/native/`)

| Component | Purpose |
|---|---|
| `NativeShell` | Safe-area frame: `AppBar` + scroll area + `BottomNav`; pull-to-refresh host; offline banner |
| `AppBar` | Title, back arrow (history-aware), bell, optional search/filter action, overflow menu; collapses on scroll |
| `BottomNav` | 5 tabs (Home, Livestock, Crops, Tractor, More), active indicator, badge support, 56 dp + gesture inset |
| `Card` / `StatCard` | Soft card; stat variant (label, big number, delta) |
| `RecordCard` | Replaces table rows: primary figure + date + 1–2 meta lines; tap to expand details; swipe or ⋮ for edit/delete |
| `RecordList` | Virtualised list + `CollapsibleRecordList` behaviour (latest 5, show all, month groups, search) |
| `SectionTabs` | Swipeable tabs (ViewPager-like) with sticky chip header |
| `ChipRow` | Horizontally scrolling filter chips (single / multi select) |
| `Fab` | Floating "+" (extended label on first visit); opens the add sheet for the current tab |
| `Sheet` | Bottom sheet (snap: half / full) and `FullScreenSheet` for long forms; Save pinned above the keyboard |
| `Field` set | `TextField`, `NumberField` (`inputMode="decimal"`), `MoneyField` (₹ prefix), `DateField`, `TimeField`, `Select`, `SegmentedControl`, `BuyerField` (wraps `BuyerAutocomplete`) |
| `ListItem` / `SettingsRow` | 56 dp rows with icon, title, value, chevron |
| `EmptyState`, `Skeleton*`, `ErrorState` | Reuse existing visuals, native sizing |
| `ConfirmSheet` | Replaces `alert`/`confirm` and `DeleteConfirmDialog` in native screens |
| `Snackbar` | Undo after delete (where the action can be undone) and save confirmation; wraps `react-hot-toast` |
| `Haptics` helper | Light tap on favourite/tab, success on save, warning on delete (`@capacitor/haptics`, no-op on web) |

### 3.2 Design tokens

Defined once as CSS variables under `[data-ui="native"]` (set by `native/layout.tsx`)
so they cannot affect the web UI.

| Token | Light | Dark |
|---|---|---|
| `--brand` | `#2D6A4F` | `#52B788` |
| `--brand-strong` | `#1B4332` | `#74C69D` |
| `--brand-soft` (chips, selected) | `#D8F3DC` | `#1B4332` |
| `--surface` (page) | `#F6F8F6` | `#0F172A` |
| `--card` | `#FFFFFF` | `#1E293B` |
| `--card-border` | `#E5EAE6` | `#334155` |
| `--text` | `#111827` | `#E5E7EB` |
| `--text-muted` | `#6B7280` | `#94A3B8` |
| `--income` | `#15803D` | `#4ADE80` |
| `--expense` | `#B91C1C` | `#F87171` |
| `--warning` | `#B45309` | `#FBBF24` |
| `--water` (motor/water) | `#0E7490` | `#22D3EE` |

| Scale | Values |
|---|---|
| Spacing (4-pt grid) | 4, 8, 12, 16, 20, 24, 32 |
| Radius | chips 999, inputs 12, cards 16, sheets 24 (top corners) |
| Elevation | card: 0 1 2 / 6%; sheet: 0 -4 16 / 12%; FAB: 0 4 12 / 20% |
| Type (Tamil-safe line heights) | Display 28/36 bold (big figures) · Title 20/28 semibold · Heading 17/24 semibold · Body 16/24 · Label 14/20 medium · Caption 12/18 |
| Touch | min 48×48 dp; list rows 56 dp; FAB 56 dp; bottom nav 56 dp + inset |
| Motion | 150 ms (press), 220 ms (sheet/tab), 280 ms (page); respects "reduce motion" |

Numbers use `tabular-nums`; money always `₹` + Indian grouping; dates `DD MMM` with year when not current.
Tamil: no letter-spacing, line-height +4 over Latin, labels may wrap to two lines (never truncated mid-word on buttons).

---

## 4. Screen-by-screen plan

Each entry: **phone problems today → native layout → shared logic (reused / to extract)**.
"Extract" names the hook/action module that both UIs will use.

### 4.1 Login & recovery (`/login`, `/forgot-password`, `/reset-password`)
- **Problems:** fine on a phone already; small checkbox/links; password reset links open the browser (Phase 5).
- **Native:** full-screen, logo header, 56 dp fields, show-password eye, Remember-me as a switch row, large primary button; recovery screens reuse the same frame.
- **Logic:** reuse `/api/auth/login`, `lib/recovery.ts`, `NewPasswordForm` logic, `lib/authFlags.ts`. Extract `useLogin` (rate-limit display, remember-me, language apply) from `login/page.tsx`.

### 4.2 Dashboard (`/`)
- **Problems:** 3 tall stat cards stack before any farm is visible; weather + header take ~half the first screen; voice/bell/dark toggle crowded; Add Farm button small.
- **Native:** compact header (greeting + weather chip), **horizontal stat strip** (3 mini stat cards, swipeable), farm list right below: favourites section + others, compact cards (already 66 px), ⋮⋮ handle drag, star; **FAB = Add farm**; voice as a mic action in the app bar opening the chooser sheet; pull-to-refresh.
- **Logic:** reuse `lib/farmOrder.ts` (`orderFarmIds`, `reconcileOrder`, `toggleFavourite`, `buildPrefRows`), `AnimatedNumber`, `WeatherWidget` data fetch. Extract `useFarmsWithPrefs` (load, debounced persist, revert-on-fail) and `useDashboardStats` from `app/page.tsx`. Drag: keep framer-motion `Reorder` + handle-only drag (proven on touch).

### 4.3 Farm page (`/farms/[id]`) and cultivations (`/crops`, `/cultivation`, `/farm`)
- **Problems:** long single form for farm details; cultivation list is a plain list; area validation messages via `alert()`.
- **Native:** farm header card (area used/remaining bar), "Cultivations" card list (crop, area, start date, status chip) → crop page; FAB = Start cultivation (sheet with crop chips + area + date); Edit farm in a full-screen sheet; motor sharing as its own card linking to Land → Water.
- **Logic:** extract `useFarm(id)` + `farmActions` (save, add cultivation with remaining-area check, activity log context).

### 4.4 Crop page (`/crops/[id]`) — all 9 crop types
- **Problems (largest screen):** ~4 long tabs of stacked forms; several wide tables (rice expenses, onion sales, turmeric sales, groundnut, harvest, fertilizer, weed) need horizontal scrolling; forms and lists interleave so records are far from the summary; many `type=number` inputs without numeric keypad hints; delete icons are tiny.
- **Native:**
  - **Header card**: crop icon, farm, days since start, status chip, net P&L (income − expense) big.
  - **Swipeable section tabs** (sticky): *Overview · Income · Expenses · Activities* (+ *Harvest* where the crop has it). Same sections as web, presented as tabs.
  - **Records as cards** via `RecordList` (latest 5, show all, month groups, search — already built as `CollapsibleRecordList`).
  - **FAB "+" per tab** opens the crop-specific form in a sheet:
    - Coconut: tree counts; income (small/large counts & price, dealer deduction preview); harvesting labour.
    - Sugarcane: income (tons × rate); labour per ton.
    - Turmeric: details; activity stages (B1–B7 incl. drums/drying days/bags/loading); bulb + finger sale.
    - Ellu, Kuchi kilangu, Fodder corn (cutting cycles + income), Onion (sale, storage expenses).
    - Nell (rice): details; unified rice expenses by stage (seed/transplant/harvest extras); income (market, qty, unit, rate).
    - Groundnut: details; expenses (dry-leaf rolling rolls × rate, seed purchase); income.
    - All crops: generic income/expense, harvest, fertilizer, weed removal, rice pesticide (`CropRecordSection`).
  - Edit/delete from each card's ⋮ menu; delete via `ConfirmSheet`.
- **Logic:** this is the main extraction. Split `crops/[id]/page.tsx` into `features/crops/`:
  `useCultivation(id)` (load, end date, details, delete), `useCropRecords(id)` (income/expense/harvest/fertilizer/weed fetchers), one **form controller per crop form** (`useCoconutIncomeForm`, `useRiceExpenseForm`, …) holding the field state, derived totals and the existing `save*` functions, plus `cropActions` (deletes + `logCrop` context). Pure calculations already shared: `recordGrouping`, `buyers`, `activityLog`, `validation`. Both UIs render the same controllers.

### 4.5 Livestock hub, cows & buffalo (`/livestock`, `/livestock/cows`, `/livestock/cows/[id]`)
- **Problems:** cows page has 4 tabs + nested collapsible cards; milk daily table is wide; month pickers are small arrows; OCR upload and manual entry compete for space.
- **Native:** hub = 4 large tiles (Cows, Goats, Hens, General expenses) with today's milk + month income. Cows: tabs *Animals · Milk · Income · Expenses*.
  - Milk: month switcher chip row; daily entries as cards (date, morning/evening litres, total, income); **FAB = Add milk** (sheet with Morning/Evening numeric fields, live total); "Scan milk card" as a secondary action (camera chooser from Phase 1); rate card at top; export in the overflow menu (native save from `lib/saveFile`).
  - Income: month summary card (expected, received, outstanding), payments as cards, FAB = Add payment.
  - Animal detail: profile card + edit sheet; delete in overflow.
- **Logic:** extract `useMilkCollections(type, month)`, `milkActions` (manual save/update, OCR batch save with replace/skip, rate edits), `useMilkIncome(type, month)` + `paymentActions`, `useCattleExpenses`; reuse `rateForDate`, weekly breakdown helpers, `geminiOCR`, `saveFile`.

### 4.6 Goats & hens (`/livestock/goats`, `/livestock/hens`, detail pages)
- **Problems:** three stacked sections (animals, sales, expenses) with tables; long pages.
- **Native:** tabs *Animals · Sales · Expenses*; animal cards (tag, breed, status chip); sale cards with buyer + amount; FAB per tab; sale sheet uses `BuyerField`.
- **Logic:** extract `useHerd('goats'|'hens')` and `herdActions` (identical shapes today — one hook serves both); reuse `buyers`, `activityLog`.

### 4.7 General livestock expenses (`/livestock/general-expenses`)
- **Native:** list of expense cards with status chip (Quoted/Accepted/Paid), filter chips by status/location, FAB = Add.
- **Logic:** extract `useGeneralExpenses` + actions.

### 4.8 Machinery & tractor (`/machinery`, `/machinery/tractor`, `/machinery/tractor/[id]`, kalappai, rotavator)
- **Problems:** six tabs that overflow horizontally; usage/diesel/oil tables wide; time inputs small; photos grid small.
- **Native:** tractor list cards with oil-due chip (red/amber/green from `tractorOilStatus`). Detail: header card (hours total, oil due in X h, insurance expiry), swipeable tabs *Usage · Diesel · Oil · Maintenance · Photos · Details*; records as cards with cumulative hours; FAB per tab (usage sheet with big time pickers + computed hours); photos as a 2-column grid with full-screen viewer.
- **Logic:** extract `useTractor(id)`, `useTractorUsage`, `useDiesel`, `useEngineOil`, `machineryRecordActions` (shared with `MachineryRecordSection`); reuse `lib/tractorOilStatus.ts`.

### 4.9 Land details & motor sharing (`/land-details`, `/land-details/[id]`)
- **Problems:** four tabs with collapsible cards; documents grid cramped (and on mobile the page can scroll sideways); motor schedule table small.
- **Native:** land list cards (area, survey no., documents count). Detail tabs *Overview · Water & motor · Location · Drawings · Documents*. Motor sharing card shows **whose turn now / ends at 6 PM / next turn** prominently (same calculator), partners as rows, schedule as a vertical timeline. Documents as cards with View (native viewer via `openDocument`) / Delete.
- **Logic:** extract `useLand(id)`, `landActions`, `useMotorSharing(farmId)` + `motorSharingActions`; reuse `lib/motorTurnCalculator.ts`, `lib/saveFile.ts`.

### 4.10 Finance (`/finance`)
- **Problems:** filter pills wrap into many rows; charts are wide and labels small.
- **Native:** filter chip rows (farm, crop, year) that scroll horizontally; summary stat cards (income, expense, net, margin); charts in full-width cards with tap-for-value tooltips; per-crop breakdown as cards; export in overflow menu.
- **Logic:** extract `useFinance(filters)` (aggregation now inline in the page); reuse `recharts`, `saveFile`.

### 4.11 Reports (`/reports`)
- **Problems:** long filter card before results; report table wide; PDF/Excel buttons small.
- **Native:** step layout — *Filters* sheet (chips + date range, the existing validation messages) → *Report* view: summary cards, crop × farm results as cards, expense category bars; sticky bottom action bar *Download PDF · Export Excel*.
- **Logic:** extract `useReport` (filter state, `filtersComplete`, validation, `generateReport`) and the PDF builder (`buildReportPdf`) out of the page; reuse `saveFile`.

### 4.12 Activity log (`/activity`)
- **Problems:** five filter selects stacked; entries fine.
- **Native:** filter chips (period, module, user, farm, crop) with a "Filters" sheet; entries as cards grouped by day (IST), "Farm › Crop" line, multi-select via long-press, bulk delete in the app bar, load more at the end.
- **Logic:** extract `useActivityLog(filters)` (paging, request sequencing, clear >90 days, bulk delete); reuse `istTime`, `activityLog` types.

### 4.13 Settings (`/settings`)
- **Native:** grouped `SettingsRow`s — Account (user, logout, logout all devices), Preferences (language, dark mode, "Use classic layout" switch), Storage (DB usage), About (version from the shell, privacy policy).
- **Logic:** extract `useDbStats`; logout actions shared; Phase 5 adds device-token cleanup.

### 4.14 Notification bell (all screens)
- **Problems:** dropdown panel is narrow on phones.
- **Native:** bell in the app bar opens a **full-height sheet**; sections and order unchanged (Water/Motor → Urgent → Updates → Tips), swipe a card to dismiss, "Clear all" in the sheet header, tap opens the related screen.
- **Logic:** reuse `lib/notificationSections.ts`; extract `useNotifications` (fetch, dismiss, clear) from `NotificationBell`.

### 4.15 Chatbot (`ChatWidget`)
- **Native:** **More → Assistant** full screen (messages, input pinned above keyboard, mic button), plus an optional bubble on Home only.
- **Logic:** extract `useChat` (history, send, copy, speech) from `ChatWidget`; speech through `lib/speech.ts` (Phase 2).

### 4.16 Voice sheets (livestock, crop, tractor)
- **Problems:** already bottom sheets; long confirm forms; WebView has no speech (Phase 2).
- **Native:** same three flows as full-height sheets with a large pulsing mic, live transcript, then a confirm form using native `Field`s; Save pinned.
- **Logic:** keep the existing components' keyword parsing (`voiceKeywords`, `cropVoiceKeywords`, `tractorVoiceKeywords`), API calls and save functions; Phase 2's `lib/speech.ts` adapter replaces `webkitSpeechRecognition`. Extract `useVoiceFlow` per sheet so only the confirm-form rendering differs.

### 4.17 More, privacy policy, offline
- **More** tab: list of Finance, Reports, Land details, Activity log, Settings, Assistant (+ Kalappai, Rotavator).
- Privacy policy: same content, native typography.
- Offline: existing native offline screen (Phase 1) + in-app offline banner.

---

## 5. Navigation map (every destination reachable)

| Web sidebar / entry | Native location |
|---|---|
| Dashboard | **Home** tab |
| Land Details | More → Land details (also from farm page) |
| Crops | **Crops** tab |
| Livestock | **Livestock** tab |
| Machinery (Tractor, Kalappai, Rotavator) | **Tractor** tab (hub when >1 machine type) |
| Finance | More → Finance |
| Reports | More → Reports |
| Activity Log | More → Activity log |
| Settings | More → Settings |
| Chat bubble | More → Assistant (+ Home bubble) |
| Bell | App bar, every screen |
| Voice menu | App bar mic on Home, Livestock, Crops, Tractor |
| Language / dark mode toggles | Settings (+ quick toggle in More header) |
| Logout | Settings |

---

## 6. Staged rollout (each stage ships; phone check after each)

| Stage | Scope | Phone check (owner) |
|---|---|---|
| 0 | `proxy.ts` rewrite + `NATIVE_ROUTES` allow-list (empty) + `native/layout.tsx` shell (AppBar, BottomNav, tokens) + "Use classic layout" switch. Screenshot-diff harness for the web. | App looks identical to today (no routes enabled); web screenshots identical. |
| 1 — pilot | Dashboard (+ More tab with links to existing web pages) | Farms, favourites, drag order, weather, stats, bell, voice menu; switch back to classic and forth. |
| 2 | Livestock: hub, cows (milk, income, expenses), goats, hens, general expenses | Add/edit/delete milk, OCR card, payments, sales with buyer autocomplete, exports. |
| 3 | Tractor & machinery | Usage times, diesel, oil due, maintenance, photos. |
| 4 | Land details & motor sharing | Turn status, partners, documents view. |
| 5 | Crops: shell + Overview/Income/Expenses for coconut first, then each crop type (one per sub-stage) | Every form of that crop, record lists, deletes, activity log entries. |
| 6 | Finance, Reports, Activity log, Settings, Assistant | Filters, PDF/Excel, bulk delete, logout(all). |
| 7 | Remove "pilot" flags; parity audit (§8) signed off | Full checklist on the phone. |

Each stage: extract shared hooks (web screenshots identical) → build native screen →
add its route to `NATIVE_ROUTES` → Playwright (390 px, app UA) e2e for that screen →
deploy → **you check on the phone** before the next stage.

---

## 7. Risks and mitigations

| Risk | Mitigation |
|---|---|
| **Duplicated maintenance** — a new field added to the web form only | Field state and save payloads live in the shared controllers/actions; a new field is added there once and both UIs must render it (TypeScript makes the native form fail to compile if a required controller field is unused → enforced via a `satisfies` field list per form). Parity checklist updated per change. |
| **Regressions in the web UI** while extracting hooks | Mechanical extraction, one screen per commit, pixel-identical screenshot diffs at 1280/390 px + existing e2e suites as the gate. |
| **Crop page size** (5.4k lines) | Extract per crop form, not all at once; coconut first as the template; e2e per crop type. |
| **Voice sheets inside the new layout** | They stay overlay sheets above the shell (z-index above BottomNav/FAB); Phase 2 speech adapter must land first; mic permission prompt tested per sheet. |
| **Drag ordering inside the new layout** | Reuse the proven handle-only `Reorder` + `reconcileOrder`; the native scroller gets `layoutScroll`; BottomNav and swipe-tabs must not capture vertical pointer moves from the handle (tested with touch e2e like today's). |
| **Rewrite misrouting** (web user gets native page or vice versa) | Rewrite only on the exact UA marker and only for allow-listed paths; `/native/*` 404s for browsers; e2e for both UAs per route. |
| **Caching** (CDN serving the wrong variant) | Rewrites change the internal path, so cached entries are per variant; no shared cache key between `/x` and `/native/x`. |
| **Tamil text overflow** in compact cards | Type scale with Tamil line heights; every native screen tested in Tamil at 360 px width. |
| **Bundle size** | Native pages are separate routes; web bundles don't grow. |

---

## 8. Parity checklist (reuses FEATURE_PARITY.md)

Every row of `FEATURE_PARITY.md` (§1–§8, items 1.1–8.10) gets two extra columns:
**Native screen** (where it lives in the new UI) and **Native verified** (e2e + phone).
A stage is complete only when all its rows are ✅ in both columns. Summary mapping:

| FEATURE_PARITY section | Native screens |
|---|---|
| 1 Auth (1.1–1.9) | 4.1, 4.13 |
| 2 Dashboard (2.1–2.12) | 4.2, 4.14, 4.15, 4.16 |
| 3 Livestock (3.1–3.15) | 4.5, 4.6, 4.7, 4.16 |
| 4 Crops (4.1–4.12) | 4.3, 4.4, 4.16 |
| 5 Machinery (5.1–5.9) | 4.8, 4.16 |
| 6 Land (6.1–6.6) | 4.9 |
| 7 Finance/Reports/Activity/Settings (7.1–7.7) | 4.10–4.13 |
| 8 Cross-cutting (8.1–8.10) | tokens §3, shell (Stage 0), all screens |

Additional native-only checks per screen: 48 dp targets, numeric keypad on number
fields, Save visible above the keyboard, pull-to-refresh, dark mode, Tamil at 360 px,
back button returns to the previous tab/screen, haptics.

---

## 9. Database

No schema change is needed for the native UI: it reads and writes the same tables
through the same shared actions. (Optional later: persist "Use classic layout" per
user instead of per device — not required.)
