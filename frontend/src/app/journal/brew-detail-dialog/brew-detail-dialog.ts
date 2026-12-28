import { Component, ElementRef, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { injectOverlayData, injectOverlayRef } from '../../core/sheet-or-dialog';
import { formatDate, ROAST_LABELS } from '../../core/format';
import { Brew } from '../../core/models';
import { BeanRating } from '../../shared/bean-rating/bean-rating';
import { MethodIcon } from '../../shared/method-icon/method-icon';

export type BrewDetailResult = 'edit' | 'delete';

@Component({
  selector: 'app-brew-detail-dialog',
  imports: [MatButtonModule, MatIconModule, BeanRating, MethodIcon],
  templateUrl: './brew-detail-dialog.html',
  styleUrl: './brew-detail-dialog.scss',
})
export class BrewDetailDialog {
  private readonly ref = injectOverlayRef<BrewDetailResult>();
  readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly brew = injectOverlayData<{ brew: Brew }>().brew;
  protected readonly roast = ROAST_LABELS[this.brew.roast];
  protected readonly date = formatDate(this.brew.brewDate);

  protected close(result?: BrewDetailResult): void {
    this.ref.close(result);
  }
}
