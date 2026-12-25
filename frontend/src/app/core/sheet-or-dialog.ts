import { Injectable, Type, inject } from '@angular/core';
import {
  MAT_BOTTOM_SHEET_DATA,
  MatBottomSheet,
  MatBottomSheetRef,
} from '@angular/material/bottom-sheet';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { Viewport } from './viewport';

export interface SheetOrDialogRef<T, R> {
  componentInstance: T;
  afterClosed(): Observable<R | undefined>;
  backdropClick(): Observable<MouseEvent>;
  close(result?: R): void;
}

export interface SheetOrDialogConfig {
  data?: unknown;
  ariaLabel?: string;
  width: string;
  maxWidth?: string;
  maxHeight?: string;
  panelClass?: string;
  disableClose?: boolean;
  restoreFocus?: boolean;
  autoFocus?: string | false;
}

// a bottom sheet below 768 px, a dialog from 768 px
@Injectable({ providedIn: 'root' })
export class SheetOrDialog {
  private readonly viewport = inject(Viewport);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly dialog = inject(MatDialog);

  open<T, R>(component: Type<T>, config: SheetOrDialogConfig): SheetOrDialogRef<T, R> {
    const autoFocus = config.autoFocus ?? '[cdkFocusInitial]';
    const disableClose = config.disableClose ?? false;
    const restoreFocus = config.restoreFocus ?? true;
    if (this.viewport.isPhone()) {
      const ref = this.bottomSheet.open<T, unknown, R>(component, {
        data: config.data,
        ariaLabel: config.ariaLabel,
        autoFocus,
        disableClose,
        restoreFocus,
        panelClass: config.panelClass ? ['brewlog-sheet', config.panelClass] : ['brewlog-sheet'],
      });
      return {
        componentInstance: ref.instance,
        afterClosed: () => ref.afterDismissed(),
        backdropClick: () => ref.backdropClick(),
        close: (result) => ref.dismiss(result),
      };
    }
    const ref = this.dialog.open<T, unknown, R>(component, {
      data: config.data,
      ariaLabel: config.ariaLabel,
      width: config.width,
      maxWidth: config.maxWidth,
      maxHeight: config.maxHeight,
      autoFocus,
      disableClose,
      restoreFocus,
      panelClass: config.panelClass,
    });
    return {
      componentInstance: ref.componentInstance as T,
      afterClosed: () => ref.afterClosed(),
      backdropClick: () => ref.backdropClick(),
      close: (result) => ref.close(result),
    };
  }

  openOverSheet<T, R>(
    component: Type<T>,
    config: Omit<SheetOrDialogConfig, 'width' | 'maxWidth' | 'maxHeight'>,
  ): SheetOrDialogRef<T, R> {
    // always a MatDialog, so it can sit over an open bottom sheet (Material allows only one)
    const ref = this.dialog.open<T, unknown, R>(component, {
      data: config.data,
      ariaLabel: config.ariaLabel,
      width: '100vw',
      maxWidth: '100vw',
      maxHeight: '90vh',
      position: { bottom: '0' },
      autoFocus: config.autoFocus ?? '[cdkFocusInitial]',
      disableClose: config.disableClose ?? false,
      restoreFocus: config.restoreFocus ?? true,
      panelClass: 'brewlog-sheet-dialog',
    });
    return {
      componentInstance: ref.componentInstance as T,
      afterClosed: () => ref.afterClosed(),
      backdropClick: () => ref.backdropClick(),
      close: (result) => ref.close(result),
    };
  }
}

export function injectOverlayData<D>(): D {
  if (inject(MatBottomSheetRef, { optional: true })) return inject<D>(MAT_BOTTOM_SHEET_DATA);
  return inject<D>(MAT_DIALOG_DATA);
}

export function injectOverlayRef<R>(): {
  close(result?: R): void;
  disableClose: boolean | undefined;
} {
  const sheet = inject(MatBottomSheetRef, { optional: true }) as MatBottomSheetRef<
    unknown,
    R
  > | null;
  if (sheet) {
    return {
      close: (result) => sheet.dismiss(result),
      get disableClose() {
        return sheet.disableClose;
      },
      set disableClose(value: boolean | undefined) {
        sheet.disableClose = value;
      },
    };
  }
  const dialog = inject(MatDialogRef) as MatDialogRef<unknown, R>;
  return {
    close: (result) => dialog.close(result),
    get disableClose() {
      return dialog.disableClose;
    },
    set disableClose(value: boolean | undefined) {
      dialog.disableClose = value ?? false;
    },
  };
}
