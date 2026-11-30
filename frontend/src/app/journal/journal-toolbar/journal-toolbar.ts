import { Component, computed, input, output } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { methodsAz } from '../../core/format';
import { BrewMethod, BrewQuery, Roast, SortKey } from '../../core/models';

@Component({
  selector: 'app-journal-toolbar',
  imports: [MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule],
  templateUrl: './journal-toolbar.html',
  styleUrl: './journal-toolbar.scss',
})
export class JournalToolbar {
  query = input.required<BrewQuery>();
  searchChange = output<string>();
  sort = output<SortKey>();
  methods = input.required<BrewMethod[]>();
  filter = output<Partial<BrewQuery>>();
  openFilters = output<void>();

  protected readonly sortedMethods = computed(() => methodsAz(this.methods()));

  // the "All" and "Any" options have the value '', which means no filter (null)
  protected pickMethod(value: number | ''): void {
    this.filter.emit({ methodId: value === '' ? null : value });
  }

  protected pickRoast(value: Roast | ''): void {
    this.filter.emit({ roast: value === '' ? null : value });
  }

  protected pickMinRating(value: number | ''): void {
    this.filter.emit({ minRating: value === '' ? null : value });
  }
}
