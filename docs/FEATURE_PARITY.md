# Marutham FMS — Android app feature parity checklist

The Android app is a Capacitor shell that loads the live site
(`https://marutham-fms.vercel.app`) in an Android WebView. Every feature below
must behave the same in the app as on the web. Paths are relative to `app/`.

**Status legend** (WebView column)

| Mark | Meaning |
|---|---|
| ✅ | Works in the WebView as-is (standard HTML/JS the WebView supports) |
| 🔧1 | Broken in a plain WebView — fixed in Phase 1 |
| ⏳N | Needs native work — planned for Phase N |
| ⚠️ | Works with a known difference (explained) |

**Verified column:** `web-auto` = covered by the automated web tests run in
this repo (Playwright at 1280px/390px); `device` = must be checked by hand on the
phone (steps given). Filled in as phases complete.

---

## 1. Auth

| # | Feature | File(s) | How to verify | WebView | Verified |
|---|---|---|---|---|---|
| 1.1 | Username + password login (server route, rate-limited) | `app/login/page.tsx`, `app/api/auth/login/route.ts` | Log in as your user → dashboard opens, "Welcome" toast | ✅ | web-auto · device |
| 1.2 | Remember me (30 days) | `app/login/page.tsx` (`marutham_remember_me`), `components/InactivityTimer.tsx` | Tick it, log in, force-close the app, reopen → still signed in | ⏳5 (session persistence check) | device |
| 1.3 | Inactivity soft-lock (lock cookie, re-verify) | `components/InactivityTimer.tsx`, `lib/lockCookie.ts`, `proxy.ts` | Leave idle past the timeout → bounced to login; log in → back | ✅ | device |
| 1.4 | Logout (this device) | `components/Sidebar.tsx`, `app/settings/page.tsx` | Settings → Logout → login page | ✅ | device |
| 1.5 | Logout all devices | `app/settings/page.tsx` (`signOut({scope:"global"})`) | Settings → Logout all devices → other phone also signed out | ⏳5 (also delete device tokens) | device |
| 1.6 | Forgot password (username or email, link only) | `app/forgot-password/page.tsx`, `app/api/auth/recover/route.ts` | Enter username → "If an account matches…" screen | ✅ | web-auto |
| 1.7 | Reset password page (hash / token_hash / code links, expired, wrong-browser) | `app/reset-password/page.tsx`, `lib/recovery.ts`, `components/RecoveryLinkForwarder.tsx` | Open reset email link → set password → sign in | ⏳5 (App Links so the email link opens the app) | web-auto · device |
| 1.8 | OTP recovery (flag off) | `lib/authFlags.ts`, `app/api/auth/recover/verify/route.ts` | Hidden while `NEXT_PUBLIC_RECOVERY_OTP_ENABLED` is not `true` | ✅ | web-auto |
| 1.9 | Privacy policy | `app/privacy-policy/page.tsx` | Login → Privacy Policy link opens the page | ✅ | device |

## 2. Dashboard

| # | Feature | File(s) | How to verify | WebView | Verified |
|---|---|---|---|---|---|
| 2.1 | Stats (Total farms, area, active crops, animated numbers) | `app/page.tsx`, `components/AnimatedNumber.tsx` | Numbers count up and match the web | ✅ | web-auto |
| 2.2 | Weather banner (Open-Meteo, time-aware icon) | `components/WeatherWidget.tsx` | Banner shows today's weather | ✅ | device |
| 2.3 | Farm list, open farm on tap | `app/page.tsx` | Tap a farm → farm page | ✅ | web-auto |
| 2.4 | Favourite star (per user) | `app/page.tsx`, `lib/farmOrder.ts` | Star a farm → moves to Favourites, survives reload | ✅ | web-auto |
| 2.5 | Drag reorder by ⋮⋮ handle (touch), saved per user | `app/page.tsx`, `lib/farmOrder.ts` | Drag a card by ⋮⋮ → order kept after app restart | ✅ | web-auto · device |
| 2.6 | Compact mobile cards, no scroll jump | `app/page.tsx`, `components/PullToRefresh.tsx` | Scroll the list fast → nothing jumps | ✅ | web-auto |
| 2.7 | Pull to refresh (top of list) | `components/PullToRefresh.tsx` | Pull down at the very top → "Refreshing…" | ✅ | device |
| 2.8 | Add farm modal / delete farm | `app/page.tsx` | Add a farm, delete it | ✅ | device |
| 2.9 | Unified voice menu (livestock / crops / tractor) | `app/page.tsx` | Mic → menu with 3 options | ⏳2 (speech) | device |
| 2.10 | Notification bell (motor first, dismiss, clear all, badge) | `components/NotificationBell.tsx`, `lib/notificationSections.ts` | Bell shows Water/Motor on top | ✅ | web-auto |
| 2.11 | Chat assistant (Claude/Gemini route, voice input, copy) | `components/ChatWidget.tsx`, `app/api/chat/route.ts` | Ask a question → answer; copy button | ✅ text · ⏳2 voice | device |
| 2.12 | Dark mode toggle | `components/DarkModeToggle.tsx` (next-themes) | Toggle → whole app switches | ✅ | device |

## 3. Livestock

| # | Feature | File(s) | How to verify | WebView | Verified |
|---|---|---|---|---|---|
| 3.1 | Livestock hub | `app/livestock/page.tsx` | Opens with Cows/Goats/Hens/General | ✅ | device |
| 3.2 | Cows & buffalo list, add, delete | `app/livestock/cows/page.tsx` | Add a cow, delete it | ✅ | device |
| 3.3 | Cow detail: overview edit, delete | `app/livestock/cows/[id]/page.tsx` | Edit name → saved | ✅ | device |
| 3.4 | Milk collection (manual, edit, delete, bulk delete) | `components/MilkCollectionSection.tsx` | Add today's milk; edit; delete | ✅ | device |
| 3.5 | Milk card OCR upload (photo → rows) | `components/MilkCollectionSection.tsx`, `app/api/ocr/route.ts` | Upload a card photo → rows appear | ✅ (file chooser incl. camera) | device |
| 3.6 | Milk rates (add / edit) | `components/MilkCollectionSection.tsx` | Change rate → saved | ✅ | device |
| 3.7 | Milk payments | `components/MilkIncomeSection.tsx` | Add payment, edit, delete | ✅ | device |
| 3.8 | Milk Excel export (collection & income) | `components/MilkCollectionSection.tsx`, `components/MilkIncomeSection.tsx` (file-saver) | Export → file saved to Downloads | 🔧1 | device |
| 3.9 | Cattle expenses (add, delete, bulk delete) | `components/CattleExpensesSection.tsx` | Add expense, delete | ✅ | device |
| 3.10 | Goats: list, add, sale (buyer autocomplete), expenses | `app/livestock/goats/page.tsx` | Add sale with buyer suggestion | ✅ | web-auto |
| 3.11 | Goat detail edit/delete | `app/livestock/goats/[id]/page.tsx` | Edit, delete | ✅ | web-auto |
| 3.12 | Hens: list, add, sale, expenses | `app/livestock/hens/page.tsx` | Same as goats | ✅ | device |
| 3.13 | Hen detail edit/delete | `app/livestock/hens/[id]/page.tsx` | Edit, delete | ✅ | device |
| 3.14 | General livestock expenses | `app/livestock/general-expenses/page.tsx` | Add, edit, delete | ✅ | device |
| 3.15 | Livestock voice entry (milk/expense/income) | `components/VoiceBottomSheet.tsx`, `app/api/voice-agent/route.ts` | Speak "இன்று காலை 5 லிட்டர் பால்" → form filled → save | ⏳2 | device |

## 4. Crops (9 types: coconut, sugarcane, turmeric, ellu, kuchi kilangu, onion, fodder corn, nell, groundnut)

| # | Feature | File(s) | How to verify | WebView | Verified |
|---|---|---|---|---|---|
| 4.1 | Crops list / cultivation pages | `app/crops/page.tsx`, `app/cultivation/page.tsx`, `app/cultivation/[crop]/page.tsx`, `app/farm/page.tsx` | Open each | ✅ | device |
| 4.2 | Farm page: add cultivation, motor sharing | `app/farms/[id]/page.tsx`, `components/MotorSharingSection.tsx` | Start a cultivation | ✅ | device |
| 4.3 | Crop overview: end date, details, delete | `app/crops/[id]/page.tsx` | Set end date | ✅ | device |
| 4.4 | Crop-specific details (coconut trees, turmeric, nell, ellu, kuchi, groundnut) | `app/crops/[id]/page.tsx` | Save details for each | ✅ | device |
| 4.5 | Income forms per crop (+ buyer name/phone autocomplete) | `app/crops/[id]/page.tsx`, `components/BuyerAutocomplete.tsx` | Coconut income: pick saved buyer → phone filled | ✅ | web-auto |
| 4.6 | Income/expense lists: latest 5, show all, months, search | `components/CollapsibleRecordList.tsx` | 30 rows → latest 5 → Show all → months | ✅ | web-auto |
| 4.7 | Expense forms (generic, rice stages, onion storage, coconut labour, sugarcane labour) | `app/crops/[id]/page.tsx` | Add each | ✅ | device |
| 4.8 | Harvest / fodder cuttings | `app/crops/[id]/page.tsx` | Add cutting | ✅ | device |
| 4.9 | Fertilizer, weed removal, turmeric activities, rice pesticide | `app/crops/[id]/page.tsx`, `components/CropRecordSection.tsx` | Add each | ✅ | device |
| 4.10 | Groundnut income/expenses | `app/crops/[id]/page.tsx` | Add, delete | ✅ | device |
| 4.11 | Crop voice entry | `components/CropVoiceBottomSheet.tsx`, `app/api/crop-voice-agent/route.ts` | Speak an income | ⏳2 | device |
| 4.12 | Reminders | `components/RemindersSection.tsx` | Add reminder, complete | ✅ | device |

## 5. Machinery

| # | Feature | File(s) | How to verify | WebView | Verified |
|---|---|---|---|---|---|
| 5.1 | Machinery hub, tractor list, add tractor | `app/machinery/page.tsx`, `app/machinery/tractor/page.tsx` | Add tractor | ✅ | device |
| 5.2 | Tractor overview edit / delete | `app/machinery/tractor/[id]/page.tsx` | Edit | ✅ | device |
| 5.3 | Usage (time in/out, hours) | same | Add usage | ✅ (time picker) | device |
| 5.4 | Diesel | same | Add/edit/delete | ✅ | web-auto |
| 5.5 | Engine oil + oil-due banner | same, `lib/tractorOilStatus.ts` | Add oil change | ✅ | device |
| 5.6 | Maintenance sections (gear/hydraulic oil, tyre, battery, repairs) | `components/MachineryRecordSection.tsx` | Add record | ✅ | device |
| 5.7 | Tractor photos (upload, view, delete) | `app/machinery/tractor/[id]/page.tsx` | Upload a photo from camera/gallery | ✅ (file chooser) | device |
| 5.8 | Kalappai / Rotavator | `app/machinery/kalappai/page.tsx`, `app/machinery/rotavator/page.tsx` | Add record | ✅ | device |
| 5.9 | Tractor voice entry | `components/TractorVoiceBottomSheet.tsx`, `app/api/tractor-voice-agent/route.ts` | Speak usage | ⏳2 | device |

## 6. Land

| # | Feature | File(s) | How to verify | WebView | Verified |
|---|---|---|---|---|---|
| 6.1 | Land list | `app/land-details/page.tsx` | Opens | ✅ | device |
| 6.2 | Basic info / water & motor / soil / location save | `app/land-details/[id]/page.tsx` | Save each | ✅ | device |
| 6.3 | Google Maps link (opens Maps, copy link) | same | Tap link → Maps app; Copy → clipboard | 🔧1 (external link → system app) | device |
| 6.4 | Farm drawings: upload, view image, **view PDF** | same | Upload a PDF → "View Full PDF" | 🔧1 (`window.open()` returns null in WebView) | device |
| 6.5 | Land documents: upload, **view**, delete | same | Upload patta photo → View | 🔧1 (same) | device |
| 6.6 | Motor sharing: partners, turn schedule, 6 PM hand-off | `components/MotorSharingSection.tsx`, `lib/motorTurnCalculator.ts` | Add partner, check schedule | ✅ | device |

## 7. Finance, reports, activity, settings

| # | Feature | File(s) | How to verify | WebView | Verified |
|---|---|---|---|---|---|
| 7.1 | Finance (filters, totals, charts) | `app/finance/page.tsx` | Open, filter | ✅ | device |
| 7.2 | Reports: empty filters + validation, generate | `app/reports/page.tsx` | Generate a report | ✅ | web-auto |
| 7.3 | Reports **PDF download** (jsPDF) | same | Download PDF → saved + opens | 🔧1 | device |
| 7.4 | Reports / tables **Excel export** | `components/ExportButton.tsx` | Export → saved | 🔧1 | device |
| 7.5 | Activity log: filters (user/module/period/farm/crop), IST, load more, select+delete, clear >90 days | `app/activity/page.tsx`, `lib/activityLog.ts` | Filter by farm | ✅ | web-auto |
| 7.6 | Settings: DB usage, refresh | `app/settings/page.tsx`, `app/api/db-size/route.ts` | Shows MB used | ✅ | device |
| 7.7 | Settings: logout / logout all devices | same | see 1.4 / 1.5 | ✅ / ⏳5 | device |

## 8. Cross-cutting

| # | Feature | File(s) | How to verify | WebView | Verified |
|---|---|---|---|---|---|
| 8.1 | Tamil / English (per-user language) | `lib/useLang.ts`, `lib/labels.ts` | Switch language → whole app | ✅ | device |
| 8.2 | Dark mode | next-themes | Toggle | ✅ | device |
| 8.3 | Offline banner (in-app) | `components/OfflineMessage.tsx` | Airplane mode while app open → banner | ✅ | device |
| 8.4 | **App opened with no network** | — | Airplane mode, open app → offline screen with Retry | 🔧1 (native offline page) | device |
| 8.5 | Activity logging on every add/edit/delete | `lib/activityLog.ts` | Add a record → Activity Log entry | ✅ | web-auto |
| 8.6 | PWA manifest / install | `public/manifest.json` | n/a inside the app | ⚠️ not used by the app | — |
| 8.7 | Motor-turn browser notifications (service worker) | `components/MotorTurnNotifier.tsx`, `public/sw.js` | — | ⚠️ WebView has no `Notification` API → silently skipped; replaced by native push in ⏳3 | device |
| 8.8 | Android back button | — | Back from a page → previous page; on Dashboard/Login → leaves app | 🔧1 | device |
| 8.9 | Status bar colour, safe areas, keyboard pushes form up | — | Forms not hidden by keyboard; no content under status bar | 🔧1 | device |
| 8.10 | Portrait lock | — | Rotate phone → stays portrait | 🔧1 | device |

---

## Browser-only APIs in use, and how they behave in the Android WebView

| API | Where | In a plain Android WebView | Plan |
|---|---|---|---|
| `webkitSpeechRecognition` (ta-IN / en-IN, continuous, interim) | `VoiceBottomSheet`, `CropVoiceBottomSheet`, `TractorVoiceBottomSheet`, `ChatWidget` | **Not supported** — the constructor is missing or errors (`not-allowed`/`network`); voice shows "not supported" | Phase 2: `lib/speech.ts` adapter → native plugin in the app, browser API on web |
| `speechSynthesis` | not used | — | — |
| `localStorage` | login (remember me, attempts), `useLang`, bell dismissals, motor notifier, chat, activity log user | ✅ persisted in app data; cleared only on uninstall / "Clear data" | — |
| Cookies (`document.cookie`, Supabase SSR auth cookies, lock cookie) | `lib/supabase.js`, `lib/lockCookie.ts`, `proxy.ts` | ✅ persisted by Android `CookieManager`; the shell flushes cookies when the app goes to background | Phase 1 flush; Phase 5 verify restart |
| `Notification` API / `serviceWorker` push | `MotorTurnNotifier`, `public/sw.js` | ❌ `Notification` does not exist in WebView → feature silently does nothing | Phase 3: native FCM push + local notifications |
| `window.open()` (no URL, then `document.write`) | `land-details/[id]` view document / view PDF | ❌ returns `null` (no multiple windows) → button does nothing | Phase 1: native "open file" bridge (data URL → file → system viewer) |
| `<iframe src="data:application/pdf…">` | same | ❌ WebView cannot render PDFs | Phase 1: opened in the phone's PDF viewer instead |
| Downloads via `<a download href="blob:…">` (file-saver `saveAs`, jsPDF `.save()`) | `ExportButton`, `MilkCollectionSection`, `MilkIncomeSection`, `reports` | ❌ nothing happens (WebView ignores blob downloads) | Phase 1: native download bridge → saved to **Downloads**, toast + open |
| `<input type="file" accept="image/*">` / `image/*,.pdf` | milk OCR, tractor photos, land drawings/documents | ✅ Capacitor's chooser (gallery / files / camera) | Camera permission declared in Phase 1 |
| `navigator.clipboard.writeText` | chat copy, Google Maps link copy | ✅ on HTTPS with a tap (secure context) | — |
| `<input type="date">` / `type="time"` | ~60 inputs | ✅ native Android date/time pickers | — |
| `alert()` / `confirm()` | farm page, crop record section, settings, export, chat, milk upload | ✅ Capacitor shows native dialogs | — |
| External links (`target="_blank"`, Google Maps) | `land-details/[id]` | ⚠️ would load inside the app | Phase 1: other domains open in the system browser / Maps app |
| `window.print` | not used | — | — |
| Geolocation | not used (weather uses fixed coordinates) | — | — |
| Camera / microphone (`getUserMedia`) | not used directly (speech uses the recogniser) | — | Phase 2: `RECORD_AUDIO` permission |
| `navigator.onLine` / online events | `OfflineMessage` | ✅ | Phase 1 adds a native offline start screen |
| `window.location` reload/replace | recovery forwarder, reset page, inactivity, error boundary | ✅ | — |
