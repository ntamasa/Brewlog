import { format, parseISO } from 'date-fns';
import { BrewMethod, Roast } from './models';

export function methodsAz(methods: BrewMethod[]): BrewMethod[] {
  return [...methods].sort(
    (a, b) =>
      Number(a.protected) - Number(b.protected) ||
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  );
}

export function methodsDialogOrder(methods: BrewMethod[]): BrewMethod[] {
  throw new Error(`BREW-59: not implemented (${methods.length})`);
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

export function minRatingLegend(minRating: number | null): string {
  if (minRating === null) {
    return 'Any rating';
  }
  return minRating === 5 ? '5 beans only' : `${minRating}+ beans`;
}
