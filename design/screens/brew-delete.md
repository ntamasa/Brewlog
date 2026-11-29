# Delete brew

**Purpose:** Confirm before a brew is permanently deleted.
**Prototype:** `../prototype/screens/brew-delete.html`

## Layout
`dialog` (480px, `role="alertdialog"`) over the journal with `modal-backdrop`; on phone it stays a centered dialog with stacked full-width buttons.
1. 48px error-soft circle with trash icon (error color).
2. Title `headline-md` "Delete this brew?" + muted line "It will be permanently removed from your journal. This can’t be undone."
3. Summary box (ivory fill, hairline): method icon, brew name in serif `headline-sm`, "Pour Over · Light · 28 Oct 2026" muted.
4. Error banner slot.
5. Actions: `button-secondary` "Keep brew" + `button-danger` "Delete brew". Phone: stacked, Delete on top.

## Data shown
| Field | Source/type | Notes |
|---|---|---|
| Brew name, method, roast, date | Brew | Identifies exactly what will be deleted |

## States
| State | When | What differs |
|---|---|---|
| default | Delete chosen from card menu or detail | As above |
| deleting | Request in flight | Danger button busy: spinner + "Deleting…" in its red fill at 75% (`aria-busy`), disabled; "Keep brew" blocked (own label and colours, 75%, `aria-disabled`, `tabindex="-1"`, not clickable); Esc and the backdrop do nothing until the answer |
| error | Delete failed | Banner "Couldn’t delete this brew — The server didn’t respond, so nothing was removed. Try again in a moment."; "Delete brew" retries |

## Interactions
- Initial focus on "Keep brew" (safe default). Esc / backdrop = Keep, except while deleting: then Keep, Esc and the backdrop do nothing until the server answers (success or failure unblocks).
- After a successful delete, and after a 404 (brew already gone), focus moves to the journal heading "Your brews" once the list has reloaded (no focus ring).
- "Delete brew" → deleting → success: close, toast "Brew deleted", list refreshes; failure: error state; brew not found (404): the dialog closes at once, toast "This brew no longer exists" (4 s), the list reloads on the same page (or the previous page if it became empty).

## Design decisions
- Confirmation dialog, then permanent delete, no undo (per intent).
- The dialog names the brew and its key facts so the user deletes the right one.
- Brew already gone (user decision, BREW-36 triage): no in-dialog state; the dialog closes, a toast "This brew no longer exists" explains it and the list refreshes, so every way out refreshes the list and moves focus the same way.
- While deleting, "Delete brew" is disabled so a second click or Enter sends nothing (spec decision).
- Danger color only inside this confirmation, never on the card menu trigger itself (menu item text uses error color as a hint).
