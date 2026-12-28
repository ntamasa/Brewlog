import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { vi } from 'vitest';
import { Brew } from '../../core/models';
import { BrewDetailDialog } from './brew-detail-dialog';

const KENYAN_MORNING: Brew = {
  id: 7,
  name: 'Kenyan Morning',
  beanName: 'AA Kiambu',
  origin: 'Kenya',
  method: { id: 2, name: 'Pour Over', iconKey: 'pour-over' },
  roast: 'LIGHT',
  rating: 5,
  brewDate: '2026-10-28',
  notes: 'Jasmine\nBlackcurrant',
};

function dialogContainer(): HTMLElement {
  const container = document.querySelector<HTMLElement>('mat-dialog-container');
  if (container === null) {
    throw new Error('no dialog is open');
  }
  return container;
}

function buttonNamed(label: string): HTMLButtonElement {
  const button = Array.from(
    document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'),
  ).find((candidate) => candidate.textContent.trim() === label);
  if (button === undefined) {
    throw new Error(`no button named "${label}" in the dialog`);
  }
  return button;
}

function pressEscape(): void {
  // CDK's dialog reads keyCode, which the KeyboardEvent constructor doesn't set from key
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
  Object.defineProperty(event, 'keyCode', { value: 27 });
  dialogContainer().dispatchEvent(event);
}

async function settle(): Promise<void> {
  TestBed.tick();
  await TestBed.inject(ApplicationRef).whenStable();
}

describe('BrewDetailDialog', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
    });
  });

  // Opens the dialog for the given brew and records how it closes.
  function openDialog(brew: Brew): ReturnType<typeof vi.fn> {
    const ref = TestBed.inject(MatDialog).open(BrewDetailDialog, { data: { brew } });
    const closed = vi.fn();
    ref.afterClosed().subscribe(closed);
    return closed;
  }

  it('shows the method, name, bean and origin, rating, roast and date of the brew', async () => {
    openDialog(KENYAN_MORNING);
    await settle();

    const text = dialogContainer().textContent;
    expect(text).toContain('Pour Over');
    expect(text).toContain('Kenyan Morning');
    expect(text).toContain('AA Kiambu · Kenya');
    expect(text).toContain('5 of 5');
    expect(text).toContain('Light');
    expect(text).toContain('Brewed on');
    expect(text).toContain('28 Oct 2026');
  });

  it('shows the full notes with their line break preserved', async () => {
    openDialog(KENYAN_MORNING);
    await settle();

    const notes = Array.from(dialogContainer().querySelectorAll<HTMLElement>('*')).find(
      (element) => element.textContent === 'Jasmine\nBlackcurrant',
    );
    if (notes === undefined) {
      throw new Error('no element with the full notes');
    }
    expect(getComputedStyle(notes).whiteSpace).toBe('pre-line');
  });

  it('closes with "edit" when "Edit brew" is clicked', async () => {
    const closed = openDialog(KENYAN_MORNING);
    await settle();

    buttonNamed('Edit brew').click();
    await settle();

    expect(closed).toHaveBeenCalledWith('edit');
  });

  it('closes with "delete" when "Delete" is clicked', async () => {
    const closed = openDialog(KENYAN_MORNING);
    await settle();

    buttonNamed('Delete').click();
    await settle();

    expect(closed).toHaveBeenCalledWith('delete');
  });

  it('shows the empty-notes line when the brew has no notes', async () => {
    openDialog({ ...KENYAN_MORNING, notes: null });
    await settle();

    expect(dialogContainer().textContent).toContain(
      'No tasting notes yet. Edit this brew to add some.',
    );
  });

  it('closes with no result when Esc is pressed or × is clicked', async () => {
    const closedByEscape = openDialog(KENYAN_MORNING);
    await settle();
    pressEscape();
    await settle();
    expect(closedByEscape).toHaveBeenCalledWith(undefined);

    const closedByClose = openDialog(KENYAN_MORNING);
    await settle();
    const close = dialogContainer().querySelector<HTMLButtonElement>('button[aria-label="Close"]');
    if (close === null) {
      throw new Error('no × "Close" button in the dialog');
    }
    close.click();
    await settle();
    expect(closedByClose).toHaveBeenCalledWith(undefined);
  });

  it('shows the Rating beans and the "5 of 5" label in one nowrap line', async () => {
    openDialog(KENYAN_MORNING);
    await settle();

    const rating = dialogContainer().querySelector<HTMLElement>('.facts dd');
    if (rating === null) {
      throw new Error('no Rating value in the dialog');
    }
    const label = rating.querySelector<HTMLElement>('.rating-text');
    if (label === null) {
      throw new Error('no .rating-text in the Rating value');
    }
    expect(rating.querySelector('app-bean-rating')).not.toBeNull();
    expect(label.textContent.trim()).toBe('5 of 5');
    expect(getComputedStyle(label).whiteSpace).toBe('nowrap');
  });

  it('keeps the notes line breaks as pre-line, not nowrap', async () => {
    openDialog(KENYAN_MORNING);
    await settle();

    const notes = dialogContainer().querySelector<HTMLElement>('.body');
    if (notes === null) {
      throw new Error('no .body with the notes');
    }
    expect(getComputedStyle(notes).whiteSpace).toBe('pre-line');
  });

  it('shows "Bean · Origin" muted in body-md, not body-sm', async () => {
    openDialog(KENYAN_MORNING);
    await settle();

    const name = dialogContainer().querySelector<HTMLElement>('h2.name');
    const beanOrigin = name?.nextElementSibling;
    if (beanOrigin === null || beanOrigin === undefined || beanOrigin.tagName !== 'P') {
      throw new Error('no "Bean · Origin" paragraph after the brew name');
    }
    expect(beanOrigin.textContent.trim()).toBe('AA Kiambu · Kenya');
    expect(beanOrigin.classList.contains('muted')).toBe(true);
    expect(beanOrigin.classList.contains('t-body-sm')).toBe(false);
  });

  it('keeps the Rating label in body-sm and muted', async () => {
    openDialog(KENYAN_MORNING);
    await settle();

    const label = dialogContainer().querySelector<HTMLElement>('.rating-text');
    if (label === null) {
      throw new Error('no .rating-text in the Rating value');
    }
    expect(label.classList.contains('t-body-sm')).toBe(true);
    expect(label.classList.contains('muted')).toBe(true);
  });

  it('starts with a handle row above the kicker, holding one aria-hidden sheet handle (R26)', async () => {
    openDialog(KENYAN_MORNING);
    await settle();
    const detail = dialogContainer().querySelector('app-brew-detail-dialog')!;
    const first = detail.firstElementChild as HTMLElement;
    expect(first.matches('div.handle-host')).toBe(true);
    const handles = first.querySelectorAll('span.sheet-handle');
    expect(handles).toHaveLength(1);
    expect(handles[0].getAttribute('aria-hidden')).toBe('true');
    expect(first.nextElementSibling!.matches('.kicker')).toBe(true);
  });
});
