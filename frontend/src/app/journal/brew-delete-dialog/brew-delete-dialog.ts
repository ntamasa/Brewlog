import { Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Brew } from '../../core/models';

@Component({
  selector: 'app-brew-delete-dialog',
  templateUrl: './brew-delete-dialog.html',
  styleUrl: './brew-delete-dialog.scss',
})
export class BrewDeleteDialog {
  protected readonly data = inject<{ brew: Brew }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef);
  readonly state = signal<'default' | 'deleting' | 'error'>('default');
}
