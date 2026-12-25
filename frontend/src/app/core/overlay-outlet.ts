import { Component, InjectionToken, ViewContainerRef, ViewRef, inject } from '@angular/core';
import { injectOverlayData } from './sheet-or-dialog';

export interface OverlayHandle {
  close(): void;
}

export const OVERLAY_HANDLE = new InjectionToken<OverlayHandle>('OVERLAY_HANDLE');

// shows a live view that its opener created; the view stays alive when the container closes
@Component({
  selector: 'app-overlay-outlet',
  template: '',
})
export class OverlayOutlet {
  private readonly vcr = inject(ViewContainerRef);
  private readonly view: ViewRef = injectOverlayData<{ view: ViewRef }>().view;

  constructor() {
    this.vcr.insert(this.view);
  }

  // takes the view back before the container closes, so Material doesn't destroy it
  release(): void {
    const index = this.vcr.indexOf(this.view);
    if (index !== -1) this.vcr.detach(index);
  }
}
