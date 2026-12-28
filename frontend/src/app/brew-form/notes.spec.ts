import { describe, expect, it } from 'vitest';
import { notesOrNull } from './notes';

describe('notesOrNull', () => {
  it('keeps notes as typed, untrimmed', () => {
    expect(notesOrNull('Bright')).toBe('Bright');
    expect(notesOrNull(' Bright ')).toBe(' Bright ');
  });

  it('turns empty, blank and missing notes into null', () => {
    expect(notesOrNull('')).toBeNull();
    expect(notesOrNull('   ')).toBeNull();
    expect(notesOrNull('\n\t ')).toBeNull();
    expect(notesOrNull(null)).toBeNull();
  });

  it('keeps notes with one character that is not white space', () => {
    expect(notesOrNull('  a  ')).toBe('  a  ');
  });
});
