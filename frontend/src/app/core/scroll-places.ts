import { BreakpointObserver } from '@angular/cdk/layout';
import { DestroyRef, Injectable, afterEveryRender, inject } from '@angular/core';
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
  private readonly places = new Map<Element, { top: number; max: number; ratio: number }>();
  private phone = this.breakpoints.isMatched(PHONE_QUERY);
  private focusHidden = false;
  private hiddenAtCrossing = false;

  constructor() {
    const onScroll = (event: Event) => {
      if (event.target instanceof Element) this.note(event.target);
    };
    const onFocusIn = () => {
      this.focusHidden = false;
    };
    const onChange = () => this.noteAll();
    // scroll events don't bubble, so the listener captures them
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('focusin', onFocusIn);
    // a size change that leaves scrollTop valid sends no scroll event
    window.addEventListener('resize', onChange);
    document.addEventListener('input', onChange);
    document.addEventListener('pointerup', onChange);
    afterEveryRender({ read: () => this.noteAll() });
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('resize', onChange);
      document.removeEventListener('input', onChange);
      document.removeEventListener('pointerup', onChange);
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
    const outerRatio = outer ? this.places.get(outer)?.ratio : undefined;
    const inner = Array.from(host.querySelectorAll('*'), (el) => ({
      el,
      ratio: this.places.get(el)?.ratio,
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

  private noteAll(): void {
    for (const el of this.places.keys()) {
      if (el.isConnected) this.note(el);
      else this.places.delete(el);
    }
  }

  private note(el: Element): void {
    // the width has crossed, but the overlays haven't moved yet: not the user's place
    if (this.breakpoints.isMatched(PHONE_QUERY) !== this.phone) return;
    const top = el.scrollTop;
    const max = el.scrollHeight - el.clientHeight;
    const last = this.places.get(el);
    // nothing changed since the last note or the app's own scroll: going there and back must not change the place
    if (last && last.top === top && last.max === max) return;
    this.places.set(el, { top, max, ratio: max > 0 ? top / max : 0 });
    const active = document.activeElement;
    // isHidden: the element's box is completely above or below the box of the container that scrolls it
    if (active && active !== el && el.contains(active)) this.focusHidden = isHidden(active);
  }

  private place(el: Element, ratio: number): void {
    const max = el.scrollHeight - el.clientHeight;
    el.scrollTop = ratio * max;
    this.places.set(el, { top: el.scrollTop, max, ratio });
  }
}
