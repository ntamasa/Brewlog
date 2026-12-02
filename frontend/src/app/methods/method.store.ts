import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { Observable } from 'rxjs';
import { MethodApi } from '../core/method-api';
import { BrewMethod } from '../core/models';

export type MethodPending =
  | 'add'
  | 'quick-add'
  | 'row-rename'
  | 'step-rename'
  | 'inline-delete'
  | 'step-delete';

interface MethodState {
  methods: BrewMethod[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  pending: MethodPending | null;
}

export const MethodStore = signalStore(
  { providedIn: 'root' },
  withState<MethodState>({ methods: [], status: 'idle', pending: null }),
  withMethods((store) => {
    const api = inject(MethodApi);

    return {
      load(): void {
        patchState(store, { status: 'loading' });
        api.list().subscribe({
          next: (methods) => patchState(store, { methods, status: 'ready' }),
          error: () => patchState(store, { status: 'error' }),
        });
      },
      add(name: string, from: 'add' | 'quick-add'): Observable<BrewMethod> {
        throw new Error(`BREW-59: not implemented (${name}, ${from})`);
      },
    };
  }),
);
