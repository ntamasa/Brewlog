import { BreakpointObserver } from '@angular/cdk/layout';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { PHONE_QUERY } from './viewport';

// the nearest ancestor below <body> that scrolls
function scrollerOf(el: Element): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (/^(auto|scroll)$/.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}

// the element's box is completely above or below the box of the container that scrolls it
function isHidden(el: Element): boolean {
  const view = scrollerOf(el);
  if (!view) return false;
  const box = el.getBoundingClientRect();
  const frame = view.getBoundingClientRect();
  return box.bottom <= frame.top || box.top >= frame.bottom;
}

// The relative scroll place of each overlay area, noted while the user scrolls: an element taken
// out of the DOM by a width crossing loses its scrollTop, and its size has changed by then.
@Injectable()
export class ScrollPlaces {
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly ratios = new WeakMap<Element, number>();
  private readonly placed = new WeakMap<Element, number>();
  private phone = this.breakpoints.isMatched(PHONE_QUERY);
  private focusHidden = false;
  private hiddenAtCrossing = false;

  constructor() {
    const onScroll = (event: Event) => this.record(event.target);
    const onFocusIn = () => {
      this.focusHidden = false;
    };
    // scroll events don't bubble, so the listener captures them
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('focusin', onFocusIn);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('focusin', onFocusIn);
    });
  }

  // the width has crossed: the next scroll is the app's own
  crossed(): void {
    this.phone = this.breakpoints.isMatched(PHONE_QUERY);
    this.hiddenAtCrossing = this.focusHidden;
  }

  // notes the places of the container that scrolls host, and of every area inside host
  take(host: HTMLElement): (moved?: HTMLElement) => void {
    const outer = scrollerOf(host);
    const outerRatio = outer ? this.ratios.get(outer) : undefined;
    const inner = Array.from(host.querySelectorAll('*'), (el) => ({
      el,
      ratio: this.ratios.get(el),
    }));
    return (moved = host) => {
      const scroller = scrollerOf(moved);
      if (scroller && outerRatio !== undefined) this.place(scroller, outerRatio);
      for (const { el, ratio } of inner) {
        if (ratio !== undefined) this.place(el, ratio);
      }
    };
  }

  // focuses target; a focus on a hidden element doesn't scroll the view
  focus(target: HTMLElement, hadFocus: boolean): void {
    const hidden = !hadFocus || this.hiddenAtCrossing;
    target.focus({ preventScroll: hidden });
    this.focusHidden = hidden; // focusin has just cleared it
  }

  private record(target: EventTarget | null): void {
    if (!(target instanceof Element)) return;
    // the width has crossed, but the overlays haven't moved yet: not the user's scroll
    if (this.breakpoints.isMatched(PHONE_QUERY) !== this.phone) return;
    // the app's own scroll: going there and back must not change the place
    if (this.placed.get(target) === target.scrollTop) return;
    this.placed.delete(target);
    const max = target.scrollHeight - target.clientHeight;
    this.ratios.set(target, max > 0 ? target.scrollTop / max : 0);
    const active = document.activeElement;
    if (active && active !== target && target.contains(active)) {
      this.focusHidden = isHidden(active);
    }
  }

  private place(el: Element, ratio: number): void {
    this.ratios.set(el, ratio);
    el.scrollTop = ratio * (el.scrollHeight - el.clientHeight);
    this.placed.set(el, el.scrollTop);
  }
}
