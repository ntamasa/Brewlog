import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { EMPTY, Observable, catchError, defer, finalize, pipe, switchMap, tap } from 'rxjs';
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
    // a new load cancels the one in flight, so an older answer never wins
    const load = rxMethod<void>(
      pipe(
        tap(() => patchState(store, { status: 'loading' })),
        switchMap(() =>
          api.list().pipe(
            tap((methods) => patchState(store, { methods, status: 'ready' })),
            catchError(() => {
              patchState(store, { status: 'error' });
              return EMPTY;
            }),
          ),
        ),
      ),
    );
    // a load that started before an add or rename doesn't know it: ask again
    const reloadIfLoading = (): void => {
      if (store.status() === 'loading') load();
    };

    return {
      load,
      add(name: string, from: 'add' | 'quick-add'): Observable<BrewMethod> {
        return defer(() => {
          patchState(store, { pending: from });
          return api.create(name);
        }).pipe(
          tap((method) => {
            patchState(store, { methods: [...store.methods(), method] });
            reloadIfLoading();
          }),
          finalize(() => patchState(store, { pending: null })),
        );
      },
      rename(id: number, name: string, from: 'row-rename' | 'step-rename'): Observable<BrewMethod> {
        return defer(() => {
          patchState(store, { pending: from });
          return api.rename(id, name);
        }).pipe(
          tap((renamed) => {
            patchState(store, {
              methods: store.methods().map((m) => (m.id === id ? renamed : m)),
            });
            reloadIfLoading();
          }),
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
