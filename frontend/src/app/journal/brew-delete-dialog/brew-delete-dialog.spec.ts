import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { Brew } from '../../core/models';
import { BrewDeleteDialog } from './brew-delete-dialog';

const KENYAN_MORNING: Brew = {
  id: 37,
  name: 'Kenyan Morning',
  beanName: 'AA Kiambu',
  origin: 'Kenya',
  method: { id: 2, name: 'Pour Over', iconKey: 'pour-over' },
  roast: 'LIGHT',
  rating: 5,
  brewDate: '2026-10-28',
  notes: null,
};

const DELETE_URL = '/api/brews/37';
const BANNER_TITLE = 'Couldn’t delete this brew';
const BANNER_TEXT = 'The server didn’t respond, so nothing was removed. Try again in a moment.';

function dialogContainer(): HTMLElement | null {
  return document.querySelector<HTMLElement>('mat-dialog-container');
}

function buttonNamed(label: string): HTMLButtonElement | undefined {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'),
  ).find((button) => button.textContent?.trim() === label);
}

function clickButton(label: string): void {
  const button = buttonNamed(label);
  if (button === undefined) {
    throw new Error(`no button named "${label}" in the dialog`);
  }
  button.click();
}

function pressEscape(): void {
  const container = dialogContainer();
  if (container === null) {
    throw new Error('no dialog is open');
  }
  // CDK's dialog reads keyCode, which the KeyboardEvent constructor doesn't set from key
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
  Object.defineProperty(event, 'keyCode', { value: 27 });
  container.dispatchEvent(event);
}

function clickBackdrop(): void {
  const backdrop = document.querySelector<HTMLElement>('.cdk-overlay-backdrop');
  if (backdrop === null) {
    throw new Error('no backdrop is shown');
  }
  backdrop.click();
}

async function settle(): Promise<void> {
  TestBed.tick();
  await TestBed.inject(ApplicationRef).whenStable();
}

describe('BrewDeleteDialog', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  // Opens the dialog for Kenyan Morning and records how it closes.
  function openDialog(): { ref: MatDialogRef<BrewDeleteDialog>; closed: ReturnType<typeof vi.fn> } {
    const ref = TestBed.inject(MatDialog).open(BrewDeleteDialog, {
      data: { brew: KENYAN_MORNING },
    });
    const closed = vi.fn();
    ref.afterClosed().subscribe(closed);
    return { ref, closed };
  }

  it('shows "Delete this brew?", the brew name and its method, roast and date', async () => {
    openDialog();
    await settle();

    const text = dialogContainer()?.textContent ?? '';
    expect(text).toContain('Delete this brew?');
    expect(text).toContain('Kenyan Morning');
    expect(text).toContain('Pour Over · Light · 28 Oct 2026');
  });

  it('shows the brew’s method icon as the first item of the summary box', async () => {
    openDialog();
    await settle();

    const summary = dialogContainer()?.querySelector<HTMLElement>('.summary');
    const icons = Array.from(summary?.querySelectorAll('mat-icon') ?? []);
    expect(icons).toHaveLength(1);
    const [icon] = icons;
    expect(icon?.getAttribute('data-mat-icon-name')).toBe('pour-over');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(summary?.firstElementChild).toBe(icon);
  });

  it('sends DELETE for the brew on "Delete brew", shows "Deleting…", and closes with deleted on 204', async () => {
    const { closed } = openDialog();
    await settle();

    clickButton('Delete brew');
    await settle();
    expect(buttonNamed('Deleting…')).toBeDefined();

    http
      .expectOne({ method: 'DELETE', url: DELETE_URL })
      .flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(closed).toHaveBeenCalledWith('deleted'));
  });

  it('closes with false on "Keep brew" before anything is deleted, and sends no request', async () => {
    const { closed } = openDialog();
    await settle();

    clickButton('Keep brew');

    await vi.waitFor(() => expect(closed).toHaveBeenCalledWith(false));
    http.expectNone({ method: 'DELETE' });
  });

  it('closes with undefined on Esc before anything is deleted, and sends no request', async () => {
    const { closed } = openDialog();
    await settle();

    pressEscape();

    await vi.waitFor(() => expect(closed).toHaveBeenCalledWith(undefined));
    http.expectNone({ method: 'DELETE' });
  });

  it('closes with undefined on a backdrop click before anything is deleted, and sends no request', async () => {
    const { closed } = openDialog();
    await settle();

    clickBackdrop();

    await vi.waitFor(() => expect(closed).toHaveBeenCalledWith(undefined));
    http.expectNone({ method: 'DELETE' });
  });

  it('shows the error banner on a 503 and sends DELETE again on the next "Delete brew"', async () => {
    const { closed } = openDialog();
    await settle();
    clickButton('Delete brew');
    await settle();

    http.expectOne({ method: 'DELETE', url: DELETE_URL }).flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });
    await settle();
    expect(dialogContainer()?.textContent).toContain(BANNER_TITLE);
    expect(dialogContainer()?.textContent).toContain(BANNER_TEXT);
    expect(closed).not.toHaveBeenCalled();

    clickButton('Delete brew');
    await settle();
    http.expectOne({ method: 'DELETE', url: DELETE_URL });
  });

  it('shows the error banner on a 400 without field errors and sends DELETE again on the next "Delete brew"', async () => {
    const { closed } = openDialog();
    await settle();
    clickButton('Delete brew');
    await settle();

    http
      .expectOne({ method: 'DELETE', url: DELETE_URL })
      .flush({}, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(dialogContainer()?.textContent).toContain(BANNER_TITLE);
    expect(dialogContainer()?.textContent).toContain(BANNER_TEXT);
    expect(closed).not.toHaveBeenCalled();

    clickButton('Delete brew');
    await settle();
    http.expectOne({ method: 'DELETE', url: DELETE_URL });
  });

  it('closes at once with gone and shows no banner on a 404 BREW_NOT_FOUND', async () => {
    const { closed } = openDialog();
    await settle();
    clickButton('Delete brew');
    await settle();

    http
      .expectOne({ method: 'DELETE', url: DELETE_URL })
      .flush({ code: 'BREW_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });

    await vi.waitFor(() => expect(closed).toHaveBeenCalledWith('gone'));
    expect(document.body.textContent).not.toContain(BANNER_TITLE);
  });

  it('while deleting, "Deleting…" is busy and "Keep brew" is blocked with its own label and no spinner', async () => {
    openDialog();
    await settle();
    clickButton('Delete brew');
    await settle();

    const busy = buttonNamed('Deleting…');
    expect(busy?.getAttribute('aria-busy')).toBe('true');
    expect(busy?.getAttribute('aria-disabled')).toBe('true');
    expect(busy?.hasAttribute('disabled')).toBe(false);
    expect(busy?.querySelectorAll('span.spinner[aria-hidden="true"]')).toHaveLength(1);

    const keep = buttonNamed('Keep brew');
    expect(keep?.getAttribute('aria-disabled')).toBe('true');
    expect(keep?.getAttribute('tabindex')).toBe('-1');
    expect(keep?.hasAttribute('aria-busy')).toBe(false);
  });

  it('sends one DELETE when "Deleting…" is clicked again', async () => {
    openDialog();
    await settle();
    clickButton('Delete brew');
    await settle();

    clickButton('Deleting…');
    await settle();

    http.expectOne({ method: 'DELETE', url: DELETE_URL });
  });

  it('ends busy on a 503: "Delete brew" has no aria-busy and no aria-disabled', async () => {
    openDialog();
    await settle();
    clickButton('Delete brew');
    await settle();

    http.expectOne({ method: 'DELETE', url: DELETE_URL }).flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });
    await settle();

    const retry = buttonNamed('Delete brew');
    expect(retry?.hasAttribute('aria-busy')).toBe(false);
    expect(retry?.getAttribute('aria-disabled')).not.toBe('true');
  });

  it('stays open while deleting: Keep brew, Esc and the backdrop do nothing, then closes with deleted on 204', async () => {
    const { closed } = openDialog();
    await settle();
    clickButton('Delete brew');
    await settle();

    clickButton('Keep brew');
    pressEscape();
    clickBackdrop();
    await settle();

    expect(closed).not.toHaveBeenCalled();
    expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(1);
    expect(buttonNamed('Deleting…')).toBeDefined();

    http
      .expectOne({ method: 'DELETE', url: DELETE_URL })
      .flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(closed).toHaveBeenCalledWith('deleted'));
  });

  it('after a 503, "Keep brew" is enabled with tabindex 0 and closes with false on click', async () => {
    const { closed } = openDialog();
    await settle();
    clickButton('Delete brew');
    await settle();
    http.expectOne({ method: 'DELETE', url: DELETE_URL }).flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });
    await settle();

    const keep = buttonNamed('Keep brew');
    expect(keep?.getAttribute('aria-disabled')).not.toBe('true');
    expect(keep?.getAttribute('tabindex')).toBe('0');

    clickButton('Keep brew');

    await vi.waitFor(() => expect(closed).toHaveBeenCalledWith(false));
  });

  it('after a 503, Esc closes the dialog with undefined', async () => {
    const { closed } = openDialog();
    await settle();
    clickButton('Delete brew');
    await settle();
    http.expectOne({ method: 'DELETE', url: DELETE_URL }).flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });
    await settle();

    pressEscape();

    await vi.waitFor(() => expect(closed).toHaveBeenCalledWith(undefined));
  });
});
