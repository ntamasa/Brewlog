import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, EnvironmentInjector, createComponent, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { OverlayOutlet } from './overlay-outlet';
import { SheetOrDialog } from './sheet-or-dialog';

const desktopBreakpoints = {
  observe: () => of({ matches: false, breakpoints: { '(max-width: 767.98px)': false } }),
  isMatched: () => false,
};

@Component({
  selector: 'app-counter',
  template: '{{ value() }}',
})
class Counter {
  readonly value = signal(0);
}

function dialogContainer(): HTMLElement | null {
  return document.querySelector<HTMLElement>('mat-dialog-container');
}

function createView() {
  return createComponent(Counter, { environmentInjector: TestBed.inject(EnvironmentInjector) });
}

describe('OverlayOutlet', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: BreakpointObserver, useValue: desktopBreakpoints },
      ],
    });
  });

  it('shows the view as the next sibling of the outlet inside the dialog, and after release() and close() it survives for a second outlet that shows 7', async () => {
    const view = createView();
    view.instance.value.set(7);
    view.changeDetectorRef.detectChanges();
    const first = TestBed.inject(SheetOrDialog).open<OverlayOutlet, void>(OverlayOutlet, {
      data: { view: view.hostView },
      width: '560px',
    });
    const firstOutlet = first.componentInstance;
    await vi.waitFor(() =>
      expect(dialogContainer()?.querySelector('app-overlay-outlet')).not.toBeNull(),
    );
    const outlet = dialogContainer()!.querySelector<HTMLElement>('app-overlay-outlet')!;
    expect(outlet.closest('.mat-mdc-dialog-surface')).not.toBeNull();
    await vi.waitFor(() => expect(outlet.nextElementSibling?.textContent?.trim()).toBe('7'));
    expect(outlet.textContent?.trim()).toBe('');
    firstOutlet.release();
    first.close();
    await vi.waitFor(() => expect(dialogContainer()).toBeNull());
    expect(view.hostView.destroyed).toBe(false);
    const second = TestBed.inject(SheetOrDialog).open<OverlayOutlet, void>(OverlayOutlet, {
      data: { view: view.hostView },
      width: '560px',
    });
    await vi.waitFor(() => expect(dialogContainer()?.textContent).toContain('7'));
    second.close();
    await vi.waitFor(() => expect(dialogContainer()).toBeNull());
    view.destroy();
  });

  it('closing the container without release() destroys the view', async () => {
    const view = createView();
    const ref = TestBed.inject(SheetOrDialog).open<OverlayOutlet, void>(OverlayOutlet, {
      data: { view: view.hostView },
      width: '560px',
    });
    await vi.waitFor(() =>
      expect(dialogContainer()?.querySelector('app-overlay-outlet')).not.toBeNull(),
    );
    ref.close();
    await vi.waitFor(() => expect(view.hostView.destroyed).toBe(true));
  });

  it('release() called twice throws nothing', async () => {
    const view = createView();
    const ref = TestBed.inject(SheetOrDialog).open<OverlayOutlet, void>(OverlayOutlet, {
      data: { view: view.hostView },
      width: '560px',
    });
    const outlet = ref.componentInstance;
    await vi.waitFor(() =>
      expect(dialogContainer()?.querySelector('app-overlay-outlet')).not.toBeNull(),
    );
    expect(() => {
      outlet.release();
      outlet.release();
    }).not.toThrow();
    ref.close();
    await vi.waitFor(() => expect(dialogContainer()).toBeNull());
    expect(view.hostView.destroyed).toBe(false);
    view.destroy();
  });
});
