# Business rules

## General
- **Single private user:** there is exactly one user and no authentication; the app runs only on a local or private deployment.
- **Text normalisation:** every text value (brew name, bean name, origin, tasting notes, method name, search) is trimmed at both ends; a value of only spaces counts as empty, and empty tasting notes are stored as null.
- **Singular counts:** counts say "brew" for exactly 1 and "brews" otherwise.
- **Toasts:** every toast shows for 4 seconds. A toast that opens below 768 px shows at the top of the screen, clear of the buttons at the end of every sheet; from 768 px it shows at the bottom. At every width a long text wraps inside the toast.
- **Changes made elsewhere:** if a brew was deleted elsewhere, saving its edit offers "Save as new brew" and deleting it closes the confirmation with a toast saying the brew no longer exists; if a brew's chosen method was deleted, the brew can't be saved until another method is chosen; a method deleted elsewhere is removed from the methods dialog with a toast. The list refreshes in every case.
- **One change at a time:** while a change is being sent (saving or deleting a brew, or adding, renaming or deleting a method), its button can't send it again. Every other button of the same window, closing, cancelling, keeping and going back included, is blocked until the server answers, and Esc and a click outside the window do nothing. While data is only being loaded, closing stays possible.
- **Overlays follow the screen width:** when the screen width crosses 768 px while the brew form, the methods dialog or the brew detail is open, it moves to the new width's container (drawer or dialog from 768 px, bottom sheet below) and keeps everything entered, shown and in flight, except that an open calendar or select list closes, picks nothing, and gives focus back to the element that opened it. Every scroll area keeps its relative place (top, halfway, end); a focused element that was on screen stays on screen, and one that was scrolled away doesn't move the view; when Tasting notes has the focus and is on screen, the line with the cursor is in view after the move, even if the text shifts for it; "Filter & sort", which exists only below 1120 px, stays open across 768 px and closes when the width reaches 1120 px, and its filters stay applied.
- **Page behind an overlay:** while the brew form, the brew detail, the methods dialog, "Filter & sort" or "Delete this brew?" is open, the journal behind it doesn't scroll, at every width and also after the overlay has moved to another container; once the last of them has closed, it scrolls again.

## Journal
- **Search:** finds brews whose name contains the trimmed search text, ignoring case; % and _ match literally; an empty search means no search.
- **Filters:** method (exact), roast level (exact) and minimum rating (rating ≥ 2, 3, 4 or 5) combine with each other, with search and with sort. No minimum rating is shown as "Any rating". The "Filters" badge (phone and tablet, below 1120 px) counts the active search (non-blank), method, roast and minimum rating, is hidden at 0, and never counts sort.
- **Filter on a deleted method:** each time the methods list has been loaded and the method the journal is filtered by isn't in it, the Method filter goes back to "All methods" without a message; search, roast, minimum rating and sort stay, and page 1 loads.
- **Sort:** Newest first (default): date descending, then most recently added. Oldest first: date ascending, then earliest added. Highest rated: rating descending, then newest date, then most recently added. Lowest rated: rating ascending, then newest date, then most recently added.
- **Pagination:** 12 brews per page; any search, filter or sort change goes back to page 1; after a delete, the list stays on the same page, or goes to the previous one if the page became empty; with more than 7 pages, the desktop pagination shows the first and last page, the current page ±1 and a non-clickable "…" for each gap, but a gap of exactly one page shows that page's number.
- **URL history:** search, filter, sort and page changes the user makes add a browser history entry; changes the app makes itself replace the current entry: removing invalid list params (also on Back or Forward to an entry that holds them), dropping the filter of a deleted method, moving from a page past the last to the last page, and stepping back after a delete emptied the page.

## Brews
- **Brew fields:** brew name, bean name, origin, brew method, roast level, rating and creation date are required; tasting notes are optional.
- **Length limits:** after trimming, brew name, bean name and origin at most 100 characters, tasting notes at most 2000. Over-long input is rejected with an inline error, never cut off.
- **Unique brew names:** brew names are unique ignoring case; a brew may change only the capitals of its own name.
- **Rating:** a whole number from 1 to 5.
- **Roast level:** Light, Medium or Dark.
- **Creation date:** defaults to today (browser's local date) when creating, editable later, never after today; the server accepts up to its own today + 1 day to tolerate time zones.
- **Insertion order:** the time a brew was added is stored only to break sort ties; there is no "last edited" date.
- **Clearing save errors:** an error the server gave for a brew form field stays on that field until the user changes it, and until then the form can't be sent; a brew form banner shows what the last save attempt found until the next submit.
- **One database error per save:** a brew save answers all its format errors together; only when there are none does it check the unique name, then whether the method still exists, and answers only the first that fails (a duplicate name wins over a gone method).
- **Deleting a brew:** needs a confirmation and is permanent, with no undo.

## Brew methods
- **Predefined methods:** Espresso, Pour Over, French Press, AeroPress, Moka Pot, Cold Brew and the protected "Other" exist from the first start.
- **"Other" is protected:** "Other" can't be renamed or deleted; every other method, predefined or custom, can be.
- **Custom methods:** the user can add a method by free text (from the brew form or the methods dialog); it is saved and selectable for later brews.
- **Unique method names:** at most 50 characters after trimming, unique ignoring case (so no custom "other"); a method may change only the capitals of its own name.
- **Renaming a method:** changes the method on every brew that uses it; if at least 1 brew uses it, the user first confirms in a view listing those brews, and declining changes nothing.
- **Deleting a method:** each of its brews moves to a method the user picks per brew, "Other" by default; untouched brews move to "Other". A method with 0 brews is deleted after a simple confirmation. When brews moved, the toast says how many were "reassigned" and never names where they went; for a method with 0 brews it says only that the method was deleted.
- **Stale method deletions:** a chosen target that no longer exists sends the brew to "Other"; listed brews that are gone or moved are ignored; unlisted brews of the method go to "Other". None of these makes the delete fail.
- **Valid reassignment list:** a method delete that sends a brew to the method being deleted, or lists the same brew more than once, is refused as a whole and changes nothing, even if that brew no longer exists.
- **One open row action:** in the methods dialog, a rename row and a delete panel are never open together; a pencil closes any open delete panel, and a trash ends any open rename with the name unchanged and the typed text dropped. Neither sends anything.
- **Loading a method's brews:** before the rename or delete view of a method with brews opens, its brews are loaded. Meanwhile the button that started it can't start it again and the other change buttons are blocked, but closing and cancelling stay possible and drop the answer. The loaded list is the truth: its count is shown, and an empty list renames directly or opens the simple delete confirmation. A failed load changes nothing and can be retried.
- **Method order:** the brew form's method dropdown and the journal's Method filter list methods A–Z with "Other" last; the methods dialog lists predefined methods in their fixed order, then custom methods A–Z, then "Other". A renamed predefined method keeps its place.
- **Method icon:** each predefined method has its own icon, which stays after a rename; custom methods and "Other" use the generic cup.
