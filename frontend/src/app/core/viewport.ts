import { Injectable, Signal, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Viewport {
  readonly isPhone: Signal<boolean> = signal(false).asReadonly();
  readonly isDesktop: Signal<boolean> = signal(false).asReadonly();
}
