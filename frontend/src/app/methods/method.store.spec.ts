import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { MethodApi } from '../core/method-api';
import { BrewMethod } from '../core/models';
import { MethodStore } from './method.store';

function method(id: number, name: string, iconKey: string): BrewMethod {
  return { id, name, iconKey, predefined: true, protected: false, position: id, brewCount: 0 };
}

const SEVEN_METHODS: BrewMethod[] = [
  method(1, 'Espresso', 'espresso'),
  method(2, 'Pour Over', 'pour-over'),
  method(3, 'French Press', 'french-press'),
  method(4, 'AeroPress', 'aeropress'),
  method(5, 'Moka Pot', 'moka-pot'),
  method(6, 'Cold Brew', 'cold-brew'),
  method(99, 'Other', 'cup'),
];

describe('MethodStore.load', () => {
  let list: () => Observable<BrewMethod[]>;
  let store: InstanceType<typeof MethodStore>;

  function setUp(answer: () => Observable<BrewMethod[]>): void {
    list = vi.fn(answer);
    TestBed.configureTestingModule({ providers: [{ provide: MethodApi, useValue: { list } }] });
    store = TestBed.inject(MethodStore);
  }

  it('is ready with the loaded methods once the list arrives', () => {
    const answer = new Subject<BrewMethod[]>();
    setUp(() => answer);

    store.load();
    expect(store.status()).toBe('loading');

    answer.next(SEVEN_METHODS);
    expect(store.status()).toBe('ready');
    expect(store.methods()).toHaveLength(7);
  });

  it('is in error and keeps the methods it had when the request fails', () => {
    let answer: () => Observable<BrewMethod[]> = () => of(SEVEN_METHODS);
    setUp(() => answer());
    store.load();
    expect(store.status()).toBe('ready');

    answer = () => throwError(() => new HttpErrorResponse({ status: 0 }));
    store.load();

    expect(store.status()).toBe('error');
    expect(store.methods()).toEqual(SEVEN_METHODS);
  });

  describe('two loads overlap', () => {
    const OLD = SEVEN_METHODS;
    const NEW = SEVEN_METHODS.filter((m) => m.name !== 'Moka Pot');
    let answers: Subject<BrewMethod[]>[];

    beforeEach(() => {
      answers = [];
      setUp(() => {
        const answer = new Subject<BrewMethod[]>();
        answers.push(answer);
        return answer;
      });
    });

    it('takes the newer answer when it arrives first and ignores the older one', () => {
      store.load();
      store.load();

      answers[1].next(NEW);
      answers[0].next(OLD);

      expect(store.methods()).toEqual(NEW);
      expect(store.status()).toBe('ready');
    });

    it('waits for the newer answer when the older one arrives first', () => {
      store.load();
      store.load();

      answers[0].next(OLD);
      expect(store.status()).toBe('loading');
      expect(store.methods()).toEqual([]);

      answers[1].next(NEW);
      expect(store.methods()).toEqual(NEW);
    });

    it('counts a failed newer load as the answer: error, the old methods kept, a later load works', () => {
      store.load();
      answers[0].next(OLD);
      store.load();
      store.load();

      answers[2].error(new HttpErrorResponse({ status: 0 }));
      answers[1].next(NEW);

      expect(store.status()).toBe('error');
      expect(store.methods()).toEqual(OLD);

      store.load();
      answers[3].next(NEW);
      expect(store.methods()).toEqual(NEW);
      expect(store.status()).toBe('ready');
    });
  });
});

describe('MethodStore.add', () => {
  const CHEMEX: BrewMethod = {
    id: 8,
    name: 'Chemex',
    iconKey: 'cup',
    predefined: false,
    protected: false,
    position: null,
    brewCount: 0,
  };
  let create: (name: string) => Observable<BrewMethod>;
  let store: InstanceType<typeof MethodStore>;

  function setUp(answer: (name: string) => Observable<BrewMethod>): void {
    create = vi.fn(answer);
    TestBed.configureTestingModule({
      providers: [{ provide: MethodApi, useValue: { list: () => of([]), create } }],
    });
    store = TestBed.inject(MethodStore);
  }

  it('appends the created method to the list once the answer arrives', () => {
    setUp(() => of(CHEMEX));

    store.add('Chemex', 'add').subscribe();

    expect(store.methods()).toEqual([CHEMEX]);
  });

  it('is pending with the caller until the request answers, for add and for quick-add alike', () => {
    let answer = new Subject<BrewMethod>();
    setUp(() => answer);

    store.add('Chemex', 'add').subscribe();
    expect(store.pending()).toBe('add');
    answer.next(CHEMEX);
    answer.complete();
    expect(store.pending()).toBeNull();
    expect(store.methods()).toEqual([CHEMEX]);

    answer = new Subject<BrewMethod>();
    store.add('Chemex', 'quick-add').subscribe();
    expect(store.pending()).toBe('quick-add');
  });

  it('on failure leaves the list unchanged, passes the error on and is no longer pending', () => {
    setUp(() => throwError(() => new HttpErrorResponse({ status: 503 })));
    let failure: unknown;

    store.add('Chemex', 'add').subscribe({ error: (err) => (failure = err) });

    expect(failure).toBeInstanceOf(HttpErrorResponse);
    expect(store.methods()).toEqual([]);
    expect(store.pending()).toBeNull();
  });

  it('starts with nothing pending, and an add nobody subscribes to sends nothing', () => {
    setUp(() => of(CHEMEX));
    expect(store.pending()).toBeNull();

    store.add('Chemex', 'add');

    expect(store.pending()).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it('after an add during a load, ignores the older answer and loads once more', () => {
    const answers: Subject<BrewMethod[]>[] = [];
    const list = vi.fn(() => {
      const answer = new Subject<BrewMethod[]>();
      answers.push(answer);
      return answer;
    });
    create = vi.fn(() => of(CHEMEX));
    TestBed.configureTestingModule({
      providers: [{ provide: MethodApi, useValue: { list, create } }],
    });
    store = TestBed.inject(MethodStore);
    store.load();

    store.add('Chemex', 'add').subscribe();

    expect(store.methods()).toEqual([CHEMEX]);
    expect(list).toHaveBeenCalledTimes(2);
    expect(store.status()).toBe('loading');

    answers[0].next(SEVEN_METHODS);
    expect(store.methods()).toEqual([CHEMEX]);

    answers[1].next([...SEVEN_METHODS, CHEMEX]);
    expect(store.methods()).toEqual([...SEVEN_METHODS, CHEMEX]);
    expect(store.status()).toBe('ready');
  });

  it('a failed add during a load leaves the load as it is and loads nothing new', () => {
    const answers: Subject<BrewMethod[]>[] = [];
    const list = vi.fn(() => {
      const answer = new Subject<BrewMethod[]>();
      answers.push(answer);
      return answer;
    });
    create = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 503 })));
    TestBed.configureTestingModule({
      providers: [{ provide: MethodApi, useValue: { list, create } }],
    });
    store = TestBed.inject(MethodStore);
    store.load();

    store.add('Chemex', 'add').subscribe({ error: () => undefined });
    expect(list).toHaveBeenCalledTimes(1);

    answers[0].next(SEVEN_METHODS);
    expect(store.methods()).toEqual(SEVEN_METHODS);
  });

  it('does not load again when a method is added while the list is ready', () => {
    const list = vi.fn(() => of([] as BrewMethod[]));
    create = vi.fn(() => of(CHEMEX));
    TestBed.configureTestingModule({
      providers: [{ provide: MethodApi, useValue: { list, create } }],
    });
    store = TestBed.inject(MethodStore);
    store.load();

    store.add('Chemex', 'add').subscribe();

    expect(list).toHaveBeenCalledTimes(1);
    expect(store.methods()).toEqual([CHEMEX]);
  });
});

describe('MethodStore.rename', () => {
  const ESPRESSO: BrewMethod = {
    id: 1,
    name: 'Espresso',
    iconKey: 'espresso',
    predefined: true,
    protected: false,
    position: 1,
    brewCount: 0,
  };
  const CHEMEX: BrewMethod = {
    id: 8,
    name: 'Chemex',
    iconKey: 'cup',
    predefined: false,
    protected: false,
    position: null,
    brewCount: 0,
  };
  const RENAMED: BrewMethod = { ...CHEMEX, name: 'Chemex Classic' };
  let rename: (id: number, name: string) => Observable<BrewMethod>;
  let store: InstanceType<typeof MethodStore>;

  function setUp(answer: (id: number, name: string) => Observable<BrewMethod>): void {
    rename = vi.fn(answer);
    TestBed.configureTestingModule({
      providers: [{ provide: MethodApi, useValue: { list: () => of([ESPRESSO, CHEMEX]), rename } }],
    });
    store = TestBed.inject(MethodStore);
    store.load();
  }

  it('replaces the method in the list with the renamed one once the answer arrives', () => {
    setUp(() => of(RENAMED));

    store.rename(8, 'Chemex Classic', 'row-rename').subscribe();

    expect(store.methods()).toEqual([ESPRESSO, RENAMED]);
    expect(store.methods()).not.toContainEqual(CHEMEX);
  });

  it('is pending with the caller until the request answers, for row-rename and for step-rename alike', () => {
    let answer = new Subject<BrewMethod>();
    setUp(() => answer);

    store.rename(8, 'Chemex Classic', 'row-rename').subscribe();
    expect(store.pending()).toBe('row-rename');
    answer.next(RENAMED);
    answer.complete();
    expect(store.pending()).toBeNull();

    answer = new Subject<BrewMethod>();
    store.rename(8, 'Chemex Classic', 'step-rename').subscribe();
    expect(store.pending()).toBe('step-rename');
    answer.next(RENAMED);
    answer.complete();
    expect(store.pending()).toBeNull();
  });

  it('on failure leaves the list unchanged, passes the error on and is no longer pending', () => {
    setUp(() => throwError(() => new HttpErrorResponse({ status: 503 })));
    let failure: unknown;

    store.rename(8, 'Chemex Classic', 'row-rename').subscribe({ error: (err) => (failure = err) });

    expect(failure).toBeInstanceOf(HttpErrorResponse);
    expect(store.methods()).toEqual([ESPRESSO, CHEMEX]);
    expect(store.pending()).toBeNull();
  });

  it('starts with nothing pending, and a rename nobody subscribes to sends nothing', () => {
    setUp(() => of(RENAMED));
    expect(store.pending()).toBeNull();

    store.rename(8, 'Chemex Classic', 'row-rename');

    expect(store.pending()).toBeNull();
    expect(rename).not.toHaveBeenCalled();
  });

  it('after a rename during a load, ignores the older answer and loads once more', () => {
    const answers: Subject<BrewMethod[]>[] = [];
    const list = vi.fn(() => {
      const answer = new Subject<BrewMethod[]>();
      answers.push(answer);
      return answer;
    });
    rename = vi.fn(() => of(RENAMED));
    TestBed.configureTestingModule({
      providers: [{ provide: MethodApi, useValue: { list, rename } }],
    });
    store = TestBed.inject(MethodStore);
    store.load();
    answers[0].next([ESPRESSO, CHEMEX]);
    store.load();

    store.rename(8, 'Chemex Classic', 'row-rename').subscribe();

    expect(list).toHaveBeenCalledTimes(3);
    answers[1].next([ESPRESSO, CHEMEX]);
    expect(store.methods()).toEqual([ESPRESSO, RENAMED]);
  });

  it('does not load again when a method is renamed while the list is ready', () => {
    const list = vi.fn(() => of([ESPRESSO, CHEMEX]));
    rename = vi.fn(() => of(RENAMED));
    TestBed.configureTestingModule({
      providers: [{ provide: MethodApi, useValue: { list, rename } }],
    });
    store = TestBed.inject(MethodStore);
    store.load();

    store.rename(8, 'Chemex Classic', 'row-rename').subscribe();

    expect(list).toHaveBeenCalledTimes(1);
    expect(store.methods()).toEqual([ESPRESSO, RENAMED]);
  });
});
