import { format, parseISO } from 'date-fns';
import { BrewMethod, Roast, SortKey } from './models';

export function methodsAz(methods: BrewMethod[]): BrewMethod[] {
  return [...methods].sort(
    (a, b) =>
      Number(a.protected) - Number(b.protected) ||
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  );
}

export function methodsDialogOrder(methods: BrewMethod[]): BrewMethod[] {
  const predefined = methods
    .filter((m) => m.predefined && !m.protected)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const custom = methods
    .filter((m) => !m.predefined && !m.protected)
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  const protectedMethods = methods.filter((m) => m.protected);
  return [...predefined, ...custom, ...protectedMethods];
}

export function formatDate(iso: string): string {
  return format(parseISO(iso), 'd MMM yyyy');
}

export function brewCount(n: number): string {
  return n === 1 ? '1 brew' : `${n} brews`;
}

export const ROAST_LABELS: Record<Roast, string> = {
  LIGHT: 'Light',
  MEDIUM: 'Medium',
  DARK: 'Dark',
};

export const ROAST_OPTIONS: readonly { value: Roast; label: string }[] = [];

export const SORT_OPTIONS: readonly { value: SortKey; label: string }[] = [];

export function minRatingLegend(minRating: number | null): string {
  if (minRating === null) {
    return 'Any rating';
  }
  return minRating === 5 ? '5 beans only' : `${minRating}+ beans`;
}
