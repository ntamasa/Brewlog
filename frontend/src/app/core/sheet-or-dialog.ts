import { Injectable, Type } from '@angular/core';
import { Observable } from 'rxjs';

export interface SheetOrDialogRef<T, R> {
  componentInstance: T;
  afterClosed(): Observable<R | undefined>;
  backdropClick(): Observable<MouseEvent>;
  close(result?: R): void;
}

export interface SheetOrDialogConfig {
  data?: unknown;
  width: string;
  maxWidth?: string;
  maxHeight?: string;
  panelClass?: string;
  disableClose?: boolean;
  restoreFocus?: boolean;
  autoFocus?: string | false;
}

@Injectable({ providedIn: 'root' })
export class SheetOrDialog {
  open<T, R>(component: Type<T>, config: SheetOrDialogConfig): SheetOrDialogRef<T, R> {
    void config;
    throw new Error(`BREW-218: not implemented: open(${component.name}, config)`);
  }
}

export function injectOverlayData<D>(): D {
  throw new Error('BREW-218: not implemented: injectOverlayData()');
}

export function injectOverlayRef<R>(): {
  close(result?: R): void;
  disableClose: boolean | undefined;
} {
  throw new Error('BREW-218: not implemented: injectOverlayRef()');
}
