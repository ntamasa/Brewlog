/** The tasting-notes rule (B3): notes that are empty after trim become null. */
export function notesOrNull(notes: string | null): string | null {
  return notes === null || notes.trim() === '' ? null : notes;
}
