import { format, parseISO } from 'date-fns';
import { BrewMethod, Roast } from './models';

export function methodsAz(methods: BrewMethod[]): BrewMethod[] {
  return [...methods].sort(
    (a, b) =>
      Number(a.protected) - Number(b.protected) ||
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  );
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
