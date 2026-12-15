import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { BrewMethod, MethodBrew, Reassignment } from './models';

@Injectable({ providedIn: 'root' })
export class MethodApi {
  private readonly http = inject(HttpClient);

  list(): Observable<BrewMethod[]> {
    return this.http.get<BrewMethod[]>('/api/methods');
  }

  create(name: string): Observable<BrewMethod> {
    return this.http.post<BrewMethod>('/api/methods', { name });
  }

  rename(id: number, name: string): Observable<BrewMethod> {
    return this.http.put<BrewMethod>(`/api/methods/${id}`, { name });
  }

  brewsOf(id: number): Observable<MethodBrew[]> {
    return this.http.get<MethodBrew[]>(`/api/methods/${id}/brews`);
  }

  delete(id: number, reassignments: Reassignment[]): Observable<{ reassignedBrewCount: number }> {
    return this.http.post<{ reassignedBrewCount: number }>(`/api/methods/${id}/delete`, {
      reassignments,
    });
  }
}
