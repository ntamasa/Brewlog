import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { formatDate } from '../../core/format';
import { Brew, Roast } from '../../core/models';
import { BeanRating } from '../../shared/bean-rating/bean-rating';
import { MethodIcon } from '../../shared/method-icon/method-icon';

export type BrewDetailResult = 'edit' | 'delete';

const ROAST_LABELS: Record<Roast, string> = { LIGHT: 'Light', MEDIUM: 'Medium', DARK: 'Dark' };

@Component({
  selector: 'app-brew-detail-dialog',
  imports: [MatButtonModule, MatIconModule, BeanRating, MethodIcon],
  templateUrl: './brew-detail-dialog.html',
  styleUrl: './brew-detail-dialog.scss',
})
export class BrewDetailDialog {
  private readonly ref =
    inject<MatDialogRef<BrewDetailDialog, BrewDetailResult | undefined>>(MatDialogRef);
  protected readonly brew = inject<{ brew: Brew }>(MAT_DIALOG_DATA).brew;
  protected readonly roast = ROAST_LABELS[this.brew.roast];
  protected readonly date = formatDate(this.brew.brewDate);

  protected close(result?: BrewDetailResult): void {
    this.ref.close(result);
  }
}
