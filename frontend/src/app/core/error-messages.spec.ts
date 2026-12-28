import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  brewFieldMessage,
  checkMethodName,
  fieldErrorMessage,
  findMethodByName,
  firstErrorCode,
  methodNameMessage,
  methodSaveErrorMessage,
} from './error-messages';
import { BrewMethod } from './models';

const FUTURE = { matDatepickerMax: { max: new Date(2026, 10, 1), actual: new Date(2026, 10, 2) } };

const SEEDED: BrewMethod[] = [
  {
    id: 2,
    name: 'Pour Over',
    iconKey: 'pour-over',
    predefined: true,
    protected: false,
    position: 2,
    brewCount: 14,
  },
  {
    id: 7,
    name: 'Other',
    iconKey: 'cup',
    predefined: true,
    protected: true,
    position: 99,
    brewCount: 0,
  },
];

const CAFE: BrewMethod = {
  id: 12,
  name: 'Cafe',
  iconKey: 'cup',
  predefined: false,
  protected: false,
  position: null,
  brewCount: 0,
};

describe('findMethodByName', () => {
  it('finds a method by trimmed name, ignoring capitals, and leaves out the method with selfId', () => {
    expect(findMethodByName(' pour over ', SEEDED, null)).toBe(SEEDED[0]);
    expect(findMethodByName('OTHER', SEEDED, 2)).toBe(SEEDED[1]);
  });

  it('tells accents apart: "Café" is no clash with "Cafe"', () => {
    expect(findMethodByName('Café', [...SEEDED, CAFE], null)).toBeUndefined();
    expect(checkMethodName('Café', [...SEEDED, CAFE], null)).toBeNull();
  });

  it('tells accents apart the other way round too: "Cafe" is no clash with "Café"', () => {
    expect(findMethodByName('Cafe', [...SEEDED, { ...CAFE, name: 'Café' }], null)).toBeUndefined();
  });

  it('leaves out the method itself, so renaming it to its own name is no clash', () => {
    expect(findMethodByName('Pour Over', SEEDED, 2)).toBeUndefined();
  });

  it('finds nothing for a name no method has, for a prefix of one, and for blank input', () => {
    expect(findMethodByName('Chemex', SEEDED, null)).toBeUndefined();
    expect(findMethodByName('Pour Overs', SEEDED, null)).toBeUndefined();
    expect(findMethodByName('   ', SEEDED, null)).toBeUndefined();
    expect(findMethodByName('', [], null)).toBeUndefined();
  });
});

describe('checkMethodName', () => {
  it('accepts a trimmed name of up to 50 characters that no other method has', () => {
    expect(checkMethodName(' Chemex ', SEEDED, null)).toBeNull();
    expect(checkMethodName('a'.repeat(50), SEEDED, null)).toBeNull();
    expect(checkMethodName('Pour Over', SEEDED, 2)).toBeNull();
  });

  it('still ignores capitals, also on an accented letter', () => {
    expect(checkMethodName('CAFE', [...SEEDED, CAFE], null)).toEqual({
      code: 'DUPLICATE',
      existing: 'Cafe',
    });
    expect(checkMethodName('CAFÉ', [...SEEDED, { ...CAFE, name: 'Café' }], null)).toEqual({
      code: 'DUPLICATE',
      existing: 'Café',
    });
  });

  it('gives REQUIRED for blank input, TOO_LONG above 50 characters and DUPLICATE with the existing name', () => {
    expect(checkMethodName('   ', SEEDED, null)).toEqual({ code: 'REQUIRED' });
    expect(checkMethodName('a'.repeat(51), SEEDED, null)).toEqual({ code: 'TOO_LONG' });
    expect(checkMethodName('pour over', SEEDED, null)).toEqual({
      code: 'DUPLICATE',
      existing: 'Pour Over',
    });
  });
});

describe('methodNameMessage', () => {
  it('gives the exact text for each code, the duplicate one with the existing name, in the dialog and the form', () => {
    expect(methodNameMessage('REQUIRED', null, 'dialog')).toBe('Enter a method name');
    expect(methodNameMessage('TOO_LONG', null, 'dialog')).toBe(
      'Method name can be at most 50 characters',
    );
    expect(methodNameMessage('DUPLICATE', 'Pour Over', 'dialog')).toBe(
      '“Pour Over” already exists. Method names must be unique.',
    );
    expect(methodNameMessage('DUPLICATE', 'Pour Over', 'form')).toBe('“Pour Over” already exists.');
    expect(methodNameMessage('NETWORK', null, 'dialog')).toBe(
      'Couldn’t save the method. Try again.',
    );
  });
});

describe('error messages', () => {
  it('brewFieldMessage returns the exact text for each field and code, and fieldErrorMessage shows the duplicate name with its trimmed value', () => {
    expect(brewFieldMessage('name', 'REQUIRED')).toBe('Enter a brew name');
    expect(brewFieldMessage('name', 'TOO_LONG')).toBe('Brew name can be at most 100 characters');
    expect(brewFieldMessage('name', 'DUPLICATE', 'kenyan morning')).toBe(
      'You already have a brew called “kenyan morning”. Brew names must be unique, ignoring capitals.',
    );
    expect(brewFieldMessage('beanName', 'REQUIRED')).toBe('Enter a bean name');
    expect(brewFieldMessage('beanName', 'TOO_LONG')).toBe(
      'Bean name can be at most 100 characters',
    );
    expect(brewFieldMessage('origin', 'REQUIRED')).toBe('Enter where the beans are from');
    expect(brewFieldMessage('origin', 'TOO_LONG')).toBe('Origin can be at most 100 characters');
    expect(brewFieldMessage('methodId', 'REQUIRED')).toBe('Choose a brew method');
    expect(brewFieldMessage('methodId', 'METHOD_NOT_FOUND')).toBe(
      'This method no longer exists. Choose another one.',
    );
    expect(brewFieldMessage('roast', 'REQUIRED')).toBe('Choose a roast level');
    expect(brewFieldMessage('roast', 'INVALID')).toBe('Choose a roast level');
    expect(brewFieldMessage('rating', 'REQUIRED')).toBe('Choose a rating from 1 to 5 beans');
    expect(brewFieldMessage('rating', 'OUT_OF_RANGE')).toBe('Choose a rating from 1 to 5 beans');
    expect(brewFieldMessage('brewDate', 'REQUIRED')).toBe('Choose a date');
    expect(brewFieldMessage('brewDate', 'FUTURE_DATE')).toBe('The date can’t be in the future');
    expect(brewFieldMessage('notes', 'TOO_LONG')).toBe(
      'Tasting notes can be at most 2000 characters',
    );
    expect(fieldErrorMessage('name', { DUPLICATE: true }, 'kenyan morning')).toBe(
      'You already have a brew called “kenyan morning”. Brew names must be unique, ignoring capitals.',
    );
  });

  it('firstErrorCode skips Material datepicker keys whatever their order, so a future date reads FUTURE_DATE', () => {
    expect(firstErrorCode({ ...FUTURE, FUTURE_DATE: true })).toBe('FUTURE_DATE');
    expect(firstErrorCode({ FUTURE_DATE: true, ...FUTURE })).toBe('FUTURE_DATE');
    expect(fieldErrorMessage('brewDate', { ...FUTURE, FUTURE_DATE: true })).toBe(
      'The date can’t be in the future',
    );
  });

  it('firstErrorCode gives REQUIRED before TOO_LONG, and a parse error reads as an empty date', () => {
    const parse = { matDatepickerParse: { text: 'not a date' } };

    expect(firstErrorCode({ ...parse, REQUIRED: true })).toBe('REQUIRED');
    expect(fieldErrorMessage('brewDate', { ...parse, REQUIRED: true })).toBe('Choose a date');
    expect(firstErrorCode({ TOO_LONG: true, REQUIRED: true })).toBe('REQUIRED');
  });

  it('brewFieldMessage returns null for field and code pairs with no text, and never throws', () => {
    expect(brewFieldMessage('origin', 'DUPLICATE')).toBeNull();
    expect(brewFieldMessage('methodId', 'TOO_LONG')).toBeNull();
    expect(brewFieldMessage('brewDate', 'matDatepickerMax')).toBeNull();
    expect(brewFieldMessage('unknown', 'REQUIRED')).toBeNull();
  });

  it('firstErrorCode and fieldErrorMessage give nothing when only the datepicker max or no error is set', () => {
    expect(firstErrorCode(FUTURE)).toBeNull();
    expect(firstErrorCode({})).toBeNull();
    expect(firstErrorCode(null)).toBeNull();
    expect(fieldErrorMessage('brewDate', FUTURE)).toBeNull();
  });
});

describe('methodSaveErrorMessage', () => {
  const GENERIC = 'Couldn’t save the method. Try again.';
  const PLACES = ['dialog', 'form'] as const;

  function failed(status: number, body: unknown = null): HttpErrorResponse {
    return new HttpErrorResponse({ status, error: body });
  }

  function nameError(code: string): HttpErrorResponse {
    return failed(400, { errors: [{ field: 'name', code }] });
  }

  it('U1: gives the REQUIRED and TOO_LONG name texts in both places', () => {
    for (const place of PLACES) {
      expect(methodSaveErrorMessage(nameError('REQUIRED'), '', SEEDED, null, place)).toBe(
        'Enter a method name',
      );
      expect(
        methodSaveErrorMessage(nameError('TOO_LONG'), 'a'.repeat(51), SEEDED, null, place),
      ).toBe('Method name can be at most 50 characters');
    }
  });

  it('U2: gives the DUPLICATE text of the place, with the existing method name', () => {
    expect(
      methodSaveErrorMessage(nameError('DUPLICATE'), 'pour over', SEEDED, null, 'dialog'),
    ).toBe('“Pour Over” already exists. Method names must be unique.');
    expect(methodSaveErrorMessage(nameError('DUPLICATE'), 'pour over', SEEDED, null, 'form')).toBe(
      '“Pour Over” already exists.',
    );
    expect(methodSaveErrorMessage(nameError('DUPLICATE'), ' Chemex ', SEEDED, null, 'form')).toBe(
      '“Chemex” already exists.',
    );
  });

  it('U3: skips the method itself when it finds the duplicate, so the typed name is shown', () => {
    expect(methodSaveErrorMessage(nameError('DUPLICATE'), 'pour over', SEEDED, 2, 'dialog')).toBe(
      '“pour over” already exists. Method names must be unique.',
    );
  });

  it('U4: gives the generic text for a network error, a 503 and a plain Error, in both places', () => {
    for (const place of PLACES) {
      expect(methodSaveErrorMessage(failed(0), 'Chemex', SEEDED, null, place)).toBe(GENERIC);
      expect(methodSaveErrorMessage(failed(503), 'Chemex', SEEDED, null, place)).toBe(GENERIC);
      expect(methodSaveErrorMessage(new Error('x'), 'Chemex', SEEDED, null, place)).toBe(GENERIC);
    }
  });

  it('U5: gives the generic text for a 400 with no name error, in both places', () => {
    const bodies: unknown[] = [
      {},
      { errors: [] },
      { errors: [{ field: 'origin', code: 'TOO_LONG' }] },
      { errors: [{ field: 'name', code: 'INVALID' }] },
    ];
    for (const place of PLACES) {
      for (const body of bodies) {
        expect(methodSaveErrorMessage(failed(400, body), 'Chemex', SEEDED, null, place)).toBe(
          GENERIC,
        );
      }
    }
  });

  it('U6: gives the generic text for a 422 INVALID_BODY on name, in both places', () => {
    for (const place of PLACES) {
      expect(
        methodSaveErrorMessage(
          failed(422, { status: 422, code: 'INVALID_BODY', field: 'name' }),
          'Chemex',
          SEEDED,
          null,
          place,
        ),
      ).toBe(GENERIC);
    }
  });
});
