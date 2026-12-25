import { Component, InjectionToken } from '@angular/core';

export interface OverlayHandle {
  close(): void;
}

export const OVERLAY_HANDLE = new InjectionToken<OverlayHandle>('OVERLAY_HANDLE');

@Component({
  selector: 'app-overlay-outlet',
  template: '',
})
export class OverlayOutlet {
  release(): void {
    throw new Error('BREW-218: not implemented: release()');
  }
}
