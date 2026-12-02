---
intent: ./intent.md
design: ./design-changes.md
type: feature
base_commit: 784446b281fb2b165321a307af6989c8200d863c
---

# Spec: Brewlog

## Objective
Brewlog is a coffee tasting journal web application for a single coffee drinker, used on a local or private deployment. It lets the user record, review and organize the brews they make, so they remember what they tasted and can find their best brews again. A modern, eye-catching landing page explains the product and leads into the app page, where the user lists, adds, edits, deletes, searches, filters and sorts brews and manages brew methods. Every change is persisted in PostgreSQL through a backend.

## Summary
New greenfield app: an Angular 22 frontend (landing page `/`, journal page `/journal` with overlays for the brew form, brew detail, delete confirmation and methods dialog) and a Spring Boot 4.2 / Java 25 backend with a REST API on PostgreSQL 17. The backend owns validation, uniqueness, filtering, sorting, pagination and method reassignment. Both sides ship with unit, integration and end-to-end tests, Docker images and path-filtered CI.

## Constraints
- Backend Java Spring Boot → Technical design → Backend
- Frontend Angular → Technical design → Frontend
- Database PostgreSQL → Technical design → Data model
- Greenfield (no existing code) → Technical design → Repository and tooling
- Single user, no authentication; deployed only locally or privately → B1, Technical design → Deployment, Out of scope
- Landing and app page responsive on phone and desktop → R42
- Brew fields (name required + unique ignoring case, bean, origin, method from dropdown, roast Light/Medium/Dark, rating 1–5, creation date defaulting to today and editable, optional tasting notes) → B2–B8, R12–R18, R22–R25
- Brew methods: predefined list + "Other"; add by free text, saved and selectable later → B10, B12, R29–R31
- All methods except "Other" can be renamed or deleted → B11, R37
- Renaming updates the method shown on every brew using it → B13, R32, R33 (now confirmed in a step view, from grilling)
- Deleting a method reassigns its brews to "Other" → B14, R34–R36, R40 (now with optional per-brew targets, "Other" by default, from grilling)
- Deleting a brew asks for confirmation and is permanent → B16, R27, R28
- Text search on brew name; filters method, roast, minimum rating; sort by date or rating asc/desc, default newest first; all combine → B17–B20, R5–R10
- Out of scope: authentication/multiple accounts, public deployment, photos, statistics → Out of scope

## Business rules

### B1 — Single private user
There is exactly one user and no authentication; the app runs only on a local or private deployment.

### B2 — Brew fields
A brew has: brew name, bean name, origin, brew method, roast level, rating, creation date (all required) and tasting notes (optional).

### B3 — Text normalisation
Every text value (brew name, bean name, origin, tasting notes, method name, search) is trimmed at both ends before validation and storage. A value of only spaces counts as empty; empty tasting notes are stored as null. (from grilling)

### B4 — Length limits
After trimming: brew name, bean name and origin at most 100 characters, method name at most 50, tasting notes at most 2000. Over-long input is never cut off: it is rejected with an inline error. (from grilling)

### B5 — Unique brew names
Brew names are unique ignoring case. The check excludes the brew itself, so changing only the capitals of a brew's own name is allowed. (from grilling)

### B6 — Rating
The rating is a whole number from 1 to 5.

### B7 — Roast level
The roast level is one of Light, Medium, Dark.

### B8 — Creation date
The creation date defaults to today (the browser's local date) when creating, is editable in create and edit, and may not be after today. The server rejects dates after its own today + 1 day, to tolerate time-zone differences. (from grilling)

### B9 — Insertion order
The time each brew was added is stored but never shown; it only breaks sort ties. Brews have no "last edited" date. (from grilling)

### B10 — Predefined methods
On first start the methods Espresso, Pour Over, French Press, AeroPress, Moka Pot, Cold Brew and the protected "Other" exist. (from grilling)

### B11 — "Other" is protected
"Other" can't be renamed or deleted. Every other method, predefined or custom, can be.

### B12 — Unique method names
Method names are unique ignoring case (so no custom method can be called "other"). The check excludes the method itself, so changing only its capitals is allowed. (from grilling)

### B13 — Renaming a method
A rename changes the method on every brew that uses it. If at least 1 brew uses the method, the user first confirms in a step view listing those brews; declining changes nothing. With 0 brews the rename saves directly. (from grilling; replaces the intent's unconfirmed rename)

### B14 — Deleting a method
Deleting a method moves each of its brews to a method the user picks per brew, "Other" by default; brews left untouched move to "Other". A method with 0 brews is deleted after a simple confirmation. The delete toast always says "reassigned". (from grilling; extends the intent's "reassign to Other")

### B15 — Stale method deletions
When a method is deleted, a chosen target that no longer exists sends the brew to "Other". A listed brew that no longer exists or no longer uses the method is ignored. A brew of the method that wasn't listed goes to "Other". The delete always succeeds and reports the number of brews actually moved. (from grilling)

### B16 — Deleting a brew
Deleting a brew needs a confirmation and is permanent; there is no undo.

### B17 — Search
Search finds brews whose name contains the trimmed search text, ignoring case. The characters % and _ match literally. Empty search means no search. (from grilling)

### B18 — Filters
The filters are method (exact method), roast level (exact) and minimum rating (rating ≥ value: 2, 3, 4 or 5). They combine with each other, with search and with sort (AND). No minimum rating is shown as "Any rating". The phone "Filters" badge counts the active search (non-blank after trimming), method, roast and minimum rating (0–4), is hidden at 0, and never counts sort. (from grilling)

### B19 — Sort
Newest first (default): creation date descending, then most recently added first. Oldest first: date ascending, then earliest added first. Highest rated: rating descending, then newest date, then most recently added. Lowest rated: rating ascending, then newest date, then most recently added. (from grilling)

### B20 — Pagination
The journal shows 12 brews per page. Any change to search, filter or sort goes back to page 1. After a delete, the list reloads on the same page, or on the previous page if the current page became empty. With 7 or fewer pages, the desktop pagination shows every page number; with more than 7, it shows the first page, the last page, the current page ±1 and a non-clickable "…" for each gap, except that a gap of exactly one page shows that page's number. (from grilling)

### B21 — Method order
The brew form's method dropdown and the journal's Method filter list methods A–Z (ignoring case), with "Other" last. The methods dialog lists the predefined methods in the fixed order of B10, then custom methods A–Z, then "Other". A renamed predefined method keeps its place in that order. (from grilling)

### B22 — Method icon
Each predefined method has its own icon, which stays with it after a rename. Custom methods and "Other" use the generic cup. (from grilling)

### B23 — Singular counts
Counts use "brew" for exactly 1 and "brews" otherwise. (from grilling)

### B24 — Toasts
Every toast is shown for 4 seconds. (from grilling)

### B25 — Changes made elsewhere
If a brew was deleted elsewhere (e.g. another tab), saving its edit offers "Save as new brew". A delete of an already-deleted brew closes the confirmation and reports with a toast that the brew no longer exists. If the chosen method was deleted, the brew can't be saved until another method is chosen. A method deleted elsewhere is removed from the methods dialog with a toast. In every case the list refreshes. (from grilling)

### B26 — One change at a time
While a change is being sent (a POST, PATCH, PUT or DELETE: saving a brew, deleting a brew, or adding, renaming or deleting a method), its button can't send it again, and every other button of the same window, those that close, cancel, keep or go back included, is blocked and can't be clicked until the server answers; Esc and a click outside the window do nothing. Buttons behind the window aren't changed. While data is only being loaded (a GET), closing stays possible. (from grilling)

### B27 — Clearing save errors
An error the server gave for a brew form field stays on that field until the user changes it. Until then it counts like a client error, so the form can't be sent. A banner in the brew form shows what the last save attempt found, until the next submit, whether its errors came from the client, from the server's field errors or from a server failure. (from grilling)

### B28 — One database error per save
A brew save runs its format checks (B3, B4, B6–B8 and the required fields) first and answers all of their errors together. Only when none fail does it run the database checks, in this order: unique name (B5), then whether the chosen method still exists (B25). It answers only the first of these that fails, so a duplicate name or a gone method always comes alone, and a duplicate name wins over a gone method. (from grilling)

### B29 — Journal URL history
Search, filter, sort and page changes the user makes add a browser history entry. Changes the app makes itself replace the current entry: removing invalid list params from the URL, moving from a page past the last to the last page, and stepping back to the previous page after a delete emptied the current one. (from grilling)

## Requirements

Example data: journal with 41 brews; today is 1 Nov 2026 in the browser and on the server.

### R1 — Landing page
**Given** the user opens `/`, **when** the page loads, **then** it shows the hero "Remember every cup worth remembering.", the sections "A ledger for the cups you love.", "Brew. Log. Rediscover." and "Your next great cup starts with the last one." with the three local photos and their credits. "Open my journal" (hero and closing CTA) and "Open journal →" navigate to `/journal`, "How it works" scrolls to `#how`, and the brand mark goes to the top of `/`.
- **Rules:** B1
- **Screens:** `landing` (default)

### R2 — Journal default list
**Given** 41 brews, **when** the user opens `/journal`, **then** the count reads "41 brews", 12 cards show page 1 sorted newest first, the footer reads "Showing 1–12 of 41", and pages 1–4 are shown with ‹ disabled. Each card shows the method icon and name, the brew name, "Bean · Origin", the rating as beans, the roast tag, the notes clamped to 3 lines (or "No tasting notes") and the date as "28 Oct 2026".
- **Rules:** B19, B20, B22
- **Screens:** `brews` (default)

### R3 — Empty journal
**Given** 0 brews, **when** `/journal` loads, **then** the count reads "No brews yet", the toolbar is hidden, and the panel "Your journal is waiting" shows the button "+ Log your first brew", which opens the brew form (create).
- **Screens:** `brews` (empty)

### R4 — Loading and load error
**Given** the list request is in flight, **then** 6 skeleton cards show with `aria-busy`. **Given** the list request fails (network or 5xx), **then** the panel "We couldn’t load your brews" / "The Brewlog server didn’t respond. Check that the backend is running, then try again. Your entries are safe." shows with "Try again", which reloads the list (loading, then default or error).
- **Screens:** `brews` (loading, error)

### R5 — Search
**Given** brews "Kenyan Morning", "KENYA AA Batch" and "Sunday Moka", **when** the user types "  kenya " in Search, **then** after 250 ms the list shows the two Kenya brews, the count reads "2 of 41 brews", a search chip "“kenya”" appears, and the URL contains `q=kenya`. **When** the search is "50%", **then** only names containing "50%" literally match. **When** the search is only spaces, **then** no search applies.
- **Rules:** B3, B17, B23
- **Screens:** `brews` (filtered)

### R6 — Filters combine
**Given** 3 brews that are Pour Over, Light and rated 4 or more, **when** the user picks Method "Pour Over", Roast "Light", Min. rating "4+" and Sort "Highest rated", **then** exactly those 3 show, highest rating first. The count reads "3 of 41 brews", the footer reads "Showing 1–3 of 3" with no pagination, there are chips for method, roast and min rating (none for sort), and the phone "Filters" badge reads "3". With the search "kenya" added, the badge reads "4"; with only the sort changed, the badge is hidden. Chip × removes only its filter. "Clear all" resets search and filters but keeps the sort. With exactly 1 match, the count reads "1 of 41 brews" and the phone sheet button reads "Show 1 brew".
- **Rules:** B18, B19, B23
- **Screens:** `brews` (filtered, filters-sheet)

### R7 — Sort and ties
**Given** brews A (1 Nov, rating 4, added first), B (1 Nov, rating 4, added second) and C (30 Oct, rating 5): Newest first shows B, A, C; Oldest first shows C, A, B; Highest rated shows C, B, A; Lowest rated shows B, A, C.
- **Rules:** B9, B19

### R8 — Page reset and URL state
**Given** the user is on page 3, **when** search, any filter or sort changes, **then** page 1 loads. **Given** the URL `/journal?q=kenya&roast=LIGHT&minRating=4&sort=HIGHEST&page=2`, **when** the page is reloaded or reached via Back, **then** the toolbar shows those values and page 2 loads. Paging scrolls the grid top (the marker directly below the filter chips) to 16 px below the sticky header: smoothly, or instantly when the browser reports `prefers-reduced-motion: reduce`. › is disabled on the last page.
- **Rules:** B20
- **Screens:** `brews` (default, filtered)

### R9 — Invalid list parameters
**Given** `GET /api/brews?roast=FOO` (or `minRating=7`, `minRating=1`, `sort=X`, `page=0`, `methodId=abc`), **then** the API answers 400 with `errors: [{field: "roast", code: "INVALID"}]` (the field named accordingly) and returns no list. **Given** `/journal?roast=FOO&methodId=9` where method 9 doesn't exist, **when** the page loads, **then** the UI first waits for `GET /api/methods`, showing the loading skeleton, then removes both params from the URL, replacing the current history entry (B29), and loads with All roasts / All methods: the only brews GET has neither param. **Given** `GET /api/brews?methodId=9` for a nonexistent method, **then** the API returns 200 with `items: []` and `matchingCount: 0`.
- **Rules:** B18, B29

### R10 — Page past the last
**Given** 41 brews, **when** `GET /api/brews?page=9` is called, **then** it returns 200 with `items: []`, `page: 9`, `totalPages: 4`, `matchingCount: 41` and `totalCount: 41`, and the UI then loads page 4 and the URL reads `page=4`, replacing the `page=9` history entry (B29).
- **Rules:** B20, B29

### R11 — No results
**Given** the search "panama natural" matches nothing, **then** the count reads "0 of 41 brews" and the panel "No brews match" says "Nothing in your journal matches “panama natural” with these filters. Try a different name or loosen a filter.". "Clear search and filters" resets search and filters.
- **Screens:** `brews` (no-results)

### R12 — Create a brew
**Given** the form opened via "+ Add brew" (desktop), the FAB (phone) or "+ Log your first brew", **then** the title reads "Log a brew", all fields are empty except Date = "1 Nov 2026", and focus is on Brew name. **When** the user enters name "Kenyan Morning", bean "AA Kiambu", origin "Kenya", method Pour Over, roast Light, rating 5, empty notes and clicks "Add to journal", **then** the API returns 201 with `notes: null`. The form closes, the toast "“Kenyan Morning” saved to your journal" shows for 4 s, the card is highlighted, and the list reloads with the current query. The brew is still there after a backend restart.
- **Rules:** B2, B3, B8, B24
- **Screens:** `brew-form` (create, saving), `brews` (saved)

### R13 — Required fields
**Given** an empty create form except the date, **when** the user clicks "Add to journal", **then** nothing is sent, the banner reads "6 fields need your attention" (with exactly 1 invalid field: "1 field needs your attention") with links to each invalid field, focus moves to the banner, and the field errors read "Enter a brew name", "Enter a bean name", "Enter where the beans are from", "Choose a brew method", "Choose a roast level" and "Choose a rating from 1 to 5 beans". A cleared date gives "Choose a date". After the first submit, a touched field re-validates on blur or change. The API rejects a missing or blank field with 400 `{field, code: "REQUIRED"}` (fields `name`, `beanName`, `origin`, `methodId`, `roast`, `rating`, `brewDate`) and saves nothing.
- **Rules:** B2, B3
- **Screens:** `brew-form` (validation-error, one-error)

### R14 — Trimming
**Given** name "  Kenyan Morning ", bean "   " and notes "   ", **when** saved, **then** the bean gets "Enter a bean name" (API: `beanName` REQUIRED). After fixing the bean, the name is stored as "Kenyan Morning" and the notes as null.
- **Rules:** B3

### R15 — Length limits
**Given** a brew name of exactly 100 characters after trimming, **then** it saves. **Given** 101 characters, **then** the field error reads "Brew name can be at most 100 characters" (API 400 `name` TOO_LONG) and nothing is saved. The same applies to bean name ("Bean name can be at most 100 characters", `beanName`), origin ("Origin can be at most 100 characters", `origin`) and notes at 2000/2001 ("Tasting notes can be at most 2000 characters", `notes`). Typing and pasting are never cut off. The notes counter appears at 1801 characters ("1,801 / 2,000") and turns error-coloured at 2001.
- **Rules:** B4
- **Screens:** `brew-form` (field-limits)

### R16 — Duplicate brew name
**Given** an existing brew "Kenyan Morning", **when** the user saves a new or edited brew named "kenyan morning", **then** the API answers 400 `{field: "name", code: "DUPLICATE"}`. The banner reads "Couldn’t save your changes — That brew name is already taken", the name error reads "You already have a brew called “kenyan morning”. Brew names must be unique, ignoring capitals.", the form keeps its values and nothing is saved. Two parallel saves of the same name never both succeed.
- **Rules:** B5
- **Screens:** `brew-form` (duplicate-name)

### R17 — Rating and roast values
**Given** the API receives `rating` 0 or 6, **then** it answers 400 `rating` OUT_OF_RANGE. **Given** `rating` 1 or 5, **then** it accepts. **Given** `roast` "BOLD", **then** it answers 400 `roast` INVALID. In the form, rating is set by the 5 bean radios ("n of 5" / "Not rated") and roast by the Light/Medium/Dark toggle.
- **Rules:** B6, B7

### R18 — Future date
**Given** the server's today is 1 Nov 2026, **when** the API receives `brewDate` "2026-11-03", **then** it answers 400 `brewDate` FUTURE_DATE. With "2026-11-02" it accepts. In the form, days after the browser's today are disabled in the datepicker, and a typed "2 Nov 2026" gives "The date can’t be in the future".
- **Rules:** B8
- **Screens:** `brew-form` (field-limits)

### R19 — Method gone on save
**Given** the selected method was deleted in another tab, **when** the user saves, **then** the API answers 400 `{field: "methodId", code: "METHOD_NOT_FOUND"}`. The method list reloads, the select shows "Choose a method" with the error "This method no longer exists. Choose another one.", and the banner reads "Couldn’t save your brew". The other fields keep their values and nothing is saved.
- **Rules:** B25
- **Screens:** `brew-form` (method-gone)

### R20 — Server error on save
**Given** the save fails with a network error or 5xx, **then** the banner reads "Couldn’t save your brew" / "The Brewlog server didn’t respond. Nothing was lost: your entry is still here, so you can try again.", the fields keep their values, and no toast shows. While a save is in flight, the primary button shows "Saving…" and the fields are disabled.
- **Screens:** `brew-form` (server-error, saving)

### R50 — Clearing save errors
**Given** the save of "kenyan morning" was answered 400 `{field: "name", code: "DUPLICATE"}` (R16), **when** the user types "Kenyan Evening" in Brew name, **then** the name error disappears and the banner "Couldn’t save your changes — That brew name is already taken" stays until the next submit. **Given** the save was answered 400 `{field: "origin", code: "TOO_LONG"}` and the user changes Bean name only, **then** Origin keeps "Origin can be at most 100 characters". **When** they click "Add to journal" again, **then** nothing is sent, the banner reads "1 field needs your attention" with exactly one link "Origin can be at most 100 characters" and focus moves to the banner. With the duplicate name unchanged, the next submit is the same: nothing is sent, and the banner reads "1 field needs your attention" with exactly one link "You already have a brew called “kenyan morning”. Brew names must be unique, ignoring capitals." **Given** the server-error banner (R20), **when** the user changes any field, **then** the banner stays. **When** the next submit finds client errors, **then** the client banner (R13) replaces the old banner. **When** the next submit sends the request, **then** the old banner hides, and the answer shows the new state. The same rules apply in the edit form with "Save changes" and to the method-gone error (R19), which clears when a method is chosen.
- **Rules:** B5, B25, B27
- **Screens:** `brew-form` (duplicate-name, field-limits, method-gone, server-error)

### R51 — One database error per save
**Given** an existing brew "Kenyan Morning" and the method with id 9 deleted, **when** the API receives a brew named "kenyan morning" with `methodId` 9 and otherwise valid values, **then** it answers 400 `{"errors":[{"field":"name","code":"DUPLICATE"}]}` only, and the form shows the duplicate-name state of R16 with the banner "Couldn’t save your changes — That brew name is already taken" and no method error. **Given** the same brew with an origin of 101 characters, **then** it answers 400 `{"errors":[{"field":"origin","code":"TOO_LONG"}]}` only, with no `DUPLICATE` and no `METHOD_NOT_FOUND`. **Given** a valid name and `methodId` 9, **then** it answers 400 `{"errors":[{"field":"methodId","code":"METHOD_NOT_FOUND"}]}` only (R19). Nothing is saved in any of these cases. The same applies to `PATCH /api/brews/{id}`.
- **Rules:** B5, B25, B28
- **Screens:** `brew-form` (duplicate-name, method-gone)

### R21 — Unsaved changes
**Given** the user changed any field, **when** they press Cancel, ×, Esc or the backdrop, **then** the foot asks "Discard changes?" with "Keep editing" (stay) and "Discard" (close, nothing saved), and focus moves to the text "Discard changes?". **Given** the user changed Origin and pressed Esc in it, **when** they click "Keep editing", **then** the prompt hides, the foot shows Cancel and the primary again, and focus is back on Origin; after Cancel, focus is on Cancel; after ×, on ×; after a backdrop click, on Cancel. Without changes the form closes at once.
- **Screens:** `brew-form` (create, edit)

### R22 — Edit a brew
**Given** "Kenyan Morning", **when** the user chooses "Edit brew" (card menu or detail), **then** the form titled "Edit brew" shows all values prefilled, with no "Last edited" text. **When** they change the rating to 4 and click "Save changes", **then** `PATCH /api/brews/{id}` is sent with `{"rating": 4}` only. The response is 200 with the full brew, the toast "“Kenyan Morning” saved to your journal" shows and the card is highlighted.
- **Rules:** B2, B9
- **Screens:** `brew-form` (edit), `brews` (saved)

### R23 — Patch semantics
**Given** a PATCH body `{"notes": null}`, **then** the notes are cleared. **Given** `{}`, **then** nothing changes (200). **Given** `{"name": null}` or `{"name": "  "}`, **then** 400 `name` REQUIRED. The merged brew passes the same validation as a create. **Given** the edit form's notes are emptied, **then** the UI sends `"notes": null`.
- **Rules:** B3

### R52 — Unreadable brew body
Applies to `POST /api/brews` and `PATCH /api/brews/{id}` alike. The body's keys are `name`, `beanName`, `origin`, `methodId`, `roast`, `rating`, `brewDate` and `notes`. Each takes JSON `null` (handled as in R13 and R23) or: `name`, `beanName`, `origin`, `roast`, `notes` and `brewDate` a JSON string; `methodId` a JSON integer that fits a 64-bit long; `rating` a JSON integer that fits a 32-bit int; `brewDate` in the form `yyyy-MM-dd` and a real date. No value is converted to another type (from grilling). **Given** `{"brewDate":"yesterday"}`, `{"brewDate":"2026-02-30"}`, `{"brewDate":""}`, `{"brewDate":[2026,11,5]}`, `{"brewDate":20261105}`, `{"methodId":"abc"}`, `{"methodId":"3"}`, `{"methodId":3.0}`, `{"methodId":true}`, `{"methodId":99999999999999999999}`, `{"rating":"4"}`, `{"rating":""}`, `{"rating":4.0}`, `{"rating":4.5}`, `{"rating":99999999999}`, `{"name":5}`, `{"name":true}`, `{"name":["x"]}` or `{"roast":7}`, **then** the API answers 422 ProblemDetail `{"status":422,"code":"INVALID_BODY","field":"<that key>"}` with no `errors`. **Given** a key that isn't one of the eight, e.g. `{"id":3}` or `{"foo":1}` (also with the value `null`), **then** it answers 422 `{"code":"INVALID_BODY","field":"id"}` (or `"foo"`). Only one is answered: the first bad or unknown key in body order, so `{"foo":1,"rating":"4","name":5}` gives `field` `"foo"`. A `brewDate` string's form and date are checked only once every key is otherwise fine, so `{"brewDate":"yesterday","foo":1}` gives `"foo"` (from grilling). It is answered before any other check: `{"rating":"4","origin":"<101 characters>"}` gives only the 422 for `rating`, no `errors`. **Given** `{"rating":6,"origin":"<101 characters>"}`, **then** this is no body error: the format checks answer 400 with `origin` TOO_LONG and `rating` OUT_OF_RANGE (R17); only the whole numbers 1 to 5 are saved. **Given** a body that isn't a JSON object (`[]`, `"x"`, `5`, `null`), an empty body or malformed JSON, **then** it answers 400 with no `errors` and no `code` (R41). `{"roast":"BOLD"}` stays 400 `roast` INVALID (R17). The same 422 applies to every other JSON body of the API (`POST /api/methods`, `PUT /api/methods/{id}`, `POST /api/methods/{id}/delete`), with `field` the top-level key: `{"name":5}` and `{"name":"V60","foo":1}` give `"name"` and `"foo"`, `{"reassignments":[{"brewId":"1","methodId":2}]}` gives `"reassignments"` (from grilling). In every case nothing is saved or changed. In the UI, a 422 shows the screen's generic server-error banner, like R20.
- **Rules:** B2, B6, B28

### R54 — Body that isn't JSON
**Given** brew id 1 exists, **when** `POST /api/brews` or `PATCH /api/brews/1` is sent with `Content-Type: text/plain` and the body `{"rating":4}`, **then** the API answers 415 ProblemDetail with no `errors` and no `code`, and nothing is saved or changed. The same 415 applies to every other JSON body of the API (`POST /api/methods`, `PUT /api/methods/{id}`, `POST /api/methods/{id}/delete`). A body sent as `application/json` or any `application/*+json` type (e.g. `application/merge-patch+json`) is read as JSON (from grilling).

### R24 — Own name in different capitals
**Given** a brew "kenyan morning", **when** it is saved as "Kenyan Morning", **then** it saves (200). Renaming the method "moka" to "Moka" works the same way.
- **Rules:** B5, B12

### R25 — Edited brew gone
**Given** the brew being edited was deleted in another tab, **when** the user clicks "Save changes", **then** the API answers 404 `BREW_NOT_FOUND`. The banner reads "This brew no longer exists" / "It may have been deleted in another tab. Your changes are still here: save them as a new brew, or close.", the foot shows "Close" and "Save as new brew", and the journal refreshes. "Save as new brew" POSTs all current values with the usual validation; success behaves like R12. "Close" closes without asking.
- **Rules:** B25
- **Screens:** `brew-form` (brew-gone)

### R26 — Brew detail
**Given** a card is clicked, **then** a dialog (bottom sheet on phone) shows the method, the name, "Bean · Origin", Rating ("5 of 5"), Roast, Method, "Brewed on" and the full notes with their line breaks. Empty notes show "No tasting notes yet. Edit this brew to add some.". "Edit brew" opens R22; "Delete" opens R27. ×, Esc or the backdrop closes it and returns focus to the card. **Given** 1440 px, **then** the detail has 48 px padding on every side. **Given** 390 px, **then** the detail sheet has 24 px padding at the left, right and bottom and 8 px at the top, above the 36×4 px sheet handle: the handle's top is 16 px below the sheet's top, and the method row starts 36 px below it.
- **Screens:** `brew-detail` (default, no-notes)

### R27 — Delete a brew
**Given** "Delete brew" in the card menu or "Delete" in the detail, **then** the dialog "Delete this brew?" names the brew ("Pour Over · Light · 28 Oct 2026"), with focus on "Keep brew". **When** the user clicks "Delete brew", **then** `DELETE /api/brews/{id}` returns 204, the dialog closes, the toast "Brew deleted" shows, and the list reloads on the same page. If brew 37 was the only brew on page 4, page 3 loads and the URL's `page=4` history entry is replaced by `page=3` (B29). Before "Delete brew" is clicked, "Keep brew", Esc or the backdrop closes the dialog and changes nothing. While the DELETE is in flight, "Keep brew" is blocked and Esc or a backdrop click leaves the dialog open (R56). Focus then moves as R55 says.
- **Rules:** B16, B20, B26, B29
- **Screens:** `brew-delete` (default, deleting)

### R28 — Brew delete fails or is gone
**Given** the delete fails with a network error or 5xx, **then** the banner reads "Couldn’t delete this brew — The server didn’t respond, so nothing was removed. Try again in a moment." and "Delete brew" retries. **Given** a 404 `BREW_NOT_FOUND`, **then** the dialog closes at once, the toast "This brew no longer exists" shows (no "Brew deleted"), and the list reloads on the same page, or on page 3 if brew 37 was the only brew on page 4. (from grilling)
- **Rules:** B20, B24, B25
- **Screens:** `brew-delete` (error), `brews` (delete-gone)

### R29 — Seeded methods and their order
**Given** a fresh database, **then** `GET /api/methods` returns, in this order, AeroPress, Cold Brew, Espresso, French Press, Moka Pot, Pour Over, Other. Each entry has `predefined` true, `protected` true only for Other, `position` 1–6 in the order Espresso, Pour Over, French Press, AeroPress, Moka Pot, Cold Brew (Other 99), `iconKey` (`espresso`, `pour-over`, `french-press`, `aeropress`, `moka-pot`, `cold-brew`, `cup`) and `brewCount`. With a custom "chemex", the dropdown and filter read AeroPress, chemex, Cold Brew, …, Pour Over, Other. The methods dialog reads Espresso, Pour Over, French Press, AeroPress, Moka Pot, Cold Brew, chemex, Other.
- **Rules:** B10, B21, B22
- **Screens:** `methods` (default), `brew-form` (method-open), `brews` (default)

### R30 — Add a method (dialog)
**Given** the methods dialog, **when** the user adds " Chemex ", **then** `POST /api/methods` returns 201 with name "Chemex", `iconKey` "cup", `predefined` false and `brewCount` 0. The row "Chemex · 0 brews · added by you" has the class `highlight` (`li.m-row.highlight`, terracotta-soft fill) for 1200 ms, then fades back, the toast "“Chemex” added" shows, the input is cleared and refocused, and Chemex appears in the dropdown and filter. Errors (in the slot under the input; nothing saved): empty → "Enter a method name" (API `name` REQUIRED); 51 characters → "Method name can be at most 50 characters" (`name` TOO_LONG; 50 characters is accepted); "pour over" → "“Pour Over” already exists. Method names must be unique." (`name` DUPLICATE); network or 5xx → "Couldn’t save the method. Try again." with the input keeping its value.
- **Rules:** B3, B4, B12, B23, B24
- **Screens:** `methods` (added, duplicate, save-error)

### R31 — Quick-add from the form
**Given** the brew form's method dropdown, **when** the user picks "+ Add new method…", types "Chemex" and clicks "Add", **then** the method is saved (as in R30) and selected for this brew, and the other form values stay. Its errors use the same texts as R30, except that the duplicate reads "“Pour Over” already exists.". "Cancel" returns to the select.
- **Rules:** B12
- **Screens:** `brew-form` (add-method, method-open)

### R32 — Rename a method without brews
**Given** "Chemex" with 0 brews, **when** the user clicks its pencil, types "Chemex Classic" and presses Enter, **then** `PUT /api/methods/{id}` returns 200, the row shows the new name, and the toast "Renamed to “Chemex Classic”" shows. Esc or "Cancel" in the row leaves the name unchanged. Empty, too long and duplicate names show the R30 errors under the row input without sending anything (the API also enforces them).
- **Rules:** B12, B13
- **Screens:** `methods` (renaming, duplicate)

### R33 — Rename a method with brews
**Given** "Pour Over" with 14 brews, **when** the user saves the rename to "Pour Over (V60)", **then** the step view "Rename “Pour Over” to “Pour Over (V60)”?" reads "14 brews use this method and will show the new name:" and lists all 14 (from `GET /api/methods/{id}/brews`, newest first). **When** the user clicks "Rename for all 14 brews", **then** the PUT is sent (showing "Renaming…"), the list returns with the new name, the toast "Renamed to “Pour Over (V60)”" shows, all 14 cards show "Pour Over (V60)", and the icon stays the pour-over icon. "Cancel", back or Esc returns to the row input with "Pour Over (V60)" kept, and nothing changes. With 1 brew the texts read "1 brew uses this method…" and "Rename for 1 brew". A failure shows "Couldn’t save the method — Nothing was changed. Try again.", and the primary button retries.
- **Rules:** B13, B22, B23
- **Screens:** `methods` (rename-confirm, rename-saving, rename-error)

### R34 — Delete a method without brews
**Given** "Kalita Wave" with 0 brews, **when** the user clicks its trash icon, **then** the inline panel reads "Delete “Kalita Wave”? No brews use it. This can’t be undone.". "Delete method" sends `POST /api/methods/{id}/delete` with `{"reassignments": []}`, which returns 200 `{"reassignedBrewCount": 0}`. The row disappears and the toast "“Kalita Wave” deleted" shows. "Keep" closes the panel. A network or 5xx failure shows "Couldn’t delete the method. Try again." in the panel.
- **Rules:** B14
- **Screens:** `methods` (delete-confirm, delete-error)

### R35 — Delete a method with reassignment
**Given** "Moka Pot" with 3 brews, **when** the user clicks its trash icon, **then** the step view "Delete “Moka Pot”?" lists the 3 brews, each set to "Other", with "Move all brews to [Other]" and the summary "3 to Other". **When** they set one brew to AeroPress and click "Delete method", **then** the request body is `{"reassignments": [{brewId, methodId: <Other>}, {brewId, methodId: <Other>}, {brewId, methodId: <AeroPress>}]}` and the response is 200 `{"reassignedBrewCount": 3}`. Moka Pot disappears, the counts update (Other +2, AeroPress +1), the toast reads "“Moka Pot” deleted · 3 brews reassigned" ("1 brew reassigned" for one), and the journal reloads. "Keep method", back or Esc changes nothing. A failure shows "Couldn’t delete the method — Nothing was changed. Try again." with the choices kept. While deleting, the button shows "Deleting…" and the selects are disabled.
- **Rules:** B14, B23, B24
- **Screens:** `methods` (delete-reassign, delete-mixed, deleting, delete-error)

### R36 — Stale delete data
**Given** a delete request for method M where (a) a target method no longer exists, (b) a listed brew no longer exists or no longer uses M, and (c) a brew of M isn't listed, **then** the API answers 200: (a) goes to Other, (b) is ignored, (c) goes to Other, and `reassignedBrewCount` equals the number of brews that used M. **Given** a reassignment that targets M itself, **then** 400 `{field: "reassignments", code: "INVALID"}` and nothing changes.
- **Rules:** B15

### R37 — "Other" is protected
**Given** the methods dialog, **then** "Other" shows a lock and "PROTECTED" instead of rename and delete buttons. **Given** `PUT` or `POST …/delete` on Other's id, **then** the API answers 409 `PROTECTED` and nothing changes.
- **Rules:** B11
- **Screens:** `methods` (default)

### R38 — Method gone in the dialog
**Given** a method deleted in another tab, **when** the user renames it, deletes it or opens its step view (the API answers 404 `METHOD_NOT_FOUND`), **then** any step view or confirm closes, the list reloads without it, the toast "That method no longer exists. The list has been refreshed." shows, and the journal refreshes.
- **Rules:** B25
- **Screens:** `methods` (gone)

### R39 — Methods list fails to load
**Given** `GET /api/methods` fails, **then** the dialog shows "We couldn’t load your methods" / "The Brewlog server didn’t respond. Check that the backend is running, then try again." with "Try again" in place of the add row, list and hint, and "Done" stays. **When** "Try again" is clicked, **then** `GET /api/methods` is sent and, until it answers, "Try again" is busy: `aria-busy="true"`, `aria-disabled="true"`, its own fill and label at opacity 0.75, cursor `progress`, no spinner, and another click sends no second GET; "Done", × and Esc stay enabled and close the dialog. The answer shows the list (default) or the error again. (from grilling)
- **Screens:** `methods` (error, error-retrying)

### R40 — Form open while its method is deleted
**Given** the brew form has "Moka Pot" selected and the user opens "Manage methods…" and deletes Moka Pot, **when** the dialog closes, **then** the form keeps all other values, its method list refreshes and the selection is "Other". "Done", × or Esc closes the dialog, and the journal and form reload method data.
- **Rules:** B14
- **Screens:** `methods` (default), `brew-form` (edit)

### R41 — Not found on the API
**Given** a nonexistent brew id 999, **then** `PATCH /api/brews/999` and `DELETE /api/brews/999` answer 404 `BREW_NOT_FOUND`. **Given** a nonexistent method id 999, **then** `PUT /api/methods/999`, `POST /api/methods/999/delete` and `GET /api/methods/999/brews` answer 404 `METHOD_NOT_FOUND`. A malformed JSON body, or one that isn't a JSON object, answers 400 with no field errors (a wrong-typed value or an unknown key answers 422, R52), and the UI shows the generic server-error banner of the screen.

### R42 — Responsive layouts
**Given** a 390 px viewport, **then** the landing stacks, the journal shows 1 card column, Search plus a "Filters" button (opening the "Filter & sort" sheet with "Show 3 brews"), the FAB "Add brew" and pagination "‹ PAGE 1 OF 4 ›". There, Search is `#q`, visible, with the accessible name "Search brew names", and no `label.field-label[for="q"]` is rendered. The form, detail and methods open as bottom sheets. **Given** 1440 px, **then** the journal shows 3 columns, the toolbar in one row, "+ Add brew" in the header and the form as a 520 px right drawer. At 768–1119 px it shows 2 columns. **Given** 73 brews (7 pages) and a 390 px viewport, **when** the user opens `/journal`, **then** `document.documentElement.scrollWidth` is 390 (no horizontal scroll), the pagination reads ‹ "PAGE 1 OF 7" ›, and tapping the FAB "Add brew" opens the form with its "Add to journal" button.
- **Screens:** `landing` (default), `brews` (default, filters-sheet), `brew-form` (create), `brew-detail` (default), `methods` (default)

### R43 — Many pages
**Given** 240 brews and a 1440 px viewport, **when** the user is on page 10, **then** the count reads "240 brews", the footer reads "Showing 109–120 of 240" and the pagination reads ‹ 1 … 9 10 11 … 20 ›, where "…" is not clickable. For 20 pages, page 1 shows "1 2 … 20", page 4 shows "1 2 3 4 5 … 20" and page 20 shows "1 … 19 20". **Given** exactly 7 pages, **then** all of 1–7 show with no "…". **Given** a 390 px viewport on page 10 of 20, **then** the pagination reads ‹ "PAGE 10 OF 20" ›.
- **Rules:** B20
- **Screens:** `brews` (many-pages)

### R44 — Minimum rating bean picker
**Given** the phone "Filter & sort" sheet with no minimum rating, **then** 1 bean is filled and the legend reads "Any rating". **When** the user taps bean 4, **then** 4 beans are filled, the legend reads "4+ beans" and the query gets `minRating=4`; bean 5 gives "5 beans only" and `minRating=5`. **When** the user then taps bean 1, **then** `minRating` is removed from the query, 1 bean is filled and the legend reads "Any rating". The beans' screen-reader labels read "Any rating", "At least 2 beans", "At least 3 beans", "At least 4 beans" and "At least 5 beans". `minRating=1` is never sent.
- **Rules:** B18
- **Screens:** `brews` (filters-sheet, filters-sheet-any)

### R45 — Keyboard focus ring
**Given** `/` at 1440 px, **when** the user presses Tab until the hero's "Open my journal" has focus, **then** a 2px solid #FAF6EE ring shows around it with a 2px gap; "How it works" gets the same ring with a 3px gap, and the hero's brand link and "Open journal →" get a 2px solid #FAF6EE outline, offset 2px. **When** focus reaches the closing "Open my journal →", **then** its ring is 2px solid #B4532A with a 2px gap. **When** the user clicks "How it works" with the mouse instead, **then** no ring shows.
- **Screens:** `landing` (default)

### R46 — Bean rating keyboard
**Given** the create form with the rating "Not rated", **when** the user moves focus into the rating with Tab or Shift+Tab, **then** focus is on bean 1, the group's only Tab stop, and the rating stays "Not rated". **When** they press ArrowLeft or ArrowDown, **then** it stays "Not rated"; **when** they press ArrowRight or ArrowUp instead, **then** bean 1 is checked and the text reads "1 of 5"; Space on the focused bean 1 does the same. **Given** the rating 4, **then** bean 4 is the only Tab stop; ArrowRight or ArrowUp checks bean 5 ("5 of 5") and ArrowLeft or ArrowDown checks bean 3 ("3 of 5"), and focus moves to the newly checked bean. **Given** the rating 5, ArrowRight and ArrowUp keep 5; **given** 1, ArrowLeft and ArrowDown keep 1. The phone "Filter & sort" min-rating picker uses the same keys: from "Any rating" (bean 1), ArrowRight gives "2+ beans" and `minRating=2`, ArrowLeft keeps "Any rating" with no `minRating`, and at "5 beans only" ArrowRight keeps `minRating=5`.
- **Rules:** B6, B18
- **Screens:** `brew-form` (create), `brews` (filters-sheet, filters-sheet-any)

### R47 — Overlay focus
**Given** the journal at 1440 px, **when** the brew form opens (create or edit), **then** focus is on Brew name; **when** the detail opens from a card, **then** focus is on its × "Close"; **when** "Delete this brew?" opens, **then** focus is on "Keep brew"; **when** the methods dialog opens, **then** focus is on its × "Close". **Given** 390 px, **then** the same holds for the form, detail and methods sheets, and the "Filter & sort" sheet opens with focus on × "Close filters". **When** the brew form closes, **then** focus moves as R53 says; **when** the detail closes, **then** focus returns to the card (R26); **when** "Delete this brew?" closes, **then** focus moves as R55 says.
- **Screens:** `brew-form` (create, edit), `brew-detail` (default), `brew-delete` (default), `methods` (default), `brews` (filters-sheet)

### R53 — Focus after the brew form closes
**Given** "Kenyan Morning" on the journal page and the edit form opened from its card's ⋮ "Actions for Kenyan Morning" → "Edit brew", **when** the form closes without saving (Cancel, ×, Esc, a backdrop click, or "Discard" after "Discard changes?"), **then** focus is on the ⋮ "Actions for Kenyan Morning". **When** "Save changes" succeeds instead, **then** focus moves to the same ⋮ once the list has reloaded. **Given** the edit form was opened from the detail's "Edit brew" (the detail closes first), **then** the same cases focus the card's name link "Kenyan Morning" (the card link of R26). **Given** the card isn't on the page when focus returns (after the save it moved to another page or no longer matches the filters, or the reload failed and "We couldn’t load your brews" shows), **then** focus is on the heading "Your brews", which shows no focus ring. **Given** the brew-gone state (R25), **then** "Close" and a successful "Save as new brew" both focus "Your brews". **Given** the create form opened from "+ Add brew", the FAB or "+ Log your first brew", **when** it closes without saving or "Add to journal" succeeds, **then** focus is on that button, after a save once the list has reloaded; if it is no longer on the page ("+ Log your first brew" once the first brew is saved), focus is on "Your brews". **Given** 390 px, **then** the same holds for the form's bottom sheet. In no case does focus end on `<body>`. (from grilling)
- **Rules:** B25
- **Screens:** `brew-form` (create, edit, brew-gone), `brews` (default, saved, empty, error)

### R55 — Focus after the delete dialog closes
**Given** "Kenyan Morning" on the journal page and "Delete this brew?" opened from its card's ⋮ "Actions for Kenyan Morning" → "Delete brew" or from the detail's "Delete", **when** "Delete brew" answers 204, **then** focus is on the heading "Your brews", which shows no focus ring, once the reloaded list has loaded. **When** it answers 404 instead (R28), **then** the same. **When** the dialog closes without deleting ("Keep brew", Esc or a backdrop click), **then** the list doesn't reload and focus is at once on the ⋮ "Actions for Kenyan Morning" if the dialog was opened from the card menu, or on the card's name link "Kenyan Morning" (the card link of R26) if it was opened from the detail. **Given** a delete failed and R28's banner "Couldn’t delete this brew" shows, **when** the dialog then closes without deleting, **then** focus moves the same way. **Given** 390 px, **then** the same holds. In no case does focus end on `<body>`. (from grilling)
- **Rules:** B16, B25
- **Screens:** `brew-delete` (default, deleting, error), `brews` (default, delete-gone)

### R56 — No closing while a change is in flight
**Given** a change request sent from an overlay is in flight, **then** its close, cancel, keep and back buttons are blocked with R48's blocked look, and Esc and a backdrop click leave the overlay open:
- "Delete this brew?" during "Deleting…": "Keep brew".
- the brew form during "Saving…" or quick-add "Add": × "Close without saving", the drawer "Cancel" and the quick-add box "Cancel"; "Discard changes?" doesn't open.
- the methods dialog during "+ Add", the row "Save" or the inline "Delete method": × "Close", "Done", the row "Cancel" and the inline "Keep".
- its step views during "Renaming…": "Cancel", back "Back to methods" and × "Close"; during "Deleting…": "Keep method", back and ×. Esc in the step view does nothing.

**When** the answer arrives (success or failure), **then** they are enabled again, and the answer is handled as if nothing had been clicked. Buttons behind the overlay are not changed. **Given** only a load is in flight (`GET /api/methods`, the journal list), **then** closing stays possible. Example: with `DELETE /api/brews/37` pending, a click on "Keep brew", Esc and a backdrop click leave "Delete this brew?" open in deleting; after the 204 it closes and "Brew deleted" shows. **Given** 390 px, **then** the same holds for the form and methods sheets. (from grilling)
- **Rules:** B26
- **Screens:** `brew-delete` (deleting), `brew-form` (saving, add-method-saving), `methods` (adding, rename-row-saving, delete-inline-deleting, rename-saving, deleting, error-retrying)

### R48 — Busy and blocked buttons
**Given** a request sent by one of these buttons is in flight, **then** that button is busy: it has `aria-busy="true"` and `aria-disabled="true"`, keeps its own fill and label colour at opacity 0.75 with a progress cursor, and another click on it sends nothing:
- brew form primary ("Add to journal", "Save changes" or "Save as new brew"): spinner + "Saving…"
- "Delete brew" in "Delete this brew?": spinner + "Deleting…"
- "Rename for all 14 brews" in the rename step: spinner + "Renaming…"
- "Delete method" in the delete step: spinner + "Deleting…"
- methods "+ Add", brew form quick-add "Add", the row "Save" of a rename of a method with 0 brews, and the inline "Delete method" of a method with 0 brews: their own label, no spinner.

**And** the other buttons in the same overlay that send or start a change are blocked: `aria-disabled="true"`, `tabindex="-1"`, their own label and colours at opacity 0.75, a default cursor, and they can't be clicked (`pointer-events: none`), like a native disabled button, so a click sends nothing. In the brew form, the primary and quick-add "Add" block each other. In the methods dialog, "+ Add", every pencil ("Rename Espresso", …) and trash ("Delete Espresso", …), the row "Save" and the inline "Delete method" are blocked. The overlay's close, cancel, keep and back buttons are blocked the same way (R56). **When** the response arrives (success or failure), **then** busy and blocked end.

Examples: with "Chemex" in the add input and `POST /api/methods` pending, a second click on "+ Add" sends no second request, and "Rename Espresso" is blocked. **Given** 1440 px and `POST /api/brews` pending, "Saving…" has background rgb(43, 29, 22), text rgb(250, 246, 238), opacity 0.75, cursor `progress` and a 16 × 16 px spinner with its top border in rgb(250, 246, 238). **Given** `DELETE /api/brews/{id}` pending, "Deleting…" has background rgb(163, 48, 42) and the same text, opacity and cursor, and "Keep brew" has opacity 0.75, cursor `default` and `pointer-events` `none`.
- **Rules:** B26
- **Screens:** `brew-form` (saving, add-method-saving), `brew-delete` (deleting), `methods` (rename-saving, deleting, adding, rename-row-saving, delete-inline-deleting)

### R49 — Fields during a request
**Given** a request in flight, **then** the fields it came from are disabled: every brew form field during "Saving…", the delete step's selects during its "Deleting…", the add input ("Add a method, e.g. Chemex") during "+ Add", the row rename input during the row "Save", and "New method name" during quick-add "Add". A disabled text field, date field or select keeps its normal look: text rgb(43, 29, 22), a 1px rgb(220, 210, 195) border and an rgb(255, 253, 248) fill. The date field's calendar toggle keeps its enabled colour at opacity 1. **Given** the add, the row rename or the quick-add fails (for example network or 5xx), **then** its input is enabled again, keeps its value ("Chemex") and has focus. The date picker's ‹ › month arrows are not covered by this: a disabled › (on the current month) keeps Material's disabled grey, on-surface at 38%.
- **Rules:** B26
- **Screens:** `brew-form` (saving, add-method-saving), `methods` (deleting, adding, rename-row-saving)

## Technical design

### Overview
Three deployables in one repo: `backend/` (Spring Boot REST API, Liquibase-managed PostgreSQL schema), `frontend/` (Angular SPA served by nginx, which proxies `/api` to the backend) and `e2e/` (Playwright). `docker-compose.yml` runs db, backend and frontend. The backend owns all rules; the frontend repeats the field validation for instant feedback and maps error codes to the design's messages.

### Repository and tooling
- `backend/`: Gradle wrapper, Kotlin DSL (`settings.gradle.kts`, `build.gradle.kts`), Java toolchain 25 with the foojay resolver plugin, Spring Boot 4.2. Dependencies: web MVC, data JPA, Liquibase, PostgreSQL driver, Testcontainers PostgreSQL, spring-boot-testcontainers. Spotless with palantir-java-format. Lombok through the `io.freefair.lombok` plugin, with `lombok { version = "1.18.48" }` in `build.gradle.kts` (the Spring Boot BOM's version; the plugin adds it to `compileOnly` and `annotationProcessor` of every source set) (from grilling). Plugin versions, pinned exactly: `org.springframework.boot` 4.2.0, `io.spring.dependency-management` 1.1.7, `com.diffplug.spotless` 8.12.0, `io.freefair.lombok` 9.8.3 (in `build.gradle.kts`), `org.gradle.toolchains.foojay-resolver-convention` 1.0.0 (in `settings.gradle.kts`). `build.gradle.kts` also has `tasks.bootJar { archiveFileName = "brewlog.jar" }` and `tasks.jar { enabled = false }`, so the only jar a build writes is `backend/build/libs/brewlog.jar`.
- `backend/` Gradle wrapper: Gradle 9.9.2. `backend/gradle/wrapper/gradle-wrapper.properties` has `distributionUrl=https\://services.gradle.org/distributions/gradle-9.9.2-bin.zip` and `distributionSha256Sum=971fcd7150ca4ba04852c0b2ca0d2d0ab9468e14b03473eab19528809914c76b`; its other lines stay as the wrapper task writes them. There is no `gradle` on PATH, so the wrapper is made with the official distribution: download `https://services.gradle.org/distributions/gradle-9.9.2-bin.zip` to a temp dir outside the repo, check that its SHA-256 equals the published `gradle-9.9.2-bin.zip.sha256` (the value above), unzip it, run its `bin/gradle` (`bin\gradle.bat` in PowerShell) `wrapper --gradle-version 9.9.2 --distribution-type bin --gradle-distribution-sha256-sum 971fcd7150ca4ba04852c0b2ca0d2d0ab9468e14b03473eab19528809914c76b` in `backend/`, then delete the temp dir. Result: `./gradlew --version` prints `Gradle 9.9.2`, and `backend/gradle/wrapper/gradle-wrapper.jar` has the SHA-256 `621008afc4f5d59357fcf06ffa644dd5aade5e091bdc363742710445f73cdaf8` (published `gradle-9.9.2-wrapper.jar.sha256`). `backend/gradlew` is committed executable (`git update-index --chmod=+x backend/gradlew`).
- `backend/.gitattributes`: `/gradlew text eol=lf`, `*.bat text eol=crlf`, `*.jar binary`.
- `.nvmrc` (root): `24`, the single source of the Node.js major for CI.
- `frontend/`: Angular 22 (`npx @angular/cli@22 new`), standalone components, zoneless, SCSS, Vitest. `package.json` `engines.node`: `^24.15.0`. Dependencies: `@angular/material`, `@angular/cdk`, `@angular/material-date-fns-adapter`, `date-fns`, `@ngrx/signals`, angular-eslint, Prettier. Scripts: `start` (with `proxy.conf.json` sending `/api` to `http://localhost:8080`), `test`, `lint`, `format`, `format:check`, `build`, `icons` (`node scripts/build-icons.mjs`, UI implementation → Icon build script). `typescript-eslint` is pinned exactly at `8.74.0`, the version of the `@typescript-eslint/*` packages `angular-eslint` 22.8.0 already uses (8.72.2 pulls a minimatch with advisory GHSA-g3hv-75wg-m249).
- Dependency advisories: `npm audit` reports 0 vulnerabilities in `frontend/` and in `e2e/`, dev dependencies included; CI enforces it with `npm audit --audit-level=moderate` (CI). (from grilling)
- `frontend/` scaffold: every file `ng new` generates stays as generated, except that `frontend/README.md` and `frontend/src/app/app.spec.ts` are deleted and the root `App` (`frontend/src/app/app.ts`, `app.html`) renders only `<router-outlet />`, with no `title`. The router tests live in `frontend/src/app/app.routes.spec.ts`. After scaffolding and these edits, `npm run format` runs once so every file passes `format:check`.
- `frontend/.prettierrc`: the generated file (`printWidth` 100, `singleQuote` true, `*.html` → `angular` parser) plus `"endOfLine": "auto"`. There is no other Prettier config file. `frontend/.prettierignore` holds the single line `src/styles/tokens.css`, so `format` and `format:check` skip that file.
- `e2e/`: own `package.json` with dev dependencies `"@playwright/test": "1.65.1"` (exact) and `"typescript": "~6.0.2"` (the frontend's range), and `engines.node`: `^24.15.0`; `playwright.config.ts` with projects `desktop` (1440×900) and `phone` (390×844), baseURL `http://localhost:8081`, `workers: 1`, no `retries`, `use.trace: 'retain-on-failure'` and `globalSetup: './global-setup.ts'` (Technical design → E2E stability); `e2e/tsconfig.json`, for the editor only (no `typecheck` script, no CI step): `compilerOptions` `"target": "ES2022"`, `"module": "preserve"`, `"moduleResolution": "bundler"`, `"strict": true`, `"noEmit": true`, `"skipLibCheck": true`, and `"include": ["playwright.config.ts", "global-setup.ts", "tests/**/*.ts"]`, nothing else. `skipLibCheck` stays `true`: Playwright's type declarations use Node types (`fs`, `Buffer`) and there is no `@types/node`.
- `.env.example`: add `DB_URL`, `DB_USER`, `DB_PASSWORD`.
- `README.md` (root, new): under the `# Brewlog` title the one intro line "Brewlog is a single-user coffee tasting journal: an Angular 22 frontend and a Spring Boot 4.2 backend on PostgreSQL 17, for local or private deployment.", then the prerequisites below, the run and test commands (`docker compose up -d --build`; `./gradlew spotlessCheck test` in `backend/`; `npm start`, `npm test`, `npm run lint`, `npm run format:check`, `npm run build` in `frontend/`; `npx playwright install chromium` and `E2E_RESET=1 npx playwright test` in `e2e/` against the running compose stack, with the warning that an e2e run deletes every brew of that stack), and a link to `docs/business-rules.md`.

### Prerequisites
- Node.js 24, at least 24.15.0 (Angular CLI 22 refuses older versions), for local frontend and e2e work. CI, the frontend Docker build and e2e use the same major.
- Docker Desktop installed and running: backend tests (Testcontainers), `docker compose` and e2e need its engine.
- JDK 25 doesn't have to be installed: the Gradle toolchain downloads it (foojay).

### Data model
Liquibase: `backend/src/main/resources/db/changelog/db.changelog-master.yaml` includes `001-init.sql` (one changeset, `--changeset brewlog:001-init`) and `002-seed-methods.sql` (one changeset, `--changeset brewlog:002-seed-methods`), both formatted SQL starting with `--liquibase formatted sql`.
- `brew_method`: `id BIGINT GENERATED ALWAYS AS IDENTITY PK`, `name VARCHAR(50) NOT NULL`, `icon_key VARCHAR(20) NOT NULL`, `predefined BOOLEAN NOT NULL`, `is_protected BOOLEAN NOT NULL DEFAULT false`, `position INT NULL`; `UNIQUE INDEX ux_brew_method_name ON (lower(name))`.
- `brew`: `id BIGINT GENERATED ALWAYS AS IDENTITY PK`, `name VARCHAR(100) NOT NULL`, `bean_name VARCHAR(100) NOT NULL`, `origin VARCHAR(100) NOT NULL`, `method_id BIGINT NOT NULL REFERENCES brew_method(id)`, `roast VARCHAR(6) NOT NULL CHECK (roast IN ('LIGHT','MEDIUM','DARK'))`, `rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5)`, `brew_date DATE NOT NULL`, `notes VARCHAR(2000) NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`; `UNIQUE INDEX ux_brew_name ON (lower(name))`, indexes on `method_id` and `(brew_date, created_at)`.
- Seed: Espresso/espresso/1, Pour Over/pour-over/2, French Press/french-press/3, AeroPress/aeropress/4, Moka Pot/moka-pot/5, Cold Brew/cold-brew/6 (all `predefined` true), Other/cup/99 (`predefined` and `is_protected` true).

### API
JSON, base `/api`. Brew JSON: `{id, name, beanName, origin, method: {id, name, iconKey}, roast: "LIGHT"|"MEDIUM"|"DARK", rating, brewDate: "2026-11-01", notes|null}`. Method JSON: `{id, name, iconKey, predefined, protected, position|null, brewCount}`.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/brews?q&methodId&roast&minRating&sort&page` | – | 200 `{items: Brew[], page, totalPages, matchingCount, totalCount}`; 400 INVALID |
| POST | `/api/brews` | `{name, beanName, origin, methodId, roast, rating, brewDate, notes}` | 201 Brew; 400; 422 |
| PATCH | `/api/brews/{id}` | `application/json`, merge-patch subset of the POST body | 200 Brew; 400; 404; 422 |
| DELETE | `/api/brews/{id}` | – | 204; 404 |
| GET | `/api/methods` | – | 200 Method[] (A–Z ignoring case, Other last) |
| POST | `/api/methods` | `{name}` | 201 Method; 400 |
| PUT | `/api/methods/{id}` | `{name}` | 200 Method; 400; 404; 409 |
| GET | `/api/methods/{id}/brews` | – | 200 `[{id, name, beanName, origin, brewDate}]` newest first (B19 Newest order); 404 |
| POST | `/api/methods/{id}/delete` | `{reassignments: [{brewId, methodId}]}` | 200 `{reassignedBrewCount}`; 400; 404; 409 |

List params: `q` (string), `methodId` (long), `roast` (enum), `minRating` (2–5), `sort` (`NEWEST` default, `OLDEST`, `HIGHEST`, `LOWEST`), `page` (≥ 1, default 1); size fixed at 12; `totalCount` counts all brews.
Errors are Spring `ProblemDetail` with extra properties: 400 `errors: [{field, code}]`, codes `REQUIRED`, `TOO_LONG`, `DUPLICATE`, `OUT_OF_RANGE`, `FUTURE_DATE`, `METHOD_NOT_FOUND`, `INVALID`. 404 `code: BREW_NOT_FOUND | METHOD_NOT_FOUND`. 409 `code: PROTECTED`. Malformed JSON gives 400 with no `errors`. Every JSON body (R52): a wrong-typed value or an unknown key gives 422 with `code: INVALID_BODY` and `field: <top-level key>` (only the first in body order, no `errors`); a body that isn't a JSON object gives 400 with no `errors`. A body whose `Content-Type` isn't `application/json` or `application/*+json` gives 415 with no `errors` and no `code` (R54). Brew body types: text fields, `roast` and `brewDate` (`"yyyy-MM-dd"`) JSON string, `methodId` JSON integer (long), `rating` JSON integer (int); `null` allowed everywhere; no value is converted to another type.

### Backend
Package `com.brewlog`, by layer, under `backend/src/main/java/com/brewlog/`:
- `BrewlogApplication`; `config/ClockConfig` (`@Bean Clock clock()` = system default zone, replaced in tests); `config/JacksonConfig` (`@Bean JsonMapperBuilderCustomizer strictStrings()`: `builder.withCoercionConfig(LogicalType.Textual, c -> c.setCoercion(CoercionInputShape.Integer, CoercionAction.Fail).setCoercion(CoercionInputShape.Float, CoercionAction.Fail).setCoercion(CoercionInputShape.Boolean, CoercionAction.Fail))`, so `{"name":5}` isn't read as "5"; `JsonMapperBuilderCustomizer` is `org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer`, the rest `tools.jackson.databind.cfg` / `tools.jackson.databind.type`) (from grilling).
- `entity/`: `Brew`, `BrewMethod` (field `isProtected` → column `is_protected`), `Roast` enum. Both entities use Lombok (from grilling): `@NoArgsConstructor(access = AccessLevel.PROTECTED)` for JPA instead of a hand-written no-arg constructor, and class-level `@Getter` instead of hand-written getters (`getId()`, `getName()` …, `getCreatedAt()`; `isPredefined()`, `isProtected()`). `Brew`: the hand-written `public Brew(String name, String beanName, String origin, BrewMethod method, Roast roast, short rating, LocalDate brewDate, String notes)` and field-level `@Setter` on `name`, `beanName`, `origin`, `method`, `roast`, `rating`, `brewDate`, `notes`, nothing else hand-written. `rating` is a `short` field, so its accessors are `short getRating()` and `setRating(short)`, and callers convert (Entity mapping, `BrewDraft.from`) (from grilling). No setter for `id` or `createdAt` (B9). `BrewMethod`: the hand-written `public BrewMethod(String name, String iconKey, boolean predefined, boolean isProtected, Integer position)` and field-level `@Setter` on `name` only; nothing else on a method ever changes.
- `repository/`: `BrewRepository extends JpaRepository<Brew, Long>, JpaSpecificationExecutor<Brew>` (`existsByNameIgnoreCaseAndIdNot`, `findByMethodId`, `countByMethodId`); `BrewMethodRepository` (`existsByNameIgnoreCaseAndIdNot`, `findByIsProtectedTrue`, `findAllWithBrewCount()` JPQL projection).
- `service/`: `BrewService` (`BrewPage list(BrewQuery)`, `BrewResponse create(BrewRequest request)`, `BrewResponse patch(long id, BrewRequest request)`, `void delete(long id)`); `BrewDraft` (fields as today, a no-arg constructor for an empty draft, `static BrewDraft from(Brew)` (with `d.rating = (int) b.getRating()`), and `void apply(BrewRequest r)`: one `if (r.has("<key>"))` line per key that copies the value from its getter (`r.getName()` …) onto the draft, with `brewDate` parsed by `LocalDate.parse` in a try/catch that throws `InvalidBodyException("brewDate")` on `DateTimeParseException` (Hard logic → apply); no type checks, Jackson does those; `from(BrewRequest)` is removed) (from grilling); `BrewValidator` (`List<FieldErrorDto> validate(BrewDraft, Long selfId)`: normalises (B3), runs the format checks (required fields, B4, B6–B8) and returns all their errors; only when there are none, runs the database checks in order, name DUPLICATE (`brewRepository.existsByNameIgnoreCaseAndIdNot`) then methodId METHOD_NOT_FOUND (`brewMethodRepository.existsById`), and returns only the first that fails (B28, R51)); `BrewSpecifications` (`nameContains`, `methodIs`, `roastIs`, `ratingAtLeast`); `BrewSort` (`Sort toSort(SortKey)`); `BrewMethodService` (`list`, `create`, `rename(long id, String name)`, `brewsOf(long id)`, `DeleteMethodResponse delete(long id, DeleteMethodRequest)`).
- Entity mapping (from grilling): `BrewService.create` and `patch` are `@Transactional` and map the validated `BrewDraft` onto the entity in `BrewService` itself, with the method from `brewMethodRepository.getReferenceById(methodId)` (the transaction lets the response load the method's name and icon key, since open-in-view is off): `create` → `new Brew(…)` with the draft's values, `patch` → the 8 setters with the draft's values, the rating as `draft.rating.shortValue()` in both (from grilling); then `saveAndFlush`. `BrewMethodService.create` → `new BrewMethod(name, "cup", false, false, null)` (B22); `rename` → `setName(name)`; `delete` → `brew.setMethod(target)` for each reassigned brew.
- `controller/`: `BrewController` (`create(@RequestBody BrewRequest request)` on `@PostMapping`, `patch(@PathVariable long id, @RequestBody BrewRequest request)` on `@PatchMapping("/{id}")`, with no `consumes`: Spring answers 415 itself when no converter reads the body's `Content-Type` (R54); Jackson binds the body and rejects a body that isn't an object, a wrong-typed value and an unknown key itself (from grilling)), `BrewMethodController`; `BrewQueryParams` binds and validates the list params (INVALID), with Lombok `@Getter` and `@Setter` on its class and the hand-written `setQ(String)` (it strips and turns blank into null; Lombok skips a method that already exists) (from grilling).
- `dto/`: records `BrewResponse`, `MethodRef`, `BrewPage`, `BrewQuery`, `SortKey`, `MethodRequest`, `MethodResponse` (`@JsonProperty("protected")`), `MethodBrewResponse`, `DeleteMethodRequest`, `Reassignment`, `DeleteMethodResponse`, `FieldErrorDto(String field, ErrorCode code)`. `BrewRequest` (from grilling) is a class, not a record, because a PATCH must tell a missing key from an explicit `null` (R23): private fields `String name`, `String beanName`, `String origin`, `Long methodId`, `String roast`, `Integer rating`, `String brewDate`, `String notes`, and `private final Set<String> present = new HashSet<>()`; per key a hand-written setter (`setName(String)` … `setNotes(String)`) that stores the value and adds the key to `present` (Jackson calls it for an explicit `null` too); Lombok class-level `@Getter` for the getters (`getName()` … `getNotes()`), with `@Getter(AccessLevel.NONE)` on `present` (from grilling); `boolean has(String key)` returns `present.contains(key)`. No other public setters or getters, so `present` is an unknown key like any other.
- `exception/`: `ErrorCode` enum (with `INVALID_BODY`), `ValidationException(List<FieldErrorDto>)`, `NotFoundException(ErrorCode)`, `ProtectedMethodException`, `InvalidBodyException(String field)` (thrown only for `brewDate`); their constructors stay hand-written (they call `super(message)`) and Lombok class-level `@Getter` gives `getErrors()`, `getCode()`, `getField()` (from grilling), `ApiExceptionHandler extends ResponseEntityExceptionHandler` (maps these exceptions, `InvalidBodyException` to 422 `ProblemDetail` with the properties `code` `INVALID_BODY` and `field`; overrides `handleHttpMessageNotReadable(HttpMessageNotReadableException, HttpHeaders, HttpStatusCode, WebRequest)` to answer the same 422 for a Jackson binding error with a key, and Spring's plain 400 otherwise (Hard logic → body errors, from grilling); plus `DataIntegrityViolationException` on `ux_brew_name` / `ux_brew_method_name` to DUPLICATE).
- Lombok (from grilling): main code uses it wherever it replaces a hand-written getter, setter or constructor: the entities, `BrewRequest`, `BrewQueryParams` and the exceptions as above, and `@RequiredArgsConstructor` instead of the hand-written injection constructor on `BrewController`, `BrewMethodController`, `BrewService`, `BrewMethodService` and `BrewValidator`. Methods with logic (the presence setters, `setQ`) and constructors that do more than assign fields stay hand-written. Records stay records. New classes follow the same rule.
- `application.yml`: `spring.datasource.url: ${DB_URL:jdbc:postgresql://localhost:5432/brewlog}`, `username: ${DB_USER:brewlog}`, `password: ${DB_PASSWORD:brewlog}`, `jpa.hibernate.ddl-auto: validate`, `jpa.open-in-view: false`; strict JSON binding (from grilling): `spring.jackson.deserialization.fail-on-unknown-properties: true`, `spring.jackson.deserialization.accept-float-as-int: false`, `spring.jackson.mapper.allow-coercion-of-scalars: false` (no "4" → 4, no `""` → null, no `true` → 1), plus `config/JacksonConfig` for strings.

### Frontend
Under `frontend/src/app/`, by feature:
- `app.routes.ts`: `''` → `LandingPage`, `'journal'` → `JournalPage` loaded lazily (`loadComponent: () => import('./journal/journal-page/journal-page').then((m) => m.JournalPage)`, from grilling), `'**'` → redirect `''`. Nothing outside `journal/` imports `JournalPage` statically except tests, so the journal, the brew form, the dialogs and their Material modules stay out of the initial bundle. `app.config.ts`: router, `provideHttpClient`, `provideDateFnsAdapter` with formats parse/display `d MMM yyyy`, `MAT_DATE_LOCALE` enGB, `MAT_FORM_FIELD_DEFAULT_OPTIONS` (Form fields), an icon registration `provideAppInitializer`.
- `core/`: `models.ts` (`Brew`, `BrewMethod`, `BrewPage`, `BrewQuery`, `Roast`, `SortKey`, `ApiFieldError`); `brew-api.ts` (`BrewApi`: `list(query)`, `create(body)`, `patch(id, changes)`, `delete(id)`); `method-api.ts` (`MethodApi`: `list()`, `create(name)`, `rename(id, name)`, `brewsOf(id)`, `delete(id, reassignments)`); `api-error.ts` (`parseApiError(err): {kind: 'fields'|'notFound'|'protected'|'network', fields, code}`); `error-messages.ts` (field + code → exact message from the requirements); `format.ts` (`formatDate`, `brewCount(n)` → "1 brew"/"n brews", `methodsAz`, `methodsDialogOrder`); `toast.ts` (`Toaster.show(text)`: MatSnackBar, 4000 ms).
- `journal/`: `journal.store.ts` (`JournalStore` signalStore: `query`, `items`, `page`, `totalPages`, `matchingCount`, `totalCount`, `status: 'loading'|'ready'|'error'`, `highlightId`, computed `activeFilterCount` for the phone badge per B18; `rxMethod` load with 250 ms debounce on `q`; syncs `query` with the URL query params `q`, `methodId`, `roast`, `minRating`, `sort`, `page`, as Journal URL sync says); `journal-page`, `journal-toolbar`, `filters-sheet` (MatBottomSheet; its min-rating `bean-rating` input maps bean 1 to `minRating` null), `filter-chips`, `brew-card` (mat-card), `pagination` (custom numbered; `pageItems(page, totalPages): (number | 'gap')[]` in `pagination-items.ts` builds the desktop list per B20), `brew-detail-dialog` (MatDialog / MatBottomSheet), `brew-delete-dialog` (MatDialog).
- `brew-form/`: `brew-form.ts` (reactive form, typed; desktop in a `mat-sidenav` `mode="over" position="end"` inside the journal page, phone in a MatBottomSheet); `brew-validators.ts` (client copies of B3–B8); `method-select` (mat-select with icons + "Add new method…" / "Manage methods…" options); `diff.ts` (`changedFields(original, value)` → the PATCH body, with emptied notes → null). Save errors (R50, B27): a 400 field error is set on its control with `setErrors({ [code]: true })` after `form.enable()`, and every validator run on that control, which happens on any value change, removes it. Submitting doesn't re-run validators, so an unchanged server error still makes the form invalid and is counted in the banner. The banner is a signal set only by `submit()` (the client banner, or null when the request is sent) and by the save's answer. Field changes never update it. Method gone (R19, from grilling): `BrewForm` injects `MethodStore` and, on a 400 `methodId` `METHOD_NOT_FOUND`, calls `this.methodStore.load()` itself; the reloaded list reaches the form through its existing `methods` input. `BrewForm` has no reload input or output. Unsaved changes (R21, from grilling): when the "Discard changes?" prompt opens, `BrewForm` remembers the element focused just before (`document.activeElement`), then focuses the prompt text (`tabindex="-1"`). "Keep editing" hides the prompt and, once the foot has rendered again, focuses: the re-rendered Cancel if the remembered element was Cancel; the remembered element if it is another element still inside the form (×, a field); Cancel if it was outside the form (backdrop click).- `methods/`: `method.store.ts` (`MethodStore`: `methods`, `status`, `load`, `add(name, from: 'add' | 'quick-add')`, `rename(id, name, from: 'row-rename' | 'step-rename')`, `remove(id, reassignments, from: 'inline-delete' | 'step-delete')`, and `pending = signal<MethodPending | null>(null)` with `type MethodPending = 'add' | 'quick-add' | 'row-rename' | 'step-rename' | 'inline-delete' | 'step-delete'`, the button that sent the request in flight. `add`, `rename` and `remove` set it to `from` when their request is sent and back to null when it answers, success or error (`finalize`). It is the one source for every methods request in flight (R48, from grilling)); `methods-dialog` with step components `rename-step` and `delete-step` (MatDialog / MatBottomSheet on phone).
- `shared/`: `bean-rating` (display + ControlValueAccessor input, custom; in input mode it handles the arrow keys itself with `preventDefault`, because native radios wrap at the ends and treat ArrowUp as the previous radio, R46), `method-icon` (mat-icon `svgIcon` from `iconKey`).
- `landing/landing-page`.
- Breakpoints via CDK `BreakpointObserver`: phone < 768 px, tablet 768–1119 px, desktop ≥ 1120 px.

### Overlay focus
- Overlay focus (from grilling): the container owns the focus trap, the initial focus and the focus return of every overlay: `mat-sidenav` `mode="over"` (brew form, desktop), `MatDialog` (detail, delete, methods) and `MatBottomSheet` (form, detail and methods on phone, and "Filter & sort"). No component uses `cdkTrapFocus`. Each overlay component marks exactly one element with `cdkFocusInitial`: the Brew name input (`BrewForm`), × "Close" (`brew-detail-dialog`), "Keep brew" (`brew-delete-dialog`), × "Close" (`methods-dialog`), × "Close filters" (`filters-sheet`). Every container opens with `autoFocus: '[cdkFocusInitial]'` (the sidenav as `autoFocus="[cdkFocusInitial]"`, `MatDialog.open` and `MatBottomSheet.open` in their config) and keeps its default focus return (`restoreFocus` true on dialogs and sheets; the sidenav returns focus to the element focused before it opened), except the brew form, whose focus return `JournalPage` owns (Brew form focus return below), and "Delete this brew?", whose focus return `JournalPage` overrides in every outcome (Brew delete below). Focus moves inside an open overlay stay in the components: R13's banner, the methods step-view titles, R30's refocused input, R21's discard prompt and its "Keep editing" return. R47 is tested at the `JournalPage` integration seam, which opens the real containers; the overlay components' own tests don't check focus.

### Brew form focus return
- Brew form focus return (R53, from grilling): `JournalPage` decides where focus goes when the brew form closes, on desktop and phone, with one path for every close and save.
  - State: `type FocusReturn = { kind: 'create'; opener: HTMLElement } | { kind: 'edit'; brewId: number; via: 'menu' | 'detail' } | { kind: 'delete'; brewId: number; via: 'menu' | 'detail' }` (`delete` is set by `openDelete`, Brew delete below; from grilling); `private focusReturn: FocusReturn | null = null`; `private readonly focusPending = signal(false)`; `private readonly cards = viewChildren(BrewCard)`; `private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading')`.
  - `openCreate(event: Event)`: "+ Add brew", the FAB and "+ Log your first brew" call `openCreate($event)`; it stores `{ kind: 'create', opener: event.currentTarget as HTMLElement }`. `openEdit(brew: Brew, via: 'menu' | 'detail')`: the card's `(edit)` calls `openEdit($event, 'menu')`; the detail's "Edit brew" closes the detail, then calls `openEdit(brew, 'detail')`. Both store their `FocusReturn` before opening the form.
  - `(stale)` (brew-gone, R25): besides `store.reload()`, sets `focusReturn = null`, so "Close" and "Save as new brew" both end on the heading.
  - `onFormClosed()` and `onSaved(brew)` close the form and, once it has closed (`sidenav().close()` resolved; on phone the form sheet's `afterDismissed()`), set `focusPending` to true. The phone form sheet opens with `restoreFocus: false`. `onSaved` calls `store.reload()` before closing, which sets `status` to `'loading'` at once.
  - A constructor `effect`: when `focusPending()` is true and `store.status() !== 'loading'`, set `focusPending` false and run `returnFocus()` in `afterNextRender(..., { injector })`. A close without saving focuses as soon as the form has closed; a save waits for the reloaded list.
  - `returnFocus()`: `create` → `opener.isConnected ? opener.focus() : heading.focus()`; `edit` → the card in `cards()` whose `brew().id === brewId`, then `via === 'menu' ? card.focusMenu() : card.focusName()`, or the heading if there is none; `delete` → its own branch, doing the same as `edit` (R55); `null` → the heading. Then `focusReturn = null`.
  - `BrewCard` (`brew-card.ts`): `focusMenu(): void` focuses the ⋮ "Actions for <name>" button (template ref `#menuButton`, `viewChild.required('menuButton', { read: ElementRef })`); `focusName(): void` focuses the card's name link (R26's card link). Its `edit` output stays `output<Brew>()`.
  - Heading (`journal-page.html`): `<h1 #heading tabindex="-1" class="t-headline-lg">Your brews</h1>`; `journal-page.scss`: `h1[tabindex='-1']:focus-visible { outline: none; }`, so it shows no ring.

### Paging scroll
- Paging scroll (R8, from grilling): `frontend/src/app/journal/journal-page/journal-page.html` gets `<div #gridTop class="grid-top" aria-hidden="true"></div>` directly after `<app-filter-chips>`, inside `@if (!isEmpty())`. It stays rendered while `.brew-grid` swaps between the skeleton and the cards, so it is the scroll target, never the grid itself.
- `journal-page.ts`: `private readonly gridTop = viewChild<ElementRef<HTMLElement>>('gridTop')`. `onPageChange(page: number)` calls `store.setPage(page)`, then `this.gridTop()?.nativeElement.scrollIntoView({ block: 'start', behavior })` with `behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'`.
- `journal-page.scss`: `.grid-top { scroll-margin-top: calc(65px + var(--spacing-md)); }` (81 px: the 64 px sticky `.app-header` + 1 px border + 16 px), and `scroll-margin-top: calc(57px + var(--spacing-md))` (73 px) inside the existing `@media (max-width: 767px)` block.

### Journal URL sync
- Journal URL sync (R8, R9, R10, R27, B29, from grilling): one effect in `JournalPage` writes the URL; the store says whether its last query change replaces the history entry.
- `journal.store.ts`: state `urlReplace: boolean` (initial `false`). The `load` input gets `replaceUrl: boolean`, and its first `tap` patches `{ query, urlReplace: replaceUrl, status: 'loading' }`. `setQuery(query: BrewQuery, opts?: { replaceUrl?: boolean }): void` passes `opts?.replaceUrl ?? false`. `setSearch`, `setSort`, `setFilter`, `clearFilters`, `removeFilter`, `setPage`, `reload` and `reloadAfterDelete` pass `false`. The store's own corrections patch `{ query: <corrected>, urlReplace: true }` together: the R10 last-page branch and the after-delete step back to `page - 1`. New `markLoading(): void` patches `status: 'loading'` only.
- `journal-page.ts`: `private readonly urlReady = signal(false)`; `DestroyRef` injected. `ngOnInit()`: `store.markLoading()` (the skeleton shows instead of the empty-journal panel or an earlier visit's list, since both stores are root-provided), `methodStore.load()`, then `toObservable(this.methodStore.status, { injector })` filtered to `'ready'` or `'error'`, `take(1)`, then subscribes to `route.queryParamMap` with `takeUntilDestroyed(destroyRef)`. Each emission: `queryFromParams(map).query`, then `sanitizeQuery(query, methodStore.methods()).query` only when the status is `'ready'` (on `'error'` the method check is skipped). The first emission always calls `store.setQuery(query, { replaceUrl: true })` (also when it equals the store's leftover query), then `urlReady.set(true)`. Later emissions (Back, Forward, links) call `store.setQuery(query, { replaceUrl: true })` only when `query` differs from `store.query()` in URL form (`queryToParams` of both: same keys, same values). Init never calls `router.navigate` itself: the effect writes the cleaned URL.
- Constructor effect (Hard logic → URL write): returns at once while `urlReady()` is false, so nothing is written before init's first `setQuery`; skips when the URL's params already equal `queryToParams(store.query())` (`sameParams`), so opening a URL, Back and Forward add no navigation; otherwise `router.navigate([], { queryParams, replaceUrl: true })` when `store.urlReplace()` is true and `router.navigate([], { queryParams })` when it is false.
- Results: a user change pushes one entry; R9's `/journal?roast=FOO&methodId=9` sends one brews GET with neither param and replaces the URL with `/journal`; R10's `?page=9` loads page 4 and replaces the entry with `?page=4`; R27's step back replaces `?page=4` with `?page=3`.

### Brew delete
- Brew delete (R27, R28, R55, from grilling): `BrewDeleteDialog` (`journal/brew-delete-dialog/`) has `state = signal<'default' | 'deleting' | 'error'>('default')`; there is no gone state. "Delete brew" sends `BrewApi.delete(id)`: 204 → `close('deleted')`; 404 `BREW_NOT_FOUND` → `close('gone')`; network or 5xx → `error` (banner, "Delete brew" retries). `JournalPage.openDelete(brew: Brew, via: 'menu' | 'detail')`: the card's `(delete)` calls `openDelete($event, 'menu')`; the detail's `'delete'` result calls `openDelete(brew, 'detail')`. Before opening, it stores `focusReturn = { kind: 'delete', brewId: brew.id, via }`. It opens the dialog with `MatDialog.open(BrewDeleteDialog, { data: { brew }, width: '480px', autoFocus: '[cdkFocusInitial]' })`, keeping `restoreFocus` at its default, true (from grilling), and, in `afterClosed()`: `'deleted'` → `Toaster.show('Brew deleted')`; `'gone'` → `Toaster.show('This brew no longer exists')`; both then `store.reloadAfterDelete()` (the same page, or `page - 1` if it now has 0 items and `page > 1`, a store correction that replaces the URL entry, Journal URL sync), set `focusReturn = null` and `focusPending` to true, so the existing focus effect focuses the heading once `status` isn't `'loading'` (R55). `false` or `undefined` (Keep, Esc, backdrop, also after the `error` state) → no reload; only `focusPending` is set to true, keeping the stored `delete` target, so the effect focuses the card's ⋮ or name link at once (R55). In every outcome MatDialog's own focus return to the opener happens first and is overridden.

### Closing blocked during a change
- Closing blocked during a change (R56, B26, from grilling): each overlay's existing in-flight signal drives two things: `disableClose` on its `MatDialogRef` / `MatBottomSheetRef` (Esc and backdrop are then ignored by the container), and an early return in every close handler. No shared service.
  - `BrewDeleteDialog`: `ref = inject(MatDialogRef)`; `ref.disableClose = true` when the DELETE is sent, `false` on any answer. "Keep brew" is `[disabled]="state() === 'deleting'"` with `disabledInteractive` and `[tabIndex]="state() === 'deleting' ? -1 : 0"`, and its handler starts with `if (this.state() === 'deleting') return;`.
  - `BrewForm`: `requestClose()` starts with `if (this.saving() || this.methodStore.pending() === 'quick-add') return;`. Every close of the form goes through it on desktop and phone: ×, "Cancel", the host's `(keydown.escape)`, the sidenav's `(backdropClick)` (the sidenav is `disableClose`), and the phone sheet's Esc and backdrop. × and "Cancel" are blocked buttons under the same condition. `MethodSelect`'s quick-add box "Cancel" is blocked, and its handler returns early, while `pending() === 'quick-add'`.
  - `MethodsDialog` with `rename-step` and `delete-step`: an `effect` sets `ref.disableClose = this.methodStore.pending() !== null`. × "Close", "Done", the row "Cancel", the inline "Keep", the steps' back, "Cancel" and "Keep method" are blocked while `pending()` isn't null, and their handlers, the row input's Esc and the step views' Esc return early then. A load (`MethodStore.status() === 'loading'`) blocks none of them.
  - Methods "Try again" (R39): busy while `methodStore.status() === 'loading'` (`[disabled]`, `disabledInteractive`, `[attr.aria-busy]`, own label, no spinner); its handler starts with `if (this.methodStore.status() === 'loading') return;`.

### Method row highlight
- Method row highlight (R30, from grilling): the id lives in `MethodsDialog` (`methods/methods-dialog/`), not in `MethodStore`: `highlightId = signal<number | null>(null)` and a private `highlightTimer: ReturnType<typeof setTimeout> | undefined`. Only the dialog's add success sets it (with the new method's id); the brew form's quick-add (R31) highlights nothing. `highlight(id)` calls `clearTimeout(highlightTimer)`, sets `highlightId` to `id`, then starts `setTimeout(() => highlightId.set(null), 1200)`, so a second add cancels the earlier timer, as `JournalStore.highlight` does. `DestroyRef.onDestroy` clears the timer when the dialog closes.
- Marker: each list row is the prototype's `li.m-row`; the row whose `method.id === highlightId()` also gets the class `highlight` (`[class.highlight]`).
- Style (`design/prototype/screens/methods.html` line 124; DESIGN.md has no component for it): `.m-row { transition: background-color 600ms ease; }` and `.m-row.highlight { background: var(--color-tertiary-soft); margin: 0 calc(-1 * var(--spacing-md)); padding-left: var(--spacing-md); padding-right: var(--spacing-md); }`, no border. At `max-width: 767px` (bottom sheet) the margin and side padding use `--spacing-lg`, like `.m-row.editing`. The global reduced-motion rule removes the fade.

### UI implementation
- `frontend/src/styles/tokens.css`: an exact, byte-for-byte copy of `design/prototype/tokens.css` (generated by `designmd export`, double-quoted font names kept), never formatted (`frontend/.prettierignore`); `styles/theme.scss`: `mat.theme` (palettes and system colours below, Cormorant Garamond + Inter) plus `mat.*-overrides` (button, icon-button, fab, form-field, select, dialog, bottom-sheet, snack-bar, card, button-toggle, datepicker, menu, sidenav) mapped to tokens.css variables (`var(--color-*)`, `var(--radius-*)`, `var(--text-*)`, …), raw values only where the prototype has them; component SCSS ported from `design/prototype/components.css` and the screen files.
- Palettes and system colours: in `frontend/`, `ng generate @angular/material:theme-color --primary-color=#2B1D16 --tertiary-color=#B4532A --include-high-contrast=false --directory=src/styles/ --is-scss=true --interactive=false` creates `frontend/src/styles/_theme-colors.scss` (`$primary-palette`, `$tertiary-palette`) once; `npm run format` runs right after, and the formatted file is committed (only whitespace changes; `.prettierignore` keeps its single line). `theme.scss` has `@use './theme-colors'` and, inside `html { }`, `mat.theme((color: (primary: theme-colors.$primary-palette, tertiary: theme-colors.$tertiary-palette, theme-type: light), typography: (plain-family: Inter, brand-family: 'Cormorant Garamond'), density: 0))`, then `mat.theme-overrides(...)` with each value a `var()`: `primary` → `--color-primary`; `on-primary`, `on-tertiary`, `on-error`, `inverse-on-surface` → `--color-on-primary`; `secondary` → `--color-secondary`; `tertiary` → `--color-tertiary`; `tertiary-container` → `--color-tertiary-soft`; `on-tertiary-container`, `on-background`, `on-surface` → `--color-on-surface`; `background` → `--color-neutral`; `surface`, `surface-container-lowest`, `surface-container-low`, `surface-container`, `surface-container-high`, `surface-container-highest` → `--color-surface`; `on-surface-variant` → `--color-on-surface-muted`; `outline`, `outline-variant` → `--color-outline`; `error`, `on-error-container` → `--color-error`; `error-container` → `--color-error-soft`; `inverse-surface` → `--color-primary`. Without these overrides the generated palettes would give `--mat-sys-primary` #6D5A51 and `--mat-sys-tertiary` #9E421A (tone 40), not the tokens.
- Buttons are Material (`MatButtonModule`), on `<button>` and `<a routerLink>` alike: button-primary → `matButton="filled"`; button-accent → `matButton="filled" class="btn-accent"`; button-secondary → `matButton="outlined" class="btn-secondary"`; button-ghost → `matButton="text"`; button-danger → `matButton="filled" class="btn-danger"`; the landing's on-scrim button ("How it works") → `matButton="outlined" class="btn-on-scrim"`; icon-button → `matIconButton`; fab → `matFab`. These 4 variant classes are the only prototype button classes in the app (no `btn`, `btn-primary`, `btn-ghost`, `icon-btn`, `fab`). A trailing icon (closing "Open my journal →") is `<mat-icon svgIcon="arrow-right" iconPositionEnd>`.
- Button overrides in `theme.scss`, `html`: `mat.button-overrides` with, for each of `filled-`, `outlined-` and `text-`: `container-shape: var(--radius-sm)`, `container-height: var(--spacing-control-height)`, `label-text-size: var(--text-label-md)`, `label-text-weight: var(--font-weight-label-md)`, `label-text-tracking: normal`; plus `filled-horizontal-padding` and `outlined-horizontal-padding: var(--spacing-lg)`, `text-horizontal-padding: var(--spacing-md)`, `filled-container-color: var(--color-primary)`, `filled-label-text-color: var(--color-on-primary)`, `outlined-outline-color: var(--color-outline)`, `outlined-label-text-color: var(--color-on-surface)`, `text-label-text-color: var(--color-on-surface)`. `mat.icon-button-overrides`: `container-shape: var(--radius-sm)`, `state-layer-size: var(--spacing-control-height)`, `icon-size: 20px`, `icon-color: var(--color-on-surface)`, `state-layer-color: var(--color-on-surface)`. `mat.fab-overrides`: `container-color: var(--color-primary)`, `foreground-color: var(--color-on-primary)`, `state-layer-color: var(--color-on-primary)`, `container-shape: var(--radius-full)`, and `container-elevation-shadow`, `hover-container-elevation-shadow`, `focus-container-elevation-shadow`, `pressed-container-elevation-shadow` all `0 16px 40px -16px color-mix(in srgb, var(--color-primary) 60%, transparent)`; the FAB's position (fixed, right `var(--spacing-md)`, bottom `var(--spacing-lg)`) stays in the SCSS of the component that renders it.
- Variant classes in `theme.scss`: `.btn-accent` → `mat.button-overrides` `filled-container-color: var(--color-tertiary)`, `filled-label-text-color: var(--color-on-primary)`; `.btn-danger` → `filled-container-color: var(--color-error)`, `filled-label-text-color: var(--color-on-primary)`; `.btn-secondary` → plain CSS `background-color: var(--color-surface)` (outline and label from the `html` values); `.btn-on-scrim` → `outlined-label-text-color: var(--color-on-scrim)`, `outlined-outline-color: color-mix(in srgb, var(--color-on-scrim) 55%, transparent)`, `outlined-state-layer-color: var(--color-on-scrim)`.
- Hover and press use Material's state layer and ripple, not the prototype's `:hover` colours. Keyboard focus (`:focus-visible`) shows the state layer plus a focus ring (DESIGN.md → Colors → Focus rings, R45).
- Focus rings (from grilling): at the top level of `theme.scss`, `@include mat.strong-focus-indicators((border-style: solid, border-width: 2px, border-radius: var(--radius-sm), border-color: var(--color-tertiary)));`. Material draws this ring on `:focus-visible` only, on every Material control (buttons, icon buttons, FAB, button toggles, menu items, checkboxes), with a 2px gap outside filled buttons and 3px outside outlined ones; Material's own `.mdc-button { outline: none }` is why the native outline never shows on its buttons. Native elements (links, `bean-rating`) keep `base.scss`'s `:focus-visible { outline: 2px solid var(--color-tertiary); outline-offset: 2px; }`. Hero: `theme.scss` also has `.hero { --mat-focus-indicator-border-color: var(--color-on-scrim); }` (the custom property `mat.strong-focus-indicators` writes on `html`; `mat.strong-focus-indicators-color` accepts only a Sass colour, not a `var()`), and `landing-page.scss` carries the prototype's `.hero :focus-visible { outline-color: var(--color-on-scrim); }` with the rest of the `landing.html` `<style>` block.
- Screen styles on button classes port into the component SCSS with the selectors rewritten to Material's classes: `.btn` → `.mdc-button`, `.btn-ghost` → `.mat-mdc-button`, `.icon-btn` → `.mat-mdc-icon-button`, `.fab` → `.mat-mdc-fab` (e.g. landing `.hero .ctas .mdc-button { flex: 1; }`, `.closing .mdc-button { width: 100%; }`). A property Material sets from a token (height, font size, colour, shape) changes instead through a scoped `mat.button-overrides` / `mat.icon-button-overrides` under that selector in `theme.scss`, e.g. `.chips-row .mat-mdc-button`: `text-container-height: 32px`, `text-label-text-size: var(--text-body-sm)`.
- Busy and blocked buttons (R48, B26; DESIGN.md → Components → Buttons; from grilling): every button that sends a change, and every methods-list pencil and trash, is a Material button with `[disabled]="<busy> || <blocked>"` and `disabledInteractive`. Material then renders `aria-disabled="true"` instead of the native `disabled` attribute and turns the ripple off. The button stays focusable, so focus isn't lost, but click events still arrive. Every handler therefore returns early while a request is in flight: `BrewForm.submit()` with `if (this.saving()) return;`, the brew delete while its DELETE is in flight, and every methods handler with `if (this.methodStore.pending()) return;`. A busy button also has `[attr.aria-busy]="<busy> ? 'true' : null"`. A blocked button also has `[tabIndex]="<blocked> ? -1 : 0"`, as the prototype's `block()` does (`methods.html`). "Saving…", "Renaming…" and both "Deleting…" are `<span class="spinner" aria-hidden="true"></span>` + the label; the other busy buttons keep their label. `showProgress` isn't used (it hides the label).
- Who is busy or blocked:
  - `BrewForm`: the primary is busy while `saving()` and blocked while `methodStore.pending() === 'quick-add'`. `form.disable()` disables the fields while saving.
  - `MethodSelect`: quick-add "Add" (`add('…', 'quick-add')`) is busy while `pending() === 'quick-add'`, and blocked while the control is disabled (`isDisabled()`, i.e. the brew form is saving) or `pending()` holds another value. Its `#new-method` input is disabled while `pending() === 'quick-add'`.
  - `MethodsDialog` with `rename-step` and `delete-step`: a button is busy while `pending()` equals its own value: "+ Add" `'add'`, row "Save" `'row-rename'`, "Rename for all n brews" `'step-rename'`, inline "Delete method" `'inline-delete'`, step "Delete method" `'step-delete'`; the steps' `saving` and `deleting` inputs are `pending() === 'step-rename'` and `pending() === 'step-delete'`. Every pencil and trash is blocked while `pending()` isn't null, and "+ Add", row "Save" and inline "Delete method" are blocked while it holds another value. `#new-m` is disabled while `'add'`, `#rename` while `'row-rename'`, and the delete step's selects while `'step-delete'`.
  - `brew-delete-dialog`: "Delete brew" is busy while its DELETE is in flight (the `deleting` state).
  - The close, cancel, keep and back buttons are blocked while a change is in flight, as Technical design → Closing blocked during a change says (R56); during a load they stay enabled.
  - After a failed `'add'`, `'quick-add'` or `'row-rename'`, the component focuses that input once it is enabled again (R49).
- Busy and blocked look (from grilling; global, so every disabled Material button looks like itself at 75%):
  - `theme.scss`, `html`: `mat.button-overrides` adds `filled-disabled-container-color: var(--color-primary)`, `filled-disabled-label-text-color: var(--color-on-primary)`, `outlined-disabled-outline-color: var(--color-outline)`, `outlined-disabled-label-text-color: var(--color-on-surface)`, `text-disabled-label-text-color: var(--color-on-surface)`. `mat.icon-button-overrides` adds `disabled-icon-color: var(--color-on-surface)`.
  - Variant classes add the same keys in their own colours: `.btn-accent` `filled-disabled-container-color: var(--color-tertiary)`, `filled-disabled-label-text-color: var(--color-on-primary)`; `.btn-danger` `filled-disabled-container-color: var(--color-error)`, `filled-disabled-label-text-color: var(--color-on-primary)`; `.btn-on-scrim` `outlined-disabled-label-text-color: var(--color-on-scrim)`, `outlined-disabled-outline-color: color-mix(in srgb, var(--color-on-scrim) 55%, transparent)`. `.btn-secondary`'s fill is plain CSS and stays.
  - Top level, plain CSS: `.mat-mdc-button-base.mat-mdc-button-disabled { opacity: 0.75; }` and `.mat-mdc-button-base.mat-mdc-button-disabled[aria-busy='true'] { cursor: progress; }`. The second rule needs 3 selectors to beat Material's 2-class `cursor: default` on disabled buttons, which loads after the global stylesheet. Blocked buttons keep that `cursor: default`. A third rule, `.mat-mdc-button-base.mat-mdc-button-disabled:not([aria-busy='true']) { pointer-events: none; }`, makes blocked buttons unclickable like native disabled ones (R48, the prototype's `components.css`); its two classes beat Material's one-class `pointer-events: auto` of `disabledInteractive`. Busy buttons keep `pointer-events: auto`, so the progress cursor shows.
  - Material's own disabled buttons are exceptions. The date field's calendar toggle keeps its normal look (R49): `.mat-datepicker-toggle .mat-mdc-button-disabled { opacity: 1; }` plus a scoped `mat.icon-button-overrides((disabled-icon-color: var(--color-on-surface-muted)))` under `.mat-datepicker-toggle`. The date picker's ‹ › arrows keep Material's disabled grey: `.mat-datepicker-content .mat-mdc-button-disabled { opacity: 1; }` plus a scoped `mat.icon-button-overrides((disabled-icon-color: color-mix(in srgb, var(--color-on-surface) 38%, transparent)))` under `.mat-datepicker-content`.
- Spinner (from grilling): `.spinner` and `@keyframes spin` (`components.css` lines 76–77) go into `frontend/src/styles/base.scss`. `.spinner` also gets `display: inline-block; vertical-align: middle; margin-inline-end: var(--spacing-sm);`, because it sits inside Material's inline `.mdc-button__label`, where an inline span's 16 × 16 px size wouldn't apply. Its colour is `currentColor`, so it's ivory on the primary and danger buttons.
- Shared helpers: `frontend/src/styles/helpers.scss` (new), `@use './styles/helpers'` last in `frontend/src/styles.scss` (after `tokens.css`, `theme`, `base`). It holds the `components.css` helpers once, copied as they are: lines 23–36 (`.serif`, `.t-*`, `.muted`, `h1, h2, h3, h4, p` margin 0, `text-wrap: balance`), lines 39–41 as `.mat-icon.icon`, `.mat-icon.icon-lg`, `.mat-icon.icon-sm`, lines 113–120 (`.swatch`, `.swatch-light`, `.swatch-medium`, `.swatch-dark`, `.roast-tag`, `.rating`, `.rating .mat-icon.bean`, `.rating .mat-icon.bean.off`), lines 80–82 (`.field`, `.field-label`, `.field-label .opt`), lines 96–98 (`.field-help`, `.field-error`, and `.field-error .icon` as `.field-error .mat-icon`), lines 132–134 (`.brand`, `.brand .mat-icon.brand-mark`, `.brand-name`), line 138 (`.container`), and `@media (max-width: 767px) { .container { padding: 0 var(--spacing-page-margin-mobile); } }`. Icon sizes carry the `.mat-icon` prefix because Material's own `.mat-icon` rule (24 px, one class) loads after the global stylesheet and would win a tie.
- Component SCSS holds only the component's own rules: its screen's `<style>` block and its own `components.css` section (e.g. cards, chips, pagination). It never re-declares a `helpers.scss` class. `landing-page.scss` is the `landing.html` `<style>` block (button selectors rewritten as above) plus the sample card's `.brew-card` rules (`components.css` lines 142–147, 150–152, 154, 158–159 and the `.brew-card` rule of its `max-width: 767px` block), about 7.0 kB built.
- Budgets: the `frontend/angular.json` budgets stay as generated (`initial` `maximumWarning` 500kB, `maximumError` 1MB; `anyComponentStyle` `maximumWarning` 4kB, `maximumError` 8kB). `npm run build` must pass. Two warnings are expected: the landing's "exceeded maximum budget. Budget 4.00 kB" and "bundle initial exceeded maximum budget. Budget 500.00 kB" (the initial bundle is about 609 kB with `/journal` lazy, from grilling).
- Fonts: the Google Fonts `<link>` from the prototype in `index.html`.
- Icons: `public/icons.svg`, a `<symbol>` sprite generated from `design/prototype/icons.js` (ids = keys: `logo`, `bean`, `bean-fill`, the method keys, `cup`, `search`, …), registered with `MatIconRegistry.addSvgIconSet`. Tests read the sprite as text with `import sprite from '../../../public/icons.svg' with { loader: 'text' };` (Angular CLI's esbuild text loader; `ng test` bundles with esbuild, not Vite, so `?raw` doesn't work), typed by `frontend/src/svg.d.ts`: `declare module '*.svg' { const content: string; export default content; }`. No `angular.json` change, no new dependency.
- Icon build script (from grilling): `frontend/scripts/build-icons.mjs` reads `design/prototype/icons.js` as data and never evaluates it (no `eval`, `new Function` or `import` of it), with no new dependency:
  1. Take the lines between the line containing `var symbols = {` and the next line that is only `};`.
  2. Skip blank lines and lines starting with `//` (after leading spaces).
  3. Every other line must match `^\s*(?:'([a-z0-9-]+)'|([a-z0-9-]+)):\s*'([^'\\]*)',?\s*$` (key, value); otherwise throw `icons.js line <n>: not a symbol entry`.
  4. Each value must consist only of self-closing tags `<path|circle|ellipse|rect attr="…" />`, whose attributes are among `d`, `cx`, `cy`, `r`, `rx`, `ry`, `x`, `y`, `width`, `height`, `transform`, `style`, whose values contain none of `<`, `>`, `"`, `&`, and whose `style` is exactly `fill:currentColor` or `stroke:var(--color-surface)`; otherwise throw `icon <key>: <tag|attribute|style> <value> not allowed`.
  5. Write `public/icons.svg` as before: `<svg xmlns="http://www.w3.org/2000/svg"><defs>` + per key `<symbol id="<key>" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">…</symbol>` + `</defs></svg>` and a final newline.
  `frontend/src/app/core/icons-sprite.spec.ts` also guards the committed sprite: parsed with `DOMParser`, every element is `svg`, `defs`, `symbol`, `path`, `circle`, `ellipse` or `rect`, and every attribute is one of the step 4 list, `xmlns` on `svg`, or `id`, `viewBox`, `fill`, `stroke`, `stroke-width`, `stroke-linecap`, `stroke-linejoin` on `symbol`.
- Landing photos: `design/prototype/assets/*.jpg` copied to `frontend/public/images/`.
- Brew detail phone padding (R26, from grilling): the prototype (`design/prototype/screens/brew-detail.html` lines 29–33, 47) is the source. Below 768 px the `BrewDetailDialog` `:host` has `padding: var(--spacing-sm) var(--spacing-lg) var(--spacing-lg)`, and a handle row (`<div class="handle-host"><span class="sheet-handle" aria-hidden="true"></span></div>`, hidden at 768 px and up) sits above the kicker with `margin-bottom: var(--spacing-md)`. The handle's own `margin: var(--spacing-sm) auto 0` comes from `components.css` line 206. The handle and the 8 px top come with the phone bottom sheet. Until then, the phone detail is a dialog without a handle, with 24 px (`var(--spacing-lg)`) padding on all four sides, and only its left, right and bottom padding are asserted.
- Material mapping: buttons → `matButton` / `matIconButton` / `matFab` (above); text inputs and textareas → `matInput`, all in an outlined `mat-form-field` (Technical design → Form fields); selects → mat-select; roast → mat-button-toggle-group; card ⋮ → mat-menu; toast → MatSnackBar; dialogs → MatDialog; phone sheets → MatBottomSheet; date → mat-datepicker with `[max]` = today.

### Form fields
Every text input, textarea, date input and `mat-select` in the app is DESIGN.md `input-field`: the brew form, the method select's "+ Add new method…" box, the methods dialog's add and rename inputs and delete-step selects, the journal toolbar's search and selects, and the "Filter & sort" sheet. Each is built as an outlined `mat-form-field` with its label outside it (from grilling):
- `app.config.ts` provides `MAT_FORM_FIELD_DEFAULT_OPTIONS` with `{ appearance: 'outline', subscriptSizing: 'dynamic', hideRequiredMarker: true }`. No template uses `<mat-label>`, so no field has a floating label or a "*". The brew form says "Everything is required except tasting notes." instead.
- Markup follows the prototype's field markup: the `.field` wrapper (with its `data-field`, where the prototype has one), the label above, then the `mat-form-field`. Inputs, textareas and the date input get `<label class="field-label" for="<id>">` and `matInput` with that `id`. A `mat-select` gets `<span class="field-label" id="<id>-label">` and `aria-labelledby="<id>-label"`, because a `<label for>` can't name it. The brew method keeps the prototype's `method-label`. Ids, label texts, visually hidden labels (`sr-only`, `aria-label`) and placeholders are the prototype's: brew form `name`, `bean`, `origin`, `method-btn`, `date`, `notes`, quick-add `new-method`; toolbar `q`, `f-method`, `f-roast`, `f-min`, `f-sort`; sheet `s-method`, `s-sort`; methods dialog `new-m`, `rename`, `dl-all`. The per-brew delete-step selects keep the aria-label "Move “<brew>” to".
- The journal has one search id, `q`, at every width. The phone search (below 768 px) is the same `matInput` with `id="q"`, without the visible "Search" `<label class="field-label" for="q">` of the desktop toolbar, and named by `aria-label="Search brew names"`. The prototype's phone id `q-m` isn't used.
- Labels are `.field-label` (label-md, on-surface). Tasting notes' "Optional" is `<span class="opt">` at the right of the label row. In the journal toolbar, labels are uppercase `label-caps` muted, as in `brews.html`'s `.toolbar .field-label` rule (line 17), ported into `journal-toolbar.scss`. Radio groups (Roast level and Rating in the brew form; Roast and Minimum rating in the sheet) aren't form fields. They are `<fieldset class="field">` with `<legend class="field-label">` (`brew-form.html` lines 173–190), and their error is `<p class="field-error">` under the group.
- Help text is `<mat-hint class="field-help">` inside the `mat-form-field`. Material hides the hint while an error shows, as the design's states do. The quick-add box keeps the prototype's `<p class="field-help">` beside its ghost "Cancel".
- An error is `<mat-error class="field-error">` with `<mat-icon svgIcon="alert" aria-hidden="true">` before the message, one message at a time. Material links the hint and the error to the control with `aria-describedby`. The hint and the error sit `var(--spacing-xs)` below the box, flush with its left edge, and an empty subscript takes no space.
- Error state: the red outline, the error-soft fill and the `mat-error` appear together. An `ErrorStateMatcher` provided by the owning component drives them, returning true exactly when the component shows a message for that field. Brew form: after the first submit, for an invalid control that is touched or dirty; server field errors are set on the control with `setErrors`. Methods add and rename inputs and the quick-add input: while their message is set.
- Icons: a `mat-select` hides Material's arrow and shows `<mat-icon matIconSuffix svgIcon="chevron-down" class="icon-sm" aria-hidden="true">`; a click anywhere in the field opens the select. Search has `<mat-icon matIconPrefix svgIcon="search" aria-hidden="true">`. Date has `<mat-datepicker-toggle matIconSuffix>` with the `calendar` icon. Textareas keep `min-height: 120px` and `resize: vertical` in their component SCSS (as `.textarea`).
- `theme.scss`, in `html`, `mat.form-field-overrides`:
  - colours: `outlined-outline-color: var(--color-outline)`, `outlined-hover-outline-color: var(--color-outline-strong)`, `outlined-focus-outline-color: var(--color-tertiary)`; `outlined-error-outline-color`, `outlined-error-hover-outline-color` and `outlined-error-focus-outline-color`: `var(--color-error)`; `outlined-input-text-color: var(--color-on-surface)`, `outlined-input-text-placeholder-color: var(--color-on-surface-muted)`, `error-text-color: var(--color-error)`
  - shape and size: `outlined-outline-width: 1px`, `outlined-focus-outline-width: 1px`, `outlined-container-shape: var(--radius-sm)`, `container-height: var(--spacing-control-height)`, `container-vertical-padding: 10px`
  - text: `container-text-size: var(--text-body-md)`, `subscript-text-size: var(--text-body-sm)`
  - disabled, so a disabled field keeps its normal look (R49, from grilling): `outlined-disabled-input-text-color: var(--color-on-surface)`, `outlined-disabled-outline-color: var(--color-outline)`, `disabled-input-text-placeholder-color: var(--color-on-surface-muted)`, `disabled-leading-icon-color: var(--color-on-surface-muted)`, `disabled-trailing-icon-color: var(--color-on-surface-muted)`
- `theme.scss`, in `html`, `mat.select-overrides`: `disabled-trigger-text-color: var(--color-on-surface)` (R49), so a disabled select's value keeps its normal colour. The surface fill stays from the plain CSS below. The roast toggle and the bean rating aren't form fields, and this doesn't change how they look when disabled.
- `theme.scss`, top level, plain CSS where no Material token exists:
  - `.mat-mdc-form-field .mat-mdc-text-field-wrapper`: `background-color: var(--color-surface)`, `border-radius: var(--radius-sm)`, `padding: 0 14px`, `transition: box-shadow 160ms ease`
  - `.mat-mdc-form-field.mat-focused .mat-mdc-text-field-wrapper`: `box-shadow: 0 0 0 3px var(--color-tertiary-soft)`
  - `.mat-mdc-form-field.mat-form-field-invalid .mat-mdc-text-field-wrapper`: `background-color: var(--color-error-soft)`
  - `.mat-mdc-form-field-hint-wrapper, .mat-mdc-form-field-error-wrapper`: `padding: 0`
  - `.mat-mdc-select-arrow-wrapper`: `display: none`
- Hairlines: the brew form's head (hairline below) and foot (hairline above) use `1px solid var(--color-outline)`, as `components.css` `.drawer-head` and `.drawer-foot` (lines 198, 200). tokens.css has no `--color-outline-variant` or `--color-on-surface-variant`, so those names draw nothing.
- Tests: there is no floating label, so tests find a control by its id: `MatInputHarness.with({ selector: '#name' })`, `MatSelectHarness.with({ selector: '#f-sort' })`, `MatDatepickerInputHarness.with({ selector: '#date' })`. They find a field's hint and error with `MatFormFieldHarness.with({ ancestor: … })` on the prototype's wrapper, e.g. `[data-field="name"]`.

### Deployment
- `docker-compose.yml` (root): `db` (postgres:17, db/user/password `brewlog`, port `127.0.0.1:5432:5432` (host loopback only, so the LAN can't reach Postgres with its known password while a backend run outside Compose still finds it on `localhost:5432`; from grilling), named volume `brewlog-data` mounted at `/var/lib/postgresql/data` (postgres:17's `PGDATA`) and declared under the top-level `volumes:`, healthcheck), `backend` (build `./backend`, `DB_URL=jdbc:postgresql://db:5432/brewlog`, depends on a healthy db), `frontend` (build `./frontend`, port `8081:80`, healthcheck `["CMD-SHELL", "wget -q -O /dev/null http://127.0.0.1/api/methods"]` with interval `5s`, timeout `5s`, retries `10`, so `docker compose up --wait` returns only once nginx and the backend answer 200; the URL uses `127.0.0.1`, not `localhost`, because `localhost` resolves to `::1` in `nginx:1.29-alpine` while `frontend/nginx.conf` listens on IPv4 only (`listen 80;`, unchanged) (from grilling); busybox `wget` is in `nginx:1.29-alpine`, while `eclipse-temurin:25-jre` has neither curl nor wget) (from grilling).
- `backend/Dockerfile`: build stage `FROM gradle:9.9.2-jdk25 AS build` (its Gradle version always equals the wrapper's), `WORKDIR /workspace`, `COPY settings.gradle.kts build.gradle.kts ./`, `COPY src ./src` (no wrapper files), `RUN gradle bootJar --no-daemon` → `FROM eclipse-temurin:25-jre`, `COPY --from=build /workspace/build/libs/brewlog.jar /app/app.jar` (the exact file, no wildcard), port 8080.
- `frontend/Dockerfile`: `node:24` build → `nginx:1.29-alpine` with `frontend/nginx.conf` (`try_files $uri /index.html`; `location /api/ { proxy_pass http://backend:8080; }`).

### CI
Each of the three app workflows has top-level `permissions:` `contents: read`, and every step has a `name:`, listed below as "name" (command). (from grilling)
- `.github/workflows/backend.yml`: on `pull_request` with paths `backend/**` and `.github/workflows/backend.yml`; steps "Check out code" (`actions/checkout@v4`), "Setup Java JDK" (`actions/setup-java@v4`, Temurin 25), "Check formatting" (`./gradlew spotlessCheck`), "Run tests" (`./gradlew test`), the last two in `backend/`.
- `.github/workflows/frontend.yml`: on `pull_request` with paths `frontend/**` and `.github/workflows/frontend.yml`; steps "Check out code" (`actions/checkout@v4`), "Setup Node.js" (`actions/setup-node@v4` with `node-version-file: .nvmrc`), "Install dependencies" (`npm ci`), "Audit dependencies" (`npm audit --audit-level=moderate`), "Lint" (`npm run lint`), "Check formatting" (`npm run format:check`), "Run tests" (`npm test`), "Build" (`npm run build`), the npm steps in `frontend/`.
- `.github/workflows/e2e.yml`: on `pull_request` with paths `backend/**`, `.github/workflows/backend.yml`, `frontend/**`, `.github/workflows/frontend.yml`, `e2e/**`, `docker-compose.yml` and `.github/workflows/e2e.yml`, so it runs whenever backend or frontend CI runs and whenever its own files change (from grilling); steps "Check out code" (`actions/checkout@v4`), "Reset the stack" (`docker compose down -v`), "Start the stack" (`docker compose up -d --build --wait`), "Setup Node.js" (`actions/setup-node@v4` with `node-version-file: .nvmrc`), "Install dependencies" (`npm ci`), "Audit dependencies" (`npm audit --audit-level=moderate`), "Install Playwright browser" (`npx playwright install --with-deps chromium`), "Run e2e tests" (`npx playwright test`, with `env:` `E2E_RESET: '1'`), "Upload test traces" (`actions/upload-artifact@v4` with `if: failure()` and `path: e2e/test-results/`, so a CI failure keeps its traces; from grilling), the npm and npx steps in `e2e/`.

### E2E stability
- The e2e suite is deterministic: `e2e/playwright.config.ts` sets no `retries` (0), so a flaky test is diagnosed and fixed, never retried. `use.trace: 'retain-on-failure'` keeps a trace of every failed test in `e2e/test-results/`, and CI uploads it (CI). (from grilling)
- Diagnosing an intermittent e2e failure: with the compose stack up, run the full `npx playwright test` (both projects, trace on, `E2E_RESET=1`) 5 times. The report names the failing tests, the runs they failed in and, from each trace, the step that failed and what the page held at that moment (focused element, pending or failed requests). After 5 runs without the failure it reports "not reproduced". A reported cause is then specified and fixed. (from grilling)
- Journal focus: "returns keyboard focus to the card's Actions button after Esc and after Close without saving" (`e2e/tests/journal.spec.ts`, `desktop` and `phone`) sometimes fails in a full run, right after the edit form opens from the card's ⋮ menu by keyboard: Brew name (`input#name`, with `cdkfocusinitial`) has no focus. It passes alone. It gets one diagnosis, done after the phone "Filter & sort" sheet is built. A full run whose only failure is this test still counts as passed when the test passes alone (`npx playwright test tests/journal.spec.ts --project=phone -g "returns keyboard focus"`). If the diagnosis reports "not reproduced", it stays under Risks and nothing else changes. (from grilling)
- Phone timeouts in long-lived stacks: the phone timeouts first seen after "logs a brew from the journal and keeps it after a backend restart" (`e2e/tests/brew-form.spec.ts`) have nothing to do with the restart, whose test stays as it is. At 390 px the numbered pagination (`frontend/src/app/journal/pagination/`, a 40 px button per page plus ‹ and ›, 4 px gaps) is wider than the 358 px content area from 7 pages on (73 brews): 7 pages take 392 px, 11 pages 568 px. With `isMobile`, Chromium widens the layout viewport to fit, so the fixed FAB "Add brew" sits under the cards and the list footer, and every FAB click times out at 30 s. A full run adds about 37 brews and nothing removed them, so runs on the same stack crossed 7 pages. The app fix is R42's phone pagination ‹ "PAGE n OF m" › (story "Use Brewlog on a phone"), with its check in `e2e/tests/responsive.spec.ts` (below); until it is built, a phone journal with 73 or more brews overflows (Risks). (from grilling)
- Every run starts without brews: `e2e/global-setup.ts` (new, `globalSetup` in `e2e/playwright.config.ts`) exports a default async function. Unless `process.env.E2E_RESET === '1'`, it throws `Error("Set E2E_RESET=1 to let the e2e run delete every brew on http://localhost:8081")` before any request. Otherwise it opens `request.newContext({ baseURL: 'http://localhost:8081', timeout: 10000 })`, so each cleanup request waits at most 10 s for an answer (from grilling), and repeats: GET `/api/brews?page=1` (expects 200); if `totalCount` is 0 it stops; else it sends DELETE `/api/brews/{id}` for each item (expects 204). Any other status throws `Error("e2e cleanup failed: <METHOD> <path> answered <status>")` (for example `e2e cleanup failed: DELETE /api/brews/7 answered 404`) and the run stops. A request that gets no answer at all (the `api.get` or `api.delete` call itself throws, e.g. Playwright's `TimeoutError` after 10 s or `connect ECONNREFUSED`) throws `Error("e2e cleanup failed: <METHOD> <path> got no answer: <the caught error's message>")` (for example `e2e cleanup failed: GET /api/brews?page=1 got no answer: apiRequestContext.get: Timeout 10000ms exceeded. …`) and the run stops (from grilling). With the backend container stopped, the GET is answered 502 by nginx or gets no answer, so either text can appear. Methods are left as they are. CI sets `E2E_RESET` (CI). (from grilling)
- Start-up: `docker compose up -d --build --wait` returns only once the `frontend` healthcheck passes (Deployment), so the first tests no longer meet "We couldn't load your brews" while the backend starts. (from grilling)
- R42 overflow check: `e2e/tests/responsive.spec.ts` (new), describe "journal pagination on phone", test "keeps a 7-page journal inside the phone screen and opens the form from the FAB", skipped on `desktop` with `test.skip(testInfo.project.name !== "phone")` as in `journal.spec.ts`. It reads `totalCount` from GET `/api/brews`, creates `73 − totalCount` brews (none if 0 or less) with `page.request.post("/api/brews", { data })` (name `uniqueName("Page fill")`, beanName "AA Kiambu", origin "Kenya", the "Pour Over" id from GET `/api/methods`, roast "LIGHT", rating 4, brewDate today in the runner's local time as `yyyy-MM-dd`, notes `null`, each expecting 201), opens `/journal` and checks R42's 7-page case: `document.documentElement.scrollWidth` is 390, the pagination reads "PAGE 1 OF 7", and a click on `button.mat-mdc-fab[aria-label="Add brew"]` shows the button "Add to journal" in `mat-sidenav`. Then it deletes the brews it created (DELETE `/api/brews/{id}`, each expecting 204), also when a check failed (`try`/`finally`). It ships with R42's phone pagination; before that it fails. (from grilling)

### Seams and tests
| Seam | Covers | Setup | Mocked |
|---|---|---|---|
| Backend unit: `BrewValidator`, `BrewDraft.apply`, `BrewService`, `BrewMethodService`, `BrewSort`, `ApiExceptionHandler` | R13–R18, R23, R24, R36, R51, R52 (`apply`: a missing key keeps the draft's value, an explicit `null` clears it, a value sets it, an invalid `brewDate` string throws `InvalidBodyException("brewDate")`; handler: a binding error with a path answers 422 with its first key, an `InputCoercionException` 422 with the parser's current key, anything else plain 400), B19 | JUnit 5, fixed `Clock` (2026-11-01); `BrewValidatorTest` and `BrewDraftTest` build a `BrewRequest` with its setters and apply it to a `new BrewDraft()` (from grilling) | repositories (Mockito) |
| Backend integration: HTTP API via MockMvc | R2, R5–R10, R12–R19, R22–R25, R27–R30, R32–R38, R41, R52 (POST and PATCH each; the type, unknown-key and order cases are tested only here, since they come from the Jackson config), R54 (POST and PATCH with `text/plain`; PATCH with `application/merge-patch+json` and `{"rating":4}` answers 200) | `@SpringBootTest` + Testcontainers postgres:17 + Liquibase, fixed `Clock`; `IntegrationTest.resetDatabase()` (`@BeforeEach`) runs `classpath:reset.sql` (only `TRUNCATE brew, brew_method RESTART IDENTITY CASCADE;`), then `classpath:db/changelog/002-seed-methods.sql` (its Liquibase lines are SQL comments), so the seed has one source and Espresso is id 1 … Other id 7 in every test (from grilling) | nothing |
| Frontend unit: `BrewApi`, `MethodApi`, `parseApiError`, `error-messages`, `format`, `diff`, `brew-validators`, stores | R5–R10, R13–R23, R29–R39, R48 (`MethodStore.pending` is `from` while a request is pending and null after success or error) | Vitest + TestBed, `HttpTestingController` | HTTP; stores get fake APIs |
| Frontend unit: generated sprite `frontend/public/icons.svg` (a `<symbol id>` per icon key; only the whitelisted elements and attributes of UI implementation → Icon build script) | B22, R29 | Vitest, `frontend/src/app/core/icons-sprite.spec.ts`, sprite imported as text (UI implementation) | nothing |
| Frontend unit: components (card, pagination, bean-rating, toolbar, chips, dialogs, method steps) and `pageItems` | R2–R4, R6, R11, R13, R43, R44, R46, R21, R26–R28, R33–R35, R37, R39, R48 | TestBed + Material harnesses | stores faked |
| Frontend integration: `JournalPage`, `BrewForm`, `MethodsDialog` with real stores | R2, R6, R8, R9 and R10 and R27's step back (URL writes: a `vi.spyOn(Router, 'navigate')` spy sees `replaceUrl: true` only for corrections and URL-driven loads, B29; no brews GET before `GET /api/methods` answers), R12, R16, R19, R25, R35, R50, R40, R47, R53 and R55 (via `JournalPage`, `document.activeElement`), R56 (while each change is pending: the close, cancel, keep and back buttons' `aria-disabled` and `tabindex`, and Esc and a backdrop click leave the overlay open; after the answer they close it), R48 and R49 for every button that sends a change: while its request is pending, check its `aria-busy`, `aria-disabled` and label, the blocked buttons' `aria-disabled` and `tabindex`, and the disabled inputs; a second click sends no second request (`HttpTestingController.expectOne`); after a failure the input is enabled and focused; R30's row highlight (`MethodsDialog`, `vi.useFakeTimers()`: `li.m-row.highlight` on the new row only, gone after 1200 ms, a second add within 1200 ms keeps its own full 1200 ms) | TestBed, real stores and APIs, harnesses | HTTP (`HttpTestingController`) |
| E2E (Playwright, `desktop` + `phone`) | (1) R1, R45; (2) R12, R16; (3) R5–R8, R22, R27; (4) R30, R33, R35; (5) R48: the look of "Saving…" in the brew form and "Deleting…" in "Delete this brew?" (computed background, colour, opacity, cursor, the spinner's box and border colour), and the blocked "Keep brew" (opacity, cursor, `pointer-events`); (6) R42's 7-page phone case (`phone` only, `e2e/tests/responsive.spec.ts`) | compose stack, real browser; `e2e/global-setup.ts` deletes every brew before the run (`E2E_RESET=1`); (6) tops the journal up to 73 brews through the API and deletes them after (E2E stability); for (5), `page.route` holds `POST /api/brews` and `DELETE /api/brews/{id}` for 2.5 s, then `route.continue()` (from grilling) | nothing (the held requests reach the real backend) |

### Conventions
There is no application code yet. Copy markup, spacing and states from `design/prototype/screens/*.html` and styles from `design/prototype/components.css`, except buttons, which follow Technical design → UI implementation instead of the prototype's `.btn` markup and styles, form fields, which follow Technical design → Form fields instead of the prototype's `.input`, `.select`, `.textarea` and `.input-icon` styles, and the shared helpers, which come from `frontend/src/styles/helpers.scss` (UI implementation → Shared helpers). Every message text comes from these requirements or `design/screens/*.md`, never invented.

### Hard logic
```text
create(request):                         // request = BrewRequest, bound by Jackson with the strict config
  draft = new BrewDraft(); draft.apply(request)         // throws InvalidBodyException("brewDate") → 422
  errors = validator.validate(draft, selfId=null); if any → 400; else new Brew(…), saveAndFlush

draft.apply(r):                          // r.has(key): the key was in the body, also with null
  if (r.has("name")) name = r.getName(); // same line for beanName, origin, methodId, roast, rating, notes
  if (r.has("brewDate")) brewDate = r.getBrewDate() == null ? null : parseDate(r.getBrewDate());
parseDate(s): try { return LocalDate.parse(s); } catch (DateTimeParseException e) { throw new InvalidBodyException("brewDate"); }

handleHttpMessageNotReadable(ex, …):     // ApiExceptionHandler, every endpoint; Spring wraps Jackson's error as ex.getCause()
  cause is DatabindException with a non-empty getPath() whose first reference has a property name
      → 422 INVALID_BODY, field = getPath().getFirst().getPropertyName()   // wrong type, unknown key (UnrecognizedPropertyException)
  cause is InputCoercionException (number too big, no path) and cause.processor() is a JsonParser p
      → 422 INVALID_BODY, field = p.currentName()
  else → super.handleHttpMessageNotReadable(…)          // plain 400: malformed, empty, not an object, null

patch(id, request):
  brew = find(id) or 404 BREW_NOT_FOUND
  draft = BrewDraft.from(brew); draft.apply(request)     // throws InvalidBodyException("brewDate") → 422
  errors = validator.validate(draft, selfId=id); if any → 400
    // validate: errors = format checks; if errors → return them
    //           if name exists ignoring case (id ≠ selfId) → return [name DUPLICATE]
    //           if !method exists(draft.methodId) → return [methodId METHOD_NOT_FOUND]
    //           return []
  method = getReferenceById(draft.methodId); brew.setName(draft.name) … brew.setMethod(method) … brew.setRating(draft.rating.shortValue()) … (all 8 setters)
  saveAndFlush(brew); on unique violation → 400 name DUPLICATE

delete method M (transaction):
  M = find or 404; M.isProtected → 409 PROTECTED
  if any r.methodId == M.id → 400 reassignments INVALID
  other = findByIsProtectedTrue(); targets = existing ids among r.methodId
  for b in brewRepo.findByMethodId(M.id): b.setMethod(r[b.id] in targets ? that : other)
  delete M; return count of those brews

nameContains(q): lower(name) LIKE '%' + escape(lower(q)) + '%' ESCAPE '\'   // escape \ % _
sort NEWEST: brewDate desc, createdAt desc, id desc; OLDEST: all asc; HIGHEST: rating desc, brewDate desc, createdAt desc; LOWEST: rating asc, brewDate desc, createdAt desc

URL write (JournalPage constructor effect):   // URL params are strings; queryToParams gives numbers for methodId, minRating, page
  if (!urlReady()) return                                 // read first, so the effect re-runs when init finishes
  params = queryToParams(store.query())
  if (sameParams(route.snapshot.queryParams, params)) return
  store.urlReplace() ? router.navigate([], { queryParams: params, replaceUrl: true })
                     : router.navigate([], { queryParams: params })
sameParams(url, wanted): same key count and every url[key] === String(wanted[key])
```

### Risks
- Spring Boot 4 uses Jackson 3 (`tools.jackson.*`) and renamed starters (e.g. `spring-boot-starter-webmvc`); implementers must not use Boot 3 names. Jackson 3 classes live in `tools.jackson.*` (`DatabindException`, `tools.jackson.core.exc.InputCoercionException`); only the annotations stay `com.fasterxml.jackson.annotation`.
- Strict binding (R52) is global Jackson config: removing a yml line or `config/JacksonConfig` silently lets "4", 4.5 (cut to 4), 5 → "5" or unknown keys through. `BrewBodyIT` and `BrewPatchIT` cover every R52 example, so this fails CI. `LocalDate` would accept `[2026,11,5]` whatever the config, which is why `brewDate` is a String in `BrewRequest`. For a number too big inside a nested object (e.g. `reassignments[0].brewId`), `currentName()` gives the inner key (`brewId`), not the top-level key.
- Lombok: `io.freefair.lombok` 9.8.3 targets Gradle 9.8.2 while the wrapper is 9.9.2; an incompatibility fails `./gradlew` at configuration, so CI catches it. Lombok silently skips a method already written by hand, so a hand-written getter or setter with a mistyped name leaves Lombok's plain one next to it. A getter on `BrewRequest.present` would let Jackson treat `present` as a property; `@Getter(AccessLevel.NONE)` prevents it.
- JDK 25 isn't installed locally: the Gradle toolchain downloads it (foojay); CI uses setup-java 25.
- Testcontainers and E2E need a running Docker engine (Docker Desktop locally, see Prerequisites); tests fail fast with a clear message otherwise.
- A Node older than 24.15.0 makes the Angular CLI refuse to run; `engines.node` makes npm warn on a wrong version.
- Line endings: on Windows with git `core.autocrlf=true` (no root `.gitattributes`), checkouts and `ng new` output are CRLF, while CI checks out LF. `endOfLine: "auto"` in `frontend/.prettierrc` keeps `format:check` passing in both. `backend/.gitattributes` keeps `backend/gradlew` LF on every checkout, so it also runs in Linux containers.
- The Gradle version lives in two places, `backend/gradle/wrapper/gradle-wrapper.properties` (with its SHA-256) and the `backend/Dockerfile` build-stage tag: an upgrade changes both, regenerating the wrapper with the new version and sum.
- Matching the ivory design with Material needs disciplined theming. Overrides are kept in `theme.scss` via the documented `mat.*-overrides` mixins, never `::ng-deep`. Material buttons hover with a state-layer tint instead of the design's hover colours, so the accent button gets lighter on hover, not darker.
- Component style size: `anyComponentStyle` fails the build above 8 kB, and emulated encapsulation adds an attribute to every selector, so copied helpers grow a component fast (the landing with all the helpers it uses built to 9.9 kB). The helpers live once in `helpers.scss`, which keeps the landing at about 7.0 kB.
- Parallel saves of the same name: the unique indexes on `lower(name)` are the last guard and are mapped to DUPLICATE.
- Time zones: the server allows today + 1 (B8); the client blocks after the browser's today.
- Server field errors (R50): `form.enable()`, `updateValueAndValidity()` and any value change re-run the validators and drop errors set with `setErrors`. So the answer handler enables the form first and sets the server errors after, and nothing else may re-validate an unchanged control.- Form fields: no form-field token exists for the surface and error-soft fills, the 3px focus ring, the subscript padding and the hidden select arrow, so they are plain CSS on Material's internal classes (`.mat-mdc-text-field-wrapper`, `.mat-mdc-form-field-hint-wrapper`, `.mat-mdc-form-field-error-wrapper`, `.mat-mdc-select-arrow-wrapper`). A Material upgrade can rename these classes. They all live in one block of `theme.scss`.
- Browser Back or Forward during a change: `MatDialog` and `MatBottomSheet` close on navigation (`closeOnNavigation`, kept at its default), even with `disableClose`, so the answer of a change in flight is lost: no toast, no focus move, and the list shows the change only at its next load. Accepted (from grilling).
- Busy and blocked buttons: `disabledInteractive` doesn't stop click events on busy buttons (blocked ones get `pointer-events: none`, but keyboard activation still reaches a focused one), so a handler without its in-flight guard would send a second request. R48's integration tests click twice to catch this. The disabled look relies on Material's `.mat-mdc-button-disabled`, `.mat-datepicker-toggle` and `.mat-datepicker-content` classes, which a Material upgrade can rename. Because the look is global, any Material button that becomes disabled later also shows its own colours at 75%, except inside the date picker.
- Focus rings over the hero photo: terracotta reaches only 1.0–3.8:1 there, below WCAG's 3:1 for non-text, so hero controls use the on-scrim ring (R45). `.hero` sets Material's focus-indicator colour custom property directly, because `mat.strong-focus-indicators-color` takes no `var()`.
- Gradle wrapper and jar: the wrapper checks (Gradle 9.9.2, wrapper jar SHA-256, line endings and mode, no leftover zip) and the single-jar check run once, when the wrapper and build are made; CI doesn't repeat them (from grilling). They stay guarded indirectly: CI's `./gradlew` fails if `gradlew` loses its LF endings or exec bit, `distributionSha256Sum` rejects any other distribution, and the e2e Docker build fails without `build/libs/brewlog.jar`. A tampered `gradle-wrapper.jar` is left to review.
- The test reset replays only `002-seed-methods.sql`: a later changeset that changes seeded rows must also run in `resetDatabase()`.
- Intermittent e2e failures (E2E stability): the journal focus test can fail a full run, CI included, until its cause is found; a real focus race in the app would also reach keyboard users. nginx answers 502 only while the backend restarts, and the requests after it succeed.
- Phone pagination overflow (E2E stability): until R42's phone pagination is built, a phone journal with 73 or more brews is wider than the screen and the FAB "Add brew" can't be tapped where it is drawn. Accepted until then (from grilling). The e2e suite stays below that because every run starts without brews; `responsive.spec.ts` fails until the fix ships with it.
- e2e cleanup wipes data: `e2e/global-setup.ts` deletes every brew of the stack on `http://localhost:8081`, which is also where a user keeps their real journal. It refuses to run without `E2E_RESET=1`, and the README warns about it (from grilling). Methods added by tests are not removed and pile up across runs.
- The npm audit steps fail a PR on any newly published moderate or higher advisory, even one unrelated to the PR, until the package is upgraded.
- Brew form focus return (R53): `MatSidenav` keeps the element focused before it opened in a private field and restores it on close, with no option to turn this off (`autoFocus: 'dialog'` would, but also changes the initial focus). After a card's ⋮ menu that element is the destroyed menu item, and after a save the reload re-renders every card, so `JournalPage` moves focus itself once the close has resolved and the list isn't loading. Focus may sit on `<body>` during the close animation. Cards are looked up by brew id at focus time, never kept as references.
- Initial focus under jsdom: jsdom does no layout, so CDK's `InteractivityChecker` treats every element as hidden, and Material's default `autoFocus: 'first-tabbable'` would move no focus to the marked element in Vitest. The `[cdkFocusInitial]` selector path calls `focus()` directly (in jsdom after setting a temporary `tabindex="-1"`, removed on blur), so R47 behaves the same in Vitest and in a browser. A selector that matches nothing moves no focus and has no fallback, so each overlay must render its marked element when it opens. HTML matches attribute names case-insensitively, so `[cdkFocusInitial]` finds the DOM's `cdkfocusinitial`.
- Journal URL sync: `JournalStore` and `MethodStore` are root-provided, so state outlives the page; the `urlReady` gate and init's unconditional first `setQuery` keep a leftover query out of the URL. `route.snapshot.queryParams` changes only when a navigation ends, so an effect run while one is in flight can send a second `navigate` to the same URL; the router cancels the first, and the history gets one entry. The brews list now waits for `GET /api/methods` on every journal visit.
- Initial bundle budget: the 1MB `initial` error budget holds only while `/journal` is lazy-loaded; a static import of journal, brew-form, methods or their Material modules from `app.routes.ts`, `app.config.ts`, `App` or the landing pulls them back into the initial bundle (about 996 kB before the detail dialog) and fails `npm run build`. Code under `journal/`, `brew-form/` and `methods/` grows the lazy journal chunk, which has no budget.

## Out of scope
- Authentication and multiple user accounts.
- Public deployment.
- Photos or images for brews (landing photos are static marketing assets).
- Statistics, analytics or charts.
- A "last edited" date or any edit history.
- Undo for deleted brews or methods.
- Keeping an overlay open on browser Back or Forward while a change is in flight (Technical design → Risks, from grilling).
- A dark theme and languages other than English.
- An endpoint to fetch a single brew (detail and edit use the list data).
- An advisory audit of the backend's Gradle dependencies.
- CI re-checks of the Gradle wrapper and the single `brewlog.jar` (Technical design → Risks).
- Server-provided error messages, and showing server errors only as a snackbar instead of the form and dialog banners: a possible later change; for now the frontend maps codes to the design's messages (from grilling).
- Any change to `.github/workflows/factory-merge-gate.yml`, including a name for its step: it is a copy of the github-setup skill's template and stays exactly as installed (from grilling).
