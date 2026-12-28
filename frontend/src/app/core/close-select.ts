import { MatSelect } from '@angular/material/select';

// closes an open select list and returns the element that opened it, or null when none is open (R66)
export function closeSelect(select: MatSelect | undefined): HTMLElement | null {
  if (!select?.panelOpen) return null;
  select.close();
  return select._elementRef.nativeElement;
}
