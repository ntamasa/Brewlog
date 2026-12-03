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
});
