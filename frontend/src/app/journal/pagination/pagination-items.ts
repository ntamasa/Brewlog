export function pageItems(page: number, totalPages: number): (number | 'gap')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const keep = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((p) => p >= 1 && p <= totalPages)
    .sort((a, b) => a - b);
  const items: (number | 'gap')[] = [];
  let prev = 0;
  for (const p of keep) {
    if (p - prev === 2) {
      items.push(prev + 1);
    } else if (p - prev > 2) {
      items.push('gap');
    }
    items.push(p);
    prev = p;
  }
  return items;
}
