import { BreakpointObserver } from '@angular/cdk/layout';
import { Injectable, Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class Viewport {
  private readonly breakpoints = inject(BreakpointObserver);

  readonly isPhone: Signal<boolean> = toSignal(
    this.breakpoints.observe('(max-width: 767.98px)').pipe(map((r) => r.matches)),
    { initialValue: false },
  );
  readonly isDesktop: Signal<boolean> = toSignal(
    this.breakpoints.observe('(min-width: 1120px)').pipe(map((r) => r.matches)),
    { initialValue: false },
  );
}
