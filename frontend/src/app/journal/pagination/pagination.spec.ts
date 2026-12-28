import { BreakpointObserver } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Pagination } from './pagination';

// the fake answers the phone query with `phoneMatch`; the other queries match nothing
let phoneMatch = false;
const fakeBreakpoints: Partial<BreakpointObserver> = {
  observe: (query: string | readonly string[]) =>
    of({ matches: phoneMatch && query === '(max-width: 767.98px)', breakpoints: {} }),
};

function render(page: number, totalPages: number): ComponentFixture<Pagination> {
  const fixture = TestBed.createComponent(Pagination);
  fixture.componentRef.setInput('page', page);
  fixture.componentRef.setInput('totalPages', totalPages);
  fixture.detectChanges();
  return fixture;
}

function button(fixture: ComponentFixture<Pagination>, text: string): HTMLButtonElement {
  const found = Array.from<HTMLButtonElement>(
    fixture.nativeElement.querySelectorAll('button'),
  ).find((b) => b.textContent.trim() === text);
  if (!found) {
    throw new Error(`no button "${text}"`);
  }
  return found;
}

function nav(fixture: ComponentFixture<Pagination>): HTMLElement {
  return fixture.nativeElement.querySelector('nav');
}

// the nav's buttons and "…" gaps in reading order
function navItems(fixture: ComponentFixture<Pagination>): string[] {
  return Array.from<HTMLElement>(nav(fixture).querySelectorAll('button, .page-gap')).map((e) =>
    e.textContent.trim(),
  );
}

describe('Pagination', () => {
  beforeEach(() => {
    phoneMatch = false;
    TestBed.configureTestingModule({
      providers: [{ provide: BreakpointObserver, useValue: fakeBreakpoints }],
    });
  });

  it('shows every page number, marks the current page and enables only the valid arrows', () => {
    const fixture = render(1, 4);

    for (const label of ['1', '2', '3', '4']) {
      expect(button(fixture, label)).toBeTruthy();
    }
    expect(button(fixture, '1').getAttribute('aria-current')).toBe('page');
    expect(button(fixture, '‹').disabled).toBe(true);
    expect(button(fixture, '›').disabled).toBe(false);
  });

  it('labels the nav with the current page and its total, and the arrows by their action', () => {
    const fixture = render(1, 4);

    expect(nav(fixture).getAttribute('aria-label')).toBe('Pages, page 1 of 4');
    expect(button(fixture, '‹').getAttribute('aria-label')).toBe('Previous page');
    expect(button(fixture, '›').getAttribute('aria-label')).toBe('Next page');
  });

  it('updates the nav label when the page changes', () => {
    const fixture = render(2, 4);

    fixture.componentRef.setInput('page', 3);
    fixture.detectChanges();

    expect(nav(fixture).getAttribute('aria-label')).toBe('Pages, page 3 of 4');
  });

  it('keeps the previous arrow labelled while it is disabled on the first page', () => {
    const fixture = render(1, 4);

    expect(button(fixture, '‹').disabled).toBe(true);
    expect(button(fixture, '‹').getAttribute('aria-label')).toBe('Previous page');
  });

  it('keeps the next arrow labelled while it is disabled on the last page', () => {
    const fixture = render(4, 4);

    expect(nav(fixture).getAttribute('aria-label')).toBe('Pages, page 4 of 4');
    expect(button(fixture, '›').disabled).toBe(true);
    expect(button(fixture, '›').getAttribute('aria-label')).toBe('Next page');
  });

  it('leaves the page number buttons unlabelled, so their name stays their number', () => {
    const fixture = render(1, 4);

    for (const label of ['1', '2', '3', '4']) {
      expect(button(fixture, label).getAttribute('aria-label')).toBeNull();
    }
    expect(button(fixture, '1').getAttribute('aria-current')).toBe('page');
  });

  it('emits the clicked page number', () => {
    const fixture = render(2, 4);
    const emitted: number[] = [];
    fixture.componentInstance.pageChange.subscribe((p) => emitted.push(p));

    button(fixture, '3').click();

    expect(emitted).toEqual([3]);
  });

  it('emits the next page when the next arrow is clicked', () => {
    const fixture = render(2, 4);
    const emitted: number[] = [];
    fixture.componentInstance.pageChange.subscribe((p) => emitted.push(p));

    button(fixture, '›').click();

    expect(emitted).toEqual([3]);
  });

  it('emits the previous page when the previous arrow is clicked', () => {
    const fixture = render(2, 4);
    const emitted: number[] = [];
    fixture.componentInstance.pageChange.subscribe((p) => emitted.push(p));

    button(fixture, '‹').click();

    expect(emitted).toEqual([1]);
  });

  it('disables the next arrow on the last page', () => {
    const fixture = render(4, 4);

    expect(button(fixture, '›').disabled).toBe(true);
  });

  it('renders nothing when there is only one page', () => {
    const fixture = render(1, 1);

    expect(fixture.nativeElement.querySelectorAll('button')).toHaveLength(0);
    expect(nav(fixture)).toBeNull();
  });

  it('truncates 20 pages around page 10 with a gap on each side, and marks and emits the page numbers', () => {
    const fixture = render(10, 20);
    const emitted: number[] = [];
    fixture.componentInstance.pageChange.subscribe((p) => emitted.push(p));

    expect(navItems(fixture)).toEqual(['‹', '1', '…', '9', '10', '11', '…', '20', '›']);
    expect(button(fixture, '10').getAttribute('aria-current')).toBe('page');
    expect(nav(fixture).getAttribute('aria-label')).toBe('Pages, page 10 of 20');
    button(fixture, '20').click();

    expect(emitted).toEqual([20]);
  });

  it('renders each gap as a muted, hidden, non-clickable "…" that emits nothing', () => {
    const fixture = render(10, 20);
    const emitted: number[] = [];
    fixture.componentInstance.pageChange.subscribe((p) => emitted.push(p));
    const gaps = Array.from<HTMLElement>(nav(fixture).querySelectorAll('.page-gap'));

    expect(gaps).toHaveLength(2);
    for (const gap of gaps) {
      expect(gap.textContent.trim()).toBe('…');
      expect(gap.getAttribute('aria-hidden')).toBe('true');
      expect(gap.tagName).not.toBe('BUTTON');
      gap.click();
    }
    expect(emitted).toEqual([]);
  });

  it('shows every page number, and no gap, when there are exactly 7 pages', () => {
    const fixture = render(4, 7);

    expect(navItems(fixture)).toEqual(['‹', '1', '2', '3', '4', '5', '6', '7', '›']);
    expect(fixture.nativeElement.textContent).not.toContain('…');
  });

  describe('on phone', () => {
    beforeEach(() => {
      phoneMatch = true;
    });

    it('reads PAGE n OF m between the arrows and shows no page number buttons', () => {
      const fixture = render(1, 4);

      expect(fixture.nativeElement.textContent).toContain('PAGE 1 OF 4');
      expect(button(fixture, '‹').disabled).toBe(true);
      expect(button(fixture, '›').disabled).toBe(false);
      for (const label of ['1', '2', '3', '4']) {
        expect(
          Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find(
            (b) => b.textContent.trim() === label,
          ),
        ).toBeUndefined();
      }
    });

    it('reads PAGE 10 OF 20 between the arrows with no page numbers and no gap', () => {
      const fixture = render(10, 20);

      expect(navItems(fixture)).toEqual(['‹', '›']);
      expect(fixture.nativeElement.textContent).toContain('PAGE 10 OF 20');
      expect(fixture.nativeElement.textContent).not.toContain('…');
    });

    it('disables the next arrow on the last page and emits the previous page from the previous arrow', () => {
      const fixture = render(4, 4);
      const emitted: number[] = [];
      fixture.componentInstance.pageChange.subscribe((p) => emitted.push(p));

      expect(fixture.nativeElement.textContent).toContain('PAGE 4 OF 4');
      expect(button(fixture, '›').disabled).toBe(true);
      button(fixture, '‹').click();

      expect(emitted).toEqual([3]);
    });
  });
});
