# Brew methods

**Purpose:** Manage the brew-method list: add a method, rename any method, delete any method (each of its brews moves to a method the user picks, "Other" by default). "Other" can't be renamed or deleted.
**Prototype:** `../prototype/screens/methods.html`

## Layout
`dialog` 560px over the journal (or over the brew form when opened from it) with `modal-backdrop`. Phone: bottom sheet (90% max height).
1. Head: `headline-md` "Brew methods" + muted `body-sm` "Renaming updates every brew that uses the method. Deleting moves those brews to “Other”, or to a method you choose." Close `icon-button`.
2. Add row: input (placeholder "Add a method, e.g. Chemex", sr-only label "New method name") + `button-primary` "+ Add". Error slot below. (Hidden in the error state.)
3. Method list (hairline rows, min 60px): 28px method icon (terracotta) · name (`title-md`-weight) with "n brews" below (custom methods add "· added by you") · rename (pencil) and delete (trash) `icon-button`s, aria-labels "Rename X" / "Delete X". The name stays on one line and is cut with "…" when it doesn’t fit, with the full name as its native `title` tooltip; trash turns error color on hover. Order: predefined methods in fixed order, then custom methods alphabetically, then "Other" last.
4. "Other" row: generic cup icon, count, and a lock + "PROTECTED" `label-caps` instead of buttons (tooltip "“Other” can’t be renamed or deleted").
5. Hint `body-sm` muted: "“Other” is always available and catches brews from deleted methods."
6. Actions: `button-secondary` "Done".

**Step views.** Confirming a rename or delete that affects brews replaces the dialog content (same dialog, same size; bottom sheet on phone), never a second dialog. Head: back `icon-button` (chevron-left, "Back to methods") · `headline-md` title · close. Brew lists are hairline rows (min 64px): brew name (`title-md` weight, `body-md`) over "Bean · Origin · d MMM yyyy" (`body-sm` muted), newest first; the list scrolls inside a hairline frame (max 336px desktop, 44vh phone). Actions at the bottom; on phone stacked, primary/danger on top.

- **Rename confirm** (method with ≥1 brew): title "Rename “Pour Over” to “Pour Over (V60)”?"; text "14 brews use this method and will show the new name:" + the brews; `button-secondary` "Cancel" + `button-primary` "Rename for all 14 brews".
- **Delete with reassignment** (method with ≥1 brew): title "Delete “Moka Pot”?"; text "3 brews use this method. Choose where each one goes; any you leave on “Other” move there. Deleting the method can’t be undone."; "Move all brews to" label + select (all other methods A–Z, "Other" last; default "Other"); live summary `body-sm` muted ("10 to Other · 3 to Kalita Wave · 1 to AeroPress", largest group first, `aria-live="polite"`); each brew row has a select on the right (210px; on phone below the info, full width) with the same options, default "Other", aria-label "Move “<brew>” to"; a row moved away from "Other" shows a 6px terracotta dot before its select. `button-secondary` "Keep method" + `button-danger` "Delete method".

**Long names** in the step views wrap, breaking inside a word when needed (title, brew name, "Bean · Origin · date", delete summary): nothing is cut and nothing scrolls sideways.

**Singular for exactly 1** everywhere: "1 brew" in rows, "1 brew uses this method…", "Rename for 1 brew", "1 to Other".

## Data shown
| Field | Source/type | Notes |
|---|---|---|
| Method name | string, unique (case-insensitive) | |
| Brew count per method | int | Shown in the row and in the rename/delete step views |
| Brews of a method | list: name, bean, origin, date (newest first) | Rename confirm and delete-with-reassignment lists; reassignment sends one target method per brew |
| Predefined/custom flag | boolean | Custom rows say "added by you"; both are editable |
| Protected flag | boolean | Only "Other" |

## States
| State | When | What differs |
|---|---|---|
| default | Dialog opened | List as above |
| renaming | Pencil on a row | Row turns ivory; icon, input and buttons top-aligned. Shows a focused input with the current name, ghost "Cancel" + primary "Save". Phone: input full width, buttons below |
| rename-brews-loading | Enter / Save on a valid rename of a method with ≥1 brew: its brews are loading | Pour Over row in rename with "Pour Over (V60)": input disabled, "Save" busy (own label, no spinner, 75%, `aria-busy`, `aria-disabled`, progress cursor), a second Enter or Save sends nothing; "+ Add" and every pencil and trash blocked; row "Cancel", "Done" and × stay enabled |
| rename-confirm | The brews of the renamed method have loaded (≥1) | Step view as above (example: Pour Over → Pour Over (V60), 14 brews, list scrolls) |
| rename-saving | Rename request in flight | Primary busy: spinner + "Renaming…" at 75% (`aria-busy`), disabled; "Cancel", back and × blocked (own label and colours, 75%, `aria-disabled`, `tabindex="-1"`, not clickable) |
| rename-error | Rename failed on the server/network | `banner-error` "Couldn’t save the method — Nothing was changed. Try again." above the actions; primary retries |
| delete-confirm | Trash on a method with 0 brews | Inline error-soft panel under that row: "**Delete “Kalita Wave”?** No brews use it. This can’t be undone." + "Keep" / `button-danger` "Delete method" |
| delete-brews-loading | Trash on a method with ≥1 brew: its brews are loading | That trash (example: Moka Pot, 3 brews) busy (75%, `aria-busy`, `aria-disabled`, progress cursor), a second click sends nothing; "+ Add" and every other pencil and trash blocked; "Done" and × stay enabled |
| delete-load-error | That load fails on the server/network | No step view; toast "Couldn’t load the brews of “Moka Pot”. Try again."; the trash is enabled again and focused, clicking it tries again |
| delete-reassign | The brews of the method to delete have loaded (≥1) | Step view as above, every brew on "Other" (example: Moka Pot, 3 brews), summary "3 to Other" |
| delete-mixed | Some brews moved elsewhere | Example: Pour Over, 14 brews, 4 rows changed (dot), summary "10 to Other · 3 to Kalita Wave · 1 to AeroPress"; list scrolls |
| deleting | Delete request in flight | Danger button busy: spinner + "Deleting…" at 75% (`aria-busy`), disabled; selects disabled; "Keep method", back and × blocked (own label and colours, 75%, `aria-disabled`, `tabindex="-1"`, not clickable) |
| adding | "+ Add" request in flight | Add input disabled with "Chemex"; "+ Add" busy (own label, no spinner, 75%, `aria-busy`, disabled); every pencil and trash in the list blocked (75%, disabled). "Done" and × blocked (own label and colours, 75%, `aria-disabled`, `tabindex="-1"`, not clickable). On failure the input is enabled again with its value kept and refocused |
| rename-row-saving | Row "Save" in flight on a method with 0 brews | Kalita Wave row in rename with "Kalita Wave 185": input disabled, "Save" busy (own label, no spinner, 75%, `aria-busy`, disabled), row "Cancel", "Done" and × blocked (own label and colours, 75%, `aria-disabled`, `tabindex="-1"`, not clickable); "+ Add" and every other pencil and trash blocked. On failure the input is enabled again with its value kept and refocused |
| delete-inline-deleting | Inline "Delete method" in flight on a method with 0 brews | delete-confirm panel under Kalita Wave: "Delete method" busy (own label, no spinner, 75%, `aria-busy`, disabled), "Keep", "Done" and × blocked (own label and colours, 75%, `aria-disabled`, `tabindex="-1"`, not clickable); "+ Add" and every pencil and trash blocked |
| rename-row-error | Row "Save" or Enter fails (empty, too long, duplicate, server; also when loading the brews before rename-confirm fails: "Couldn’t save the method. Try again.", input enabled again with its value kept and focused, Enter / Save loads again) | Rename row with the error border and the field error under the input (example: Kalita Wave row, input "espresso", "“Espresso” already exists. Method names must be unique."). Icon, input, "Cancel" and "Save" stay top-aligned, so the buttons don’t move when the error appears. Phone: input full width, error under it, then the buttons |
| duplicate | Add or rename to an existing name | Field error under the input: "“Pour Over” already exists. Method names must be unique." (input "pour over") |
| added | Add succeeded | New row ("Chemex · 0 brews · added by you") briefly highlighted terracotta-soft; toast "“Chemex” added" |
| error | Method list failed to load | Add row, list and hint are replaced by `banner-error` "We couldn’t load your methods" + "The Brewlog server didn’t respond. Check that the backend is running, then try again." with `button-primary` "Try again" (refresh icon); "Done" stays |
| error-retrying | "Try again" GET in flight | As error; "Try again" busy (own fill and label, no spinner, 75%, `aria-busy`, `aria-disabled`, progress cursor), a second click sends nothing; "Done" and × stay enabled |
| save-error | Add or rename failed on the server/network | Field error under the add input (or the rename input) "Couldn’t save the method. Try again."; input keeps its value ("Chemex"), error border |
| delete-error | Delete failed on the server/network | Step view stays with the choices kept; `banner-error` "Couldn’t delete the method — Nothing was changed. Try again."; "Delete method" retries. (In the 0-brew inline panel, the text "Couldn’t delete the method. Try again." appears as a field error inside the panel.) |
| gone | Rename or delete answered "not found" (deleted elsewhere) | Any step view or confirm closes, the list reloads without that method, toast "That method no longer exists. The list has been refreshed." The journal behind refreshes too. Once the list has reloaded, focus moves to the dialog title "Brew methods" (`tabindex="-1"`, no focus ring) |
| long-name | A method name is wider than its row | Name on one line, cut with "…", full name in its `title`; icon, count line and buttons keep their place; no sideways scroll (example: a 50-character name without spaces) |
| step-long-name | A name in a step view is wider than its line | Title and brew rows wrap onto more lines (example: a 50-character new method name and a 100-character brew name without spaces); no sideways scroll |

**Method name errors** (same slot under the add or rename input): empty "Enter a method name"; longer than 50 characters (after trimming) "Method name can be at most 50 characters"; duplicate "“<existing name>” already exists. Method names must be unique."; server failure "Couldn’t save the method. Try again."

## Interactions
- Add: Enter or "Add" saves via backend; empty input → "Enter a method name"; duplicate → duplicate state; success → added state, input cleared and refocused.
- Rename: Enter / Save validates first (empty, too long, duplicate → inline error under the row input, no step view). Valid and the method has 0 brews → saves directly. Valid with ≥1 brew → rename-confirm. "Rename for all n brews" → saves → back to the list, row shows the new name, toast "Renamed to “…”"; every brew using it shows the new name. Cancel or back → renaming with the typed value kept. Esc in the step view = Cancel. The row's own "Cancel" leaves the name unchanged and keeps the dialog open; Esc anywhere in the renaming row (input, "Save", "Cancel") sends nothing and closes the dialog.
- Delete: trash on a 0-brew method → inline confirm (one at a time); "Delete method" → row removed, toast "“Kalita Wave” deleted"; Keep closes it. Trash on a method with brews → delete-reassign. "Move all brews to" sets every row's select (rows can still be changed after); the summary updates live. "Delete method" sends the method and every brew's target in one request → back to the list, row removed, counts updated, toast "“Moka Pot” deleted · 3 brews reassigned" (always "reassigned", whatever the targets; "1 brew reassigned" for one). "Keep method" / back / Esc → list, nothing changed.
- Brews load before a step view: the loaded list is the truth, so the step view's texts use its count (e.g. 13 although the row showed 14). If it is empty, the rename saves directly (rename-row-saving) and the delete opens the inline delete-confirm panel; no step view. Row "Cancel", "Done", × or Esc during the load drop the answer, so no step view opens; the row's "Cancel" puts focus on that row's pencil. A "not found" answer is the gone state.
- Focus: entering a step view moves focus to its title. After a successful rename (inline or "Rename for all n brews") focus goes to the renamed row's pencil, labelled with the new name ("Rename Chemex Classic"), once the row has re-rendered, even if the order moved it. The row's "Cancel" returns focus to that row's pencil. Leaving the rename step view with "Cancel", back or Esc returns to the renaming row with focus in its input (typed name kept). Leaving the delete step view without deleting returns focus to the row's trash button. After a gone answer focus moves to the dialog title.
- If the brew form is open behind and its selected method was deleted, it switches to "Other" (the form's unsaved brew isn't in the reassignment list).
- All toasts show for 4 s. On phone they show at the top of the screen (brews.md → Toast), clear of "Done" and of the brew form's buttons.
- Done / × / Esc closes (not while a change request is in flight; during a load they still close); the journal and form reload method data.
- error: "Try again" reloads the list (error-retrying, then default or error again).

## Design decisions
- A dedicated "Manage methods" dialog (from the app header and from the method dropdown) plus quick-add inside the brew form's dropdown.
- Inline rename (Enter saves, the row's "Cancel" cancels, Esc closes the dialog without saving — spec decision R32); renames and deletes that affect brews are confirmed in a step view inside the same dialog listing every affected brew — no dialog-on-dialog (spec decision: replaces the intent's unconfirmed rename and move-all-to-Other delete).
- Delete lets each brew go to any remaining method, default "Other", with "Move all brews to" plus a live summary; changed rows are marked with a terracotta dot.
- Rename confirmation: declining cancels and changes nothing.
- Delete toast always says "reassigned" (user choice), not the destination.
- A method with 0 brews keeps the quick inline confirm.
- "Other" shown locked with no actions.
- Method names unique case-insensitively, same rule as brew names (confirmed in spec); max 50 characters.
- Predefined methods: Espresso, Pour Over, French Press, AeroPress, Moka Pot, Cold Brew, plus Other (confirmed in spec).
- This dialog keeps its own order (predefined fixed, custom A–Z, Other last); the form dropdown and journal filter use A–Z with Other last.
- One request at a time per dialog (spec decision): while a request is in flight its button is busy, and "+ Add", every pencil and trash, the row "Save" and the inline "Delete method" are blocked (disabled, own label, 75%); while a change (POST, PATCH, PUT, DELETE) is in flight Cancel, Keep, back, ×, Done, Esc and the backdrop are blocked too, so a change can't lose its answer (spec decision, BREW-36 triage). Loads (GET) never block closing. The input a request came from is disabled until it answers.
- Server failures appear inline in the existing slots (add/rename input, delete panel) and a load failure replaces the list with a retry banner.
- Focus after rename (spec decision): success and the row's "Cancel" put focus on the row's pencil, leaving the rename step view without saving puts it back in the row input, a gone answer puts it on the dialog title (`tabindex="-1"`, no ring), so keyboard users never land on the page body.
- The rename row top-aligns its controls (like the add row), so a field error grows below the input without moving "Cancel" and "Save" (review of PR #22).
- A long method name is truncated with "…" in its list row, full name on hover (user choice over wrapping; review of PR #22).
- The brews load before a step view is shown on the button that started it, not as a loading step view; a failed rename load reuses the row error, a failed delete load shows a toast (spec decision, BREW-68 triage).
- Step views wrap long names instead of cutting them, so the user sees the full names being confirmed (user choice; review of PR #23).
