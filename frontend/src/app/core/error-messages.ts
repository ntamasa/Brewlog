import { ValidationErrors } from '@angular/forms';
import { parseApiError } from './api-error';
import { BREW_TEXT_LIMITS } from './brew-limits';
import { BrewMethod } from './models';

const FIELD_MESSAGES: Record<string, Record<string, string>> = {
  name: {
    REQUIRED: 'Enter a brew name',
    TOO_LONG: `Brew name can be at most ${BREW_TEXT_LIMITS.name} characters`,
  },
  beanName: {
    REQUIRED: 'Enter a bean name',
    TOO_LONG: `Bean name can be at most ${BREW_TEXT_LIMITS.beanName} characters`,
  },
  origin: {
    REQUIRED: 'Enter where the beans are from',
    TOO_LONG: `Origin can be at most ${BREW_TEXT_LIMITS.origin} characters`,
  },
  methodId: {
    REQUIRED: 'Choose a brew method',
    METHOD_NOT_FOUND: 'This method no longer exists. Choose another one.',
  },
  roast: {
    REQUIRED: 'Choose a roast level',
    INVALID: 'Choose a roast level',
  },
  rating: {
    REQUIRED: 'Choose a rating from 1 to 5 beans',
    OUT_OF_RANGE: 'Choose a rating from 1 to 5 beans',
  },
  brewDate: {
    REQUIRED: 'Choose a date',
    FUTURE_DATE: 'The date can’t be in the future',
  },
  notes: {
    TOO_LONG: `Tasting notes can be at most ${BREW_TEXT_LIMITS.notes} characters`,
  },
};

export function brewFieldMessage(field: string, code: string, value?: string): string | null {
  if (field === 'name' && code === 'DUPLICATE') {
    return value === undefined
      ? null
      : `You already have a brew called “${value}”. Brew names must be unique, ignoring capitals.`;
  }
  if (!Object.hasOwn(FIELD_MESSAGES, field)) return null;
  const messages = FIELD_MESSAGES[field];
  return Object.hasOwn(messages, code) ? messages[code] : null;
}

export const BREW_ERROR_ORDER: readonly string[] = [
  'REQUIRED',
  'TOO_LONG',
  'OUT_OF_RANGE',
  'INVALID',
  'FUTURE_DATE',
  'DUPLICATE',
  'METHOD_NOT_FOUND',
];

export function firstErrorCode(errors: ValidationErrors | null): string | null {
  if (errors === null) return null;
  return BREW_ERROR_ORDER.find((code) => Object.hasOwn(errors, code)) ?? null;
}

export function findMethodByName(
  name: string,
  methods: BrewMethod[],
  selfId: number | null,
): BrewMethod | undefined {
  const trimmed = name.trim();
  return methods.find(
    (m) => m.id !== selfId && m.name.localeCompare(trimmed, 'en', { sensitivity: 'base' }) === 0,
  );
}

export function checkMethodName(
  name: string,
  methods: BrewMethod[],
  selfId: number | null,
): { code: 'REQUIRED' | 'TOO_LONG' | 'DUPLICATE'; existing?: string } | null {
  const trimmed = name.trim();
  if (trimmed === '') return { code: 'REQUIRED' };
  if (trimmed.length > BREW_TEXT_LIMITS.methodName) return { code: 'TOO_LONG' };
  const clash = findMethodByName(trimmed, methods, selfId);
  return clash ? { code: 'DUPLICATE', existing: clash.name } : null;
}

export function methodNameMessage(
  code: string,
  existing: string | null,
  place: 'dialog' | 'form',
): string {
  switch (code) {
    case 'REQUIRED':
      return 'Enter a method name';
    case 'TOO_LONG':
      return `Method name can be at most ${BREW_TEXT_LIMITS.methodName} characters`;
    case 'DUPLICATE':
      return place === 'dialog'
        ? `“${existing}” already exists. Method names must be unique.`
        : `“${existing}” already exists.`;
    default:
      return 'Couldn’t save the method. Try again.';
  }
}

// R30, R31, R32: the one text for a failed method save, in the dialog or the brew form
export function methodSaveErrorMessage(
  error: unknown,
  typed: string,
  methods: BrewMethod[],
  selfId: number | null,
  place: 'dialog' | 'form',
): string {
  const parsed = parseApiError(error);
  const nameError =
    parsed.kind === 'fields' ? parsed.fields.find((e) => e.field === 'name') : undefined;
  if (!nameError) return methodNameMessage('NETWORK', null, place);
  const existing = findMethodByName(typed, methods, selfId)?.name ?? typed.trim();
  return methodNameMessage(nameError.code, existing, place);
}

export function fieldErrorMessage(
  field: string,
  errors: ValidationErrors | null,
  value?: string,
): string | null {
  const code = firstErrorCode(errors);
  return code === null ? null : brewFieldMessage(field, code, value);
}
