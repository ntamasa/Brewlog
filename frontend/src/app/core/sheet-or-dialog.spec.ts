import { BreakpointObserver } from '@angular/cdk/layout';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { SheetOrDialog, injectOverlayData, injectOverlayRef } from './sheet-or-dialog';

const phoneBreakpoints = {
  observe: () => of({ matches: true, breakpoints: { '(max-width: 767.98px)': true } }),
  isMatched: (query: string | string[]) => query === '(max-width: 767.98px)',
};

const desktopBreakpoints = {
  observe: () => of({ matches: false, breakpoints: { '(max-width: 767.98px)': false } }),
  isMatched: () => false,
};

@Component({
  selector: 'app-probe',
  template: '<button cdkFocusInitial>Probe close</button>',
})
class Probe {
  readonly data = injectOverlayData<{ n: number }>();
  readonly ref = injectOverlayRef<string>();
}

function setup(phone: boolean): void {
  TestBed.configureTestingModule({
    providers: [
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      { provide: BreakpointObserver, useValue: phone ? phoneBreakpoints : desktopBreakpoints },
    ],
  });
}

function dialogContainer(): HTMLElement | null {
  return document.querySelector<HTMLElement>('mat-dialog-container');
}

function sheetContainer(): HTMLElement | null {
  return document.querySelector<HTMLElement>('mat-bottom-sheet-container');
}

function backdrop(): HTMLElement {
  const found = document.querySelector<HTMLElement>('.cdk-overlay-backdrop');
  if (!found) throw new Error('no overlay backdrop is open');
  return found;
}

// CDK's dialog reads keyCode, which the KeyboardEvent constructor doesn't set from key
function pressEscape(target: HTMLElement): void {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
  Object.defineProperty(event, 'keyCode', { value: 27 });
  target.dispatchEvent(event);
}

// Material closes after its exit animation, also with animations disabled
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
}

describe('SheetOrDialog on desktop', () => {
  beforeEach(() => setup(false));

  it('shows the component in a dialog of the given width, with its data, focus on Probe close, and close(r) emits r once and removes it', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
    });
    const emitted: (string | undefined)[] = [];
    ref.afterClosed().subscribe((result) => emitted.push(result));
    await vi.waitFor(() => expect(dialogContainer()).not.toBeNull());
    const container = dialogContainer()!;
    const pane = container.closest<HTMLElement>('.cdk-overlay-pane');
    expect(pane?.style.width).toBe('560px');
    expect(ref.componentInstance).toBeInstanceOf(Probe);
    expect(ref.componentInstance.data.n).toBe(1);
    const close = container.querySelector<HTMLElement>('button');
    await vi.waitFor(() => expect(document.activeElement).toBe(close));
    ref.close('r');
    await vi.waitFor(() => expect(emitted).toEqual(['r']));
    await vi.waitFor(() => expect(dialogContainer()).toBeNull());
  });

  it('backdropClick() emits once and closes the dialog on a click on the backdrop', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
    });
    const clicks: MouseEvent[] = [];
    ref.backdropClick().subscribe((event) => clicks.push(event));
    await vi.waitFor(() => expect(dialogContainer()).not.toBeNull());
    backdrop().click();
    await vi.waitFor(() => expect(dialogContainer()).toBeNull());
    expect(clicks).toHaveLength(1);
  });

  it('with disableClose, Escape on the dialog and a backdrop click keep it open, and backdropClick() still emits once', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
      disableClose: true,
    });
    const clicks: MouseEvent[] = [];
    const closed: (string | undefined)[] = [];
    ref.backdropClick().subscribe((event) => clicks.push(event));
    ref.afterClosed().subscribe((result) => closed.push(result));
    await vi.waitFor(() => expect(dialogContainer()).not.toBeNull());
    pressEscape(dialogContainer()!);
    await settle();
    expect(dialogContainer()).not.toBeNull();
    expect(closed).toEqual([]);
    backdrop().click();
    await settle();
    expect(dialogContainer()).not.toBeNull();
    expect(closed).toEqual([]);
    await vi.waitFor(() => expect(clicks).toHaveLength(1));
  });

  it('names the dialog with ariaLabel, and it has role dialog', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
      ariaLabel: 'Probe name',
    });
    await vi.waitFor(() => expect(dialogContainer()).not.toBeNull());
    const container = dialogContainer()!;
    await vi.waitFor(() => expect(container.getAttribute('aria-label')).toBe('Probe name'));
    expect(container.getAttribute('role')).toBe('dialog');
    ref.close('done');
  });

  it('has no aria-label on the dialog when ariaLabel is not given', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
    });
    await vi.waitFor(() => expect(dialogContainer()).not.toBeNull());
    const container = dialogContainer()!;
    const close = container.querySelector<HTMLElement>('button');
    await vi.waitFor(() => expect(document.activeElement).toBe(close));
    expect(container.hasAttribute('aria-label')).toBe(false);
    ref.close('done');
  });
});

describe('SheetOrDialog on phone', () => {
  beforeEach(() => setup(true));

  it('shows the component in a bottom sheet with class brewlog-sheet, with its data, focus on Probe close, and close(s) emits s once and removes it', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
    });
    const emitted: (string | undefined)[] = [];
    ref.afterClosed().subscribe((result) => emitted.push(result));
    await vi.waitFor(() => expect(sheetContainer()).not.toBeNull());
    const container = sheetContainer()!;
    const pane = container.closest<HTMLElement>('.cdk-overlay-pane');
    expect(pane?.classList).toContain('brewlog-sheet');
    expect(ref.componentInstance).toBeInstanceOf(Probe);
    expect(ref.componentInstance.data.n).toBe(1);
    const close = container.querySelector<HTMLElement>('button');
    await vi.waitFor(() => expect(document.activeElement).toBe(close));
    ref.componentInstance.ref.close('s');
    await vi.waitFor(() => expect(emitted).toEqual(['s']));
    await vi.waitFor(() => expect(sheetContainer()).toBeNull());
  });

  it('backdropClick() emits once and closes the sheet on a click on the backdrop', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
    });
    const clicks: MouseEvent[] = [];
    ref.backdropClick().subscribe((event) => clicks.push(event));
    await vi.waitFor(() => expect(sheetContainer()).not.toBeNull());
    backdrop().click();
    await vi.waitFor(() => expect(sheetContainer()).toBeNull());
    expect(clicks).toHaveLength(1);
  });

  it('with disableClose, Escape on the sheet and a backdrop click keep it open, and backdropClick() still emits once', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
      disableClose: true,
    });
    const clicks: MouseEvent[] = [];
    const closed: (string | undefined)[] = [];
    ref.backdropClick().subscribe((event) => clicks.push(event));
    ref.afterClosed().subscribe((result) => closed.push(result));
    await vi.waitFor(() => expect(sheetContainer()).not.toBeNull());
    pressEscape(sheetContainer()!);
    await settle();
    expect(sheetContainer()).not.toBeNull();
    expect(closed).toEqual([]);
    backdrop().click();
    await settle();
    expect(sheetContainer()).not.toBeNull();
    expect(closed).toEqual([]);
    await vi.waitFor(() => expect(clicks).toHaveLength(1));
  });

  it('names the bottom sheet with ariaLabel, and it has role dialog', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
      ariaLabel: 'Probe name',
    });
    await vi.waitFor(() => expect(sheetContainer()).not.toBeNull());
    const container = sheetContainer()!;
    await vi.waitFor(() => expect(container.getAttribute('aria-label')).toBe('Probe name'));
    expect(container.getAttribute('role')).toBe('dialog');
    ref.close('done');
  });

  it('marks the bottom sheet aria-modal and gives its backdrop the class brewlog-backdrop (R47, R42)', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
    });
    await vi.waitFor(() => expect(sheetContainer()).not.toBeNull());
    const container = sheetContainer()!;
    await vi.waitFor(() => expect(container.getAttribute('aria-modal')).toBe('true'));
    expect(container.getAttribute('role')).toBe('dialog');
    expect(backdrop().classList).toContain('brewlog-backdrop');
    ref.close('done');
  });

  it('has no aria-label on the bottom sheet when ariaLabel is not given', async () => {
    const ref = TestBed.inject(SheetOrDialog).open<Probe, string>(Probe, {
      data: { n: 1 },
      width: '560px',
    });
    await vi.waitFor(() => expect(sheetContainer()).not.toBeNull());
    const container = sheetContainer()!;
    const close = container.querySelector<HTMLElement>('button');
    await vi.waitFor(() => expect(document.activeElement).toBe(close));
    expect(container.hasAttribute('aria-label')).toBe(false);
    ref.close('done');
  });
});

describe.each([
  ['desktop', false],
  ['phone', true],
])('SheetOrDialog.openOverSheet on %s', (_device, phone) => {
  beforeEach(() => setup(phone));

  it('always opens a MatDialog, with the sheet-styled panel, full width, 90vh and its data, and never a bottom sheet (R65)', async () => {
    const open = vi.spyOn(TestBed.inject(MatDialog), 'open');
    const ref = TestBed.inject(SheetOrDialog).openOverSheet<Probe, string>(Probe, {
      data: { n: 1 },
    });
    await vi.waitFor(() => expect(dialogContainer()).not.toBeNull());
    expect(sheetContainer()).toBeNull();
    expect(open).toHaveBeenCalledWith(
      Probe,
      expect.objectContaining({
        panelClass: 'brewlog-sheet-dialog',
        position: { bottom: '0' },
        width: '100vw',
        maxWidth: '100vw',
        maxHeight: '90vh',
        autoFocus: '[cdkFocusInitial]',
        backdropClass: 'brewlog-backdrop',
      }),
    );
    await vi.waitFor(() => expect(dialogContainer()!.getAttribute('aria-modal')).toBe('true'));
    await vi.waitFor(() => expect(backdrop().classList).toContain('brewlog-backdrop'));
    expect(backdrop().classList).not.toContain('cdk-overlay-dark-backdrop');
    expect(ref.componentInstance).toBeInstanceOf(Probe);
    expect(ref.componentInstance.data.n).toBe(1);
    ref.close('done');
    await vi.waitFor(() => expect(dialogContainer()).toBeNull());
  });
});
