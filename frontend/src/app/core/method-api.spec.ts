import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MethodApi } from './method-api';
import { BrewMethod, MethodBrew } from './models';

const AEROPRESS: BrewMethod = {
  id: 4,
  name: 'AeroPress',
  iconKey: 'aeropress',
  predefined: true,
  protected: false,
  position: 4,
  brewCount: 0,
};

describe('MethodApi.list', () => {
  let api: MethodApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(MethodApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends a GET to /api/methods and emits the methods', () => {
    let result: BrewMethod[] | undefined;
    api.list().subscribe((methods) => (result = methods));

    const req = http.expectOne('/api/methods');
    expect(req.request.method).toBe('GET');
    req.flush([AEROPRESS]);

    expect(result).toEqual([AEROPRESS]);
  });
});

describe('MethodApi.create', () => {
  let api: MethodApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(MethodApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends a POST to /api/methods with the name and emits the created method', () => {
    const CHEMEX: BrewMethod = {
      id: 8,
      name: 'Chemex',
      iconKey: 'cup',
      predefined: false,
      protected: false,
      position: null,
      brewCount: 0,
    };
    let result: BrewMethod | undefined;
    api.create('Chemex').subscribe((method) => (result = method));

    const req = http.expectOne('/api/methods');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Chemex' });
    req.flush(CHEMEX);

    expect(result).toEqual(CHEMEX);
  });
});

describe('MethodApi.rename', () => {
  let api: MethodApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(MethodApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends a PUT to /api/methods/{id} with the name and emits the renamed method', () => {
    const RENAMED: BrewMethod = {
      id: 8,
      name: 'Chemex Classic',
      iconKey: 'cup',
      predefined: false,
      protected: false,
      position: null,
      brewCount: 0,
    };
    let result: BrewMethod | undefined;
    api.rename(8, 'Chemex Classic').subscribe((method) => (result = method));

    const req = http.expectOne('/api/methods/8');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ name: 'Chemex Classic' });
    req.flush(RENAMED);

    expect(result).toEqual(RENAMED);
  });

  it('on a 400 with a DUPLICATE name error, errors and emits no method', () => {
    let result: BrewMethod | undefined;
    let failure: unknown;
    api.rename(8, 'espresso').subscribe({
      next: (method) => (result = method),
      error: (err) => (failure = err),
    });

    http
      .expectOne('/api/methods/8')
      .flush(
        { errors: [{ field: 'name', code: 'DUPLICATE' }] },
        { status: 400, statusText: 'Bad Request' },
      );

    expect(failure).toBeInstanceOf(HttpErrorResponse);
    expect((failure as HttpErrorResponse).status).toBe(400);
    expect(result).toBeUndefined();
  });
});

describe('MethodApi.brewsOf', () => {
  let api: MethodApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(MethodApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends a GET to /api/methods/{id}/brews and emits the brews of the method', () => {
    const BREW: MethodBrew = {
      id: 3,
      name: 'Morning pour',
      beanName: 'AA Kiambu',
      origin: 'Kenya',
      brewDate: '2026-10-01',
    };
    let result: MethodBrew[] | undefined;
    api.brewsOf(2).subscribe((brews) => (result = brews));

    const req = http.expectOne('/api/methods/2/brews');
    expect(req.request.method).toBe('GET');
    req.flush([BREW]);

    expect(result).toEqual([BREW]);
  });

  it('on a 503, errors and emits no brews', () => {
    let result: MethodBrew[] | undefined;
    let failure: unknown;
    api.brewsOf(2).subscribe({
      next: (brews) => (result = brews),
      error: (err) => (failure = err),
    });

    http
      .expectOne('/api/methods/2/brews')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });

    expect(failure).toBeInstanceOf(HttpErrorResponse);
    expect((failure as HttpErrorResponse).status).toBe(503);
    expect(result).toBeUndefined();
  });
});
