import { pageItems } from './pagination-items';

describe('pageItems', () => {
  it('shows the first, last, current and neighbouring pages, with a gap for each hidden run', () => {
    expect(pageItems(10, 20)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20]);
  });

  it('shows no gap next to the first and last page, and a gap at the other end only', () => {
    expect(pageItems(1, 20)).toEqual([1, 2, 'gap', 20]);
    expect(pageItems(4, 20)).toEqual([1, 2, 3, 4, 5, 'gap', 20]);
    expect(pageItems(20, 20)).toEqual([1, 'gap', 19, 20]);
  });

  it('shows every page when there are exactly 7', () => {
    expect(pageItems(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('truncates from 8 pages on, the first count that needs a gap', () => {
    expect(pageItems(1, 8)).toEqual([1, 2, 'gap', 8]);
  });

  it('shows the number of a gap of exactly one page instead of a gap', () => {
    expect(pageItems(17, 20)).toEqual([1, 'gap', 16, 17, 18, 19, 20]);
    expect(pageItems(5, 20)).toEqual([1, 'gap', 4, 5, 6, 'gap', 20]);
  });

  it('shows a single page, or every page of a short list, with no gap', () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(2, 4)).toEqual([1, 2, 3, 4]);
  });
});
