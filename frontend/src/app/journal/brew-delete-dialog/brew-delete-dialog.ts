import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { parseApiError } from '../../core/api-error';
import { BrewApi } from '../../core/brew-api';
import { formatDate } from '../../core/format';
import { Brew, Roast } from '../../core/models';

export type BrewDeleteResult = 'deleted' | 'gone';

const ROAST_LABELS: Record<Roast, string> = { LIGHT: 'Light', MEDIUM: 'Medium', DARK: 'Dark' };

@Component({
  selector: 'app-brew-delete-dialog',
  imports: [MatButtonModule, MatDialogTitle, MatIconModule],
  templateUrl: './brew-delete-dialog.html',
  styleUrl: './brew-delete-dialog.scss',
})
export class BrewDeleteDialog {
  private readonly api = inject(BrewApi);
  private readonly ref =
    inject<MatDialogRef<BrewDeleteDialog, BrewDeleteResult | false>>(MatDialogRef);
  private readonly brew = inject<{ brew: Brew }>(MAT_DIALOG_DATA).brew;
  readonly state = signal<'default' | 'deleting' | 'error'>('default');
  protected readonly summary = `${this.brew.method.name} · ${ROAST_LABELS[this.brew.roast]} · ${formatDate(this.brew.brewDate)}`;
  protected readonly name = this.brew.name;
  protected readonly methodIcon = this.brew.method.iconKey;

  protected deleteBrew(): void {
    if (this.state() === 'deleting') return;
    this.state.set('deleting');
    this.ref.disableClose = true;
    this.api.delete(this.brew.id).subscribe({
      next: () => {
        this.ref.disableClose = false;
        this.ref.close('deleted');
      },
      error: (err: HttpErrorResponse) => {
        this.ref.disableClose = false;
        if (parseApiError(err).kind === 'notFound') {
          this.ref.close('gone');
          return;
        }
        this.state.set('error');
      },
    });
  }

  protected keep(): void {
    if (this.state() === 'deleting') return;
    this.ref.close(false);
  }
}
