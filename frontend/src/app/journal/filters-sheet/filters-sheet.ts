import { Component } from '@angular/core';

export function minRatingLegend(minRating: number | null): string {
  throw new Error(`BREW-52: not implemented: minRatingLegend(${minRating})`);
}

@Component({
  selector: 'app-filters-sheet',
  templateUrl: './filters-sheet.html',
  styleUrl: './filters-sheet.scss',
})
export class FiltersSheet {}
