import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { Observable, defer, finalize, tap } from 'rxjs';
import { MethodApi } from '../core/method-api';
import { BrewMethod, DeleteMethodResponse, Reassignment } from '../core/models';

export type MethodPending =
  'add' | 'quick-add' | 'row-rename' | 'step-rename' | 'inline-delete' | 'step-delete';

interface MethodState {
  methods: BrewMethod[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  pending: MethodPending | null;
}

export type MethodStatus = MethodState['status'];

export const MethodStore = signalStore(
  { providedIn: 'root' },
  withState<MethodState>({ methods: [], status: 'idle', pending: null }),
  withMethods((store) => {
    const api = inject(MethodApi);
    const load = (): void => {
      patchState(store, { status: 'loading' });
      api.list().subscribe({
        next: (methods) => patchState(store, { methods, status: 'ready' }),
        error: () => patchState(store, { status: 'error' }),
      });
    };

    return {
      load,
      add(name: string, from: 'add' | 'quick-add'): Observable<BrewMethod> {
        return defer(() => {
          patchState(store, { pending: from });
          return api.create(name);
        }).pipe(
          tap((method) => patchState(store, { methods: [...store.methods(), method] })),
          finalize(() => patchState(store, { pending: null })),
        );
      },
      rename(id: number, name: string, from: 'row-rename' | 'step-rename'): Observable<BrewMethod> {
        return defer(() => {
          patchState(store, { pending: from });
          return api.rename(id, name);
        }).pipe(
          tap((renamed) =>
            patchState(store, {
              methods: store.methods().map((m) => (m.id === id ? renamed : m)),
            }),
          ),
          finalize(() => patchState(store, { pending: null })),
        );
      },
      remove(
        id: number,
        reassignments: Reassignment[],
        from: 'inline-delete' | 'step-delete',
      ): Observable<DeleteMethodResponse> {
        return defer(() => {
          patchState(store, { pending: from });
          return api.delete(id, reassignments);
        }).pipe(
          tap(() => load()),
          finalize(() => patchState(store, { pending: null })),
        );
      },
    };
  }),
);
