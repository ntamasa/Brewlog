import { Injectable, Type, inject } from '@angular/core';
import {
  MAT_BOTTOM_SHEET_DATA,
  MatBottomSheet,
  MatBottomSheetRef,
} from '@angular/material/bottom-sheet';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogConfig,
  MatDialogRef,
} from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { PageScrollLock } from './page-scroll-lock';
import { Viewport } from './viewport';

export interface SheetOrDialogRef<T, R> {
  componentInstance: T;
  afterClosed(): Observable<R | undefined>;
  backdropClick(): Observable<MouseEvent>;
  close(result?: R): void;
}

type SharedConfig = Omit<SheetOrDialogConfig, 'width' | 'maxWidth' | 'maxHeight'>;

function openDefaults(config: SharedConfig) {
  return {
    autoFocus: config.autoFocus ?? '[cdkFocusInitial]',
    disableClose: config.disableClose ?? false,
    restoreFocus: config.restoreFocus ?? true,
  };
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
  private readonly pageScrollLock = inject(PageScrollLock);

  open<T, R>(component: Type<T>, config: SheetOrDialogConfig): SheetOrDialogRef<T, R> {
    if (this.viewport.isPhone()) {
      const ref = this.bottomSheet.open<T, unknown, R>(component, {
        data: config.data,
        ariaLabel: config.ariaLabel,
        ...openDefaults(config),
        ariaModal: true,
        backdropClass: 'brewlog-backdrop',
        scrollStrategy: this.pageScrollLock.strategy(),
        panelClass: config.panelClass ? ['brewlog-sheet', config.panelClass] : ['brewlog-sheet'],
      });
      return {
        componentInstance: ref.instance,
        afterClosed: () => ref.afterDismissed(),
        backdropClick: () => ref.backdropClick(),
        close: (result) => ref.dismiss(result),
      };
    }
    return this.openDialog<T, R>(component, config, {
      width: config.width,
      maxWidth: config.maxWidth,
      maxHeight: config.maxHeight,
      panelClass: config.panelClass,
    });
  }

  openOverSheet<T, R>(
    component: Type<T>,
    config: Omit<SheetOrDialogConfig, 'width' | 'maxWidth' | 'maxHeight'>,
  ): SheetOrDialogRef<T, R> {
    // always a MatDialog, so it can sit over an open bottom sheet (Material allows only one)
    return this.openDialog<T, R>(component, config, {
      width: '100vw',
      maxWidth: '100vw',
      maxHeight: '90vh',
      position: { bottom: '0' },
      ariaModal: true,
      backdropClass: 'brewlog-backdrop',
      panelClass: 'brewlog-sheet-dialog',
    });
  }

  private openDialog<T, R>(
    component: Type<T>,
    config: SharedConfig,
    extras: MatDialogConfig,
  ): SheetOrDialogRef<T, R> {
    const ref = this.dialog.open<T, unknown, R>(component, {
      data: config.data,
      ariaLabel: config.ariaLabel,
      ...openDefaults(config),
      ...extras,
      scrollStrategy: this.pageScrollLock.strategy(),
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
