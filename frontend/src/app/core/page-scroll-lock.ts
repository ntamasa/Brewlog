import { createBlockScrollStrategy, ScrollStrategy } from '@angular/cdk/overlay';
import { Injectable, Injector, inject } from '@angular/core';

// One block of the page for every open overlay (B34). Each Material container has its own block,
// which does nothing while another one holds the page, so a moved overlay could leave the page
// unblocked when the old container closes after the new one has opened.
@Injectable({ providedIn: 'root' })
export class PageScrollLock {
  private readonly block = createBlockScrollStrategy(inject(Injector));
  private readonly holders = new Set<ScrollStrategy>();

  // a new holder for each container
  strategy(): ScrollStrategy {
    const holder: ScrollStrategy = {
      attach: () => undefined,
      enable: () => {
        this.holders.add(holder);
        // taken again, so the page is measured at the current width
        this.block.disable();
        this.block.enable();
      },
      // CDK calls it twice per container: the second call finds no holder and does nothing
      disable: () => {
        if (this.holders.delete(holder) && this.holders.size === 0) this.block.disable();
      },
    };
    return holder;
  }
}
