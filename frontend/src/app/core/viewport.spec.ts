import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Viewport } from './viewport';

// the fake matches exactly the queries in `matching`
function breakpoints(matching: string[]): Partial<BreakpointObserver> {
  return {
    observe: (query: string | readonly string[]) =>
      of({ matches: matching.includes(query as string), breakpoints: {} }),
  };
}

function setup(matching: string[]): Viewport {
  TestBed.configureTestingModule({
    providers: [{ provide: BreakpointObserver, useValue: breakpoints(matching) }],
  });
  return TestBed.inject(Viewport);
}

describe('Viewport', () => {
  it('reports a phone below 768 px from the first read', () => {
    const viewport = setup(['(max-width: 767.98px)']);

    expect(viewport.isPhone()).toBe(true);
    expect(viewport.isDesktop()).toBe(false);
  });

  it('reports a desktop from 1120 px', () => {
    const viewport = setup(['(min-width: 1120px)']);

    expect(viewport.isDesktop()).toBe(true);
    expect(viewport.isPhone()).toBe(false);
  });

  it('reports neither at tablet width, 768 to 1119 px', () => {
    const viewport = setup([]);

    expect(viewport.isPhone()).toBe(false);
    expect(viewport.isDesktop()).toBe(false);
  });
});
