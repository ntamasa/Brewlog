import { Component, computed, inject, input, output } from '@angular/core';
import { Viewport } from '../../core/viewport';
import { pageItems } from './pagination-items';

@Component({
  selector: 'app-pagination',
  templateUrl: './pagination.html',
  styleUrl: './pagination.scss',
})
export class Pagination {
  page = input.required<number>();
  totalPages = input.required<number>();
  pageChange = output<number>();

  // below 768 px: ‹ "PAGE n OF m" › instead of the numbered buttons
  protected readonly phone = inject(Viewport).isPhone;
  protected readonly items = computed(() => pageItems(this.page(), this.totalPages()));
  protected readonly navLabel = computed(
    () => `Pages, page ${this.page()} of ${this.totalPages()}`,
  );
}
