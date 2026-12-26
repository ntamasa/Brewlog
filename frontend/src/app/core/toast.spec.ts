import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BehaviorSubject, map } from 'rxjs';
import { type Mock, vi } from 'vitest';
import { Toaster } from './toast';
import { ToastMessage } from './toast-message';

describe('Toaster.show', () => {
  let snackBar: { open: Mock; openFromComponent: Mock };
  // the queries that currently match; a change of it is a width crossing a breakpoint
  let matching: BehaviorSubject<string[]>;

  beforeEach(() => {
    snackBar = { open: vi.fn(), openFromComponent: vi.fn() };
    matching = new BehaviorSubject<string[]>([]);
    TestBed.configureTestingModule({
      providers: [
        { provide: MatSnackBar, useValue: snackBar },
        {
          provide: BreakpointObserver,
          useValue: {
            observe: (query: string | readonly string[]) =>
              matching.pipe(
                map((queries) => ({ matches: queries.includes(query as string), breakpoints: {} })),
              ),
          },
        },
      ],
    });
  });

  it('opens a ToastMessage with the check icon by default and shows it for 4000 ms', () => {
    TestBed.inject(Toaster).show('“Kenyan Morning” saved to your journal');

    expect(snackBar.openFromComponent).toHaveBeenCalledTimes(1);
    expect(snackBar.openFromComponent).toHaveBeenCalledWith(ToastMessage, {
      data: { text: '“Kenyan Morning” saved to your journal', icon: 'check' },
      duration: 4000,
      verticalPosition: 'bottom',
    });
  });

  it('opens a ToastMessage with the refresh icon when given refresh, for 4000 ms', () => {
    TestBed.inject(Toaster).show(
      'That method no longer exists. The list has been refreshed.',
      'refresh',
    );

    expect(snackBar.openFromComponent).toHaveBeenCalledWith(ToastMessage, {
      data: { text: 'That method no longer exists. The list has been refreshed.', icon: 'refresh' },
      duration: 4000,
      verticalPosition: 'bottom',
    });
  });

  it('does not open a plain-text snack bar', () => {
    TestBed.inject(Toaster).show('“Kenyan Morning” saved to your journal');

    expect(snackBar.open).not.toHaveBeenCalled();
  });

  it('shows the toast at the top of the screen below 768 px', () => {
    matching.next(['(max-width: 767.98px)']);

    TestBed.inject(Toaster).show('Brew deleted');

    expect(snackBar.openFromComponent).toHaveBeenCalledWith(ToastMessage, {
      data: { text: 'Brew deleted', icon: 'check' },
      duration: 4000,
      verticalPosition: 'top',
    });
  });

  it('shows the toast at the bottom at a tablet width, 768 to 1119 px', () => {
    matching.next([]);

    TestBed.inject(Toaster).show('Brew deleted');

    expect(snackBar.openFromComponent).toHaveBeenCalledWith(ToastMessage, {
      data: { text: 'Brew deleted', icon: 'check' },
      duration: 4000,
      verticalPosition: 'bottom',
    });
  });

  it('shows the toast at the bottom on a desktop, from 1120 px', () => {
    matching.next(['(min-width: 1120px)']);

    TestBed.inject(Toaster).show('Brew deleted');

    expect(snackBar.openFromComponent).toHaveBeenCalledWith(ToastMessage, {
      data: { text: 'Brew deleted', icon: 'check' },
      duration: 4000,
      verticalPosition: 'bottom',
    });
  });

  it('keeps an open toast where it opened when the width crosses 768 px', () => {
    matching.next(['(max-width: 767.98px)']);
    const toaster = TestBed.inject(Toaster);
    toaster.show('Brew deleted');

    matching.next([]);

    expect(snackBar.openFromComponent).toHaveBeenCalledTimes(1);
    toaster.show('This brew no longer exists', 'alert');
    expect(snackBar.openFromComponent).toHaveBeenCalledTimes(2);
    expect(snackBar.openFromComponent).toHaveBeenLastCalledWith(ToastMessage, {
      data: { text: 'This brew no longer exists', icon: 'alert' },
      duration: 4000,
      verticalPosition: 'bottom',
    });
  });
});
