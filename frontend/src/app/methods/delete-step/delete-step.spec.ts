import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { HarnessLoader } from '@angular/cdk/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatSelectHarness } from '@angular/material/select/testing';
import { vi } from 'vitest';
import { BREWLOG_FORM_FIELD_OPTIONS } from '../../core/form-field-options';
import { BrewMethod, MethodBrew } from '../../core/models';
import { DeleteStep } from './delete-step';

const OTHER: BrewMethod = {
  id: 7,
  name: 'Other',
  iconKey: 'other',
  predefined: true,
  protected: true,
  position: null,
  brewCount: 0,
};

const MOKA: BrewMethod = {
  id: 5,
  name: 'Moka Pot',
  iconKey: 'moka-pot',
  predefined: true,
  protected: false,
  position: 3,
  brewCount: 3,
};

const AEROPRESS: BrewMethod = {
  id: 4,
  name: 'AeroPress',
  iconKey: 'aeropress',
  predefined: true,
  protected: false,
  position: 4,
  brewCount: 0,
};

const ESPRESSO: BrewMethod = {
  id: 1,
  name: 'Espresso',
  iconKey: 'espresso',
  predefined: true,
  protected: false,
  position: 1,
  brewCount: 0,
};

const METHODS: BrewMethod[] = [MOKA, OTHER, ESPRESSO, AEROPRESS];

// newest first, as the list is loaded
const SUNDAY: MethodBrew = {
  id: 31,
  name: 'Sunday Moka',
  beanName: 'Santos',
  origin: 'Brazil',
  brewDate: '2026-11-01',
};

const KENYAN: MethodBrew = {
  id: 30,
  name: 'Kenyan Morning',
  beanName: 'AA Kiambu',
  origin: 'Kenya',
  brewDate: '2026-10-28',
};

const OLD: MethodBrew = {
  id: 29,
  name: 'Old Morning',
  beanName: 'Huila',
  origin: 'Colombia',
  brewDate: '2026-09-02',
};

describe('DeleteStep (R35, R60, R56, B14, B21, B23, B26, B30)', () => {
  let fixture: ComponentFixture<DeleteStep>;
  let loader: HarnessLoader;

  function render(
    options: {
      method?: BrewMethod;
      brews?: MethodBrew[];
      deleting?: boolean;
      error?: boolean;
    } = {},
  ): void {
    fixture = TestBed.createComponent(DeleteStep);
    fixture.componentRef.setInput('method', options.method ?? MOKA);
    fixture.componentRef.setInput('brews', options.brews ?? [SUNDAY, KENYAN, OLD]);
    fixture.componentRef.setInput('methods', METHODS);
    fixture.componentRef.setInput('deleting', options.deleting ?? false);
    fixture.componentRef.setInput('error', options.error ?? false);
    fixture.detectChanges();
    loader = TestbedHarnessEnvironment.loader(fixture);
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function buttonNamed(label: string): HTMLButtonElement {
    const button = Array.from(root().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent.trim() === label,
    );
    if (!button) {
      throw new Error(`no "${label}" button`);
    }
    return button;
  }

  function iconButton(label: string): HTMLButtonElement {
    const button = root().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    if (!button) {
      throw new Error(`no "${label}" icon button`);
    }
    return button;
  }

  function rows(): HTMLElement[] {
    return Array.from(root().querySelectorAll<HTMLElement>('li.rb-row'));
  }

  function summaryText(): string {
    return root().querySelector('.summary')?.textContent.trim() ?? '';
  }

  function ledeText(): string {
    return root().querySelector('.lede')?.textContent.trim() ?? '';
  }

  function rowSelector(brewName: string): string {
    return `[aria-label="Move “${brewName}” to"]`;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DeleteStep],
      providers: [
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: BREWLOG_FORM_FIELD_OPTIONS },
      ],
    });
  });

  describe('happy path', () => {
    it('shows the title, the count text, every row on Other, the summary "3 to Other" and no dot', async () => {
      render();

      expect(root().querySelector('h2')?.textContent.trim()).toBe('Delete “Moka Pot”?');
      expect(ledeText().startsWith('3 brews use this method.')).toBe(true);
      const selects = await loader.getAllHarnesses(MatSelectHarness);
      expect(selects).toHaveLength(4);
      for (const select of selects.slice(1)) {
        expect(await select.getValueText()).toBe('Other');
      }
      expect(summaryText()).toBe('3 to Other');
      expect(root().querySelectorAll('.dot')).toHaveLength(0);
    });

    it('emits confirm with the per-brew targets after the third row is set to AeroPress', async () => {
      render();
      const confirmed = vi.fn();
      fixture.componentInstance.confirm.subscribe(confirmed);

      const select = await loader.getHarness(
        MatSelectHarness.with({ selector: rowSelector('Old Morning') }),
      );
      await select.clickOptions({ text: 'AeroPress' });
      expect(summaryText()).toBe('2 to Other · 1 to AeroPress');
      expect(rows()[2].querySelector('.dot')).not.toBeNull();

      buttonNamed('Delete method').click();
      expect(confirmed).toHaveBeenCalledExactlyOnceWith([
        { brewId: 31, methodId: 7 },
        { brewId: 30, methodId: 7 },
        { brewId: 29, methodId: 4 },
      ]);
    });

    it('sets every row with Move all brews to, and a single row can change afterwards', async () => {
      render();

      const all = await loader.getHarness(MatSelectHarness.with({ selector: '#dl-all' }));
      await all.clickOptions({ text: 'Espresso' });
      expect(summaryText()).toBe('3 to Espresso');
      for (const select of (await loader.getAllHarnesses(MatSelectHarness)).slice(1)) {
        expect(await select.getValueText()).toBe('Espresso');
      }

      const first = await loader.getHarness(
        MatSelectHarness.with({ selector: rowSelector('Sunday Moka') }),
      );
      await first.clickOptions({ text: 'Other' });
      expect(summaryText()).toBe('2 to Espresso · 1 to Other');
    });

    it('uses the singular text and summary for 1 brew', () => {
      render({ brews: [SUNDAY] });

      expect(ledeText().startsWith('1 brew uses this method.')).toBe(true);
      expect(summaryText()).toBe('1 to Other');
    });

    it('with 2 loaded brews of a method with 3, shows 2 rows and confirms 2 entries', () => {
      render({ brews: [SUNDAY, KENYAN] });
      const confirmed = vi.fn();
      fixture.componentInstance.confirm.subscribe(confirmed);

      expect(rows()).toHaveLength(2);
      expect(ledeText()).toBe(
        '2 brews use this method. Choose where each one goes; any you leave on “Other” move there. Deleting the method can’t be undone.',
      );
      expect(summaryText()).toBe('2 to Other');

      buttonNamed('Delete method').click();
      expect(confirmed).toHaveBeenCalledExactlyOnceWith([
        { brewId: 31, methodId: 7 },
        { brewId: 30, methodId: 7 },
      ]);
    });

    it('lists each brew as loaded, with its name and its bean, origin and date line', () => {
      render({ brews: [SUNDAY, KENYAN] });

      const names = Array.from(root().querySelectorAll('.rb-info strong')).map((e) =>
        e.textContent.trim(),
      );
      const lines = Array.from(root().querySelectorAll('.rb-info span')).map((e) =>
        e.textContent.trim(),
      );
      expect(names).toEqual(['Sunday Moka', 'Kenyan Morning']);
      expect(lines).toEqual(['Santos · Brazil · 1 Nov 2026', 'AA Kiambu · Kenya · 28 Oct 2026']);
    });

    it('takes focus on the title on enter', async () => {
      render();
      await fixture.whenStable();

      expect(document.activeElement).toBe(root().querySelector('h2'));
    });
  });

  describe('negative', () => {
    it('lists the other methods A–Z with Other last, and not the deleted method itself', async () => {
      render();

      const select = await loader.getHarness(
        MatSelectHarness.with({ selector: rowSelector('Sunday Moka') }),
      );
      await select.open();
      const texts = await Promise.all((await select.getOptions()).map((o) => o.getText()));
      expect(texts).toEqual(['AeroPress', 'Espresso', 'Other']);
    });

    it('while deleting, shows a busy Deleting… button and disables every select', async () => {
      render({ deleting: true });

      const button = buttonNamed('Deleting…');
      expect(button.getAttribute('aria-busy')).toBe('true');
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.hasAttribute('disabled')).toBe(false);
      const spinners = root().querySelectorAll('button span.spinner[aria-hidden="true"]');
      expect(spinners).toHaveLength(1);
      for (const select of await loader.getAllHarnesses(MatSelectHarness)) {
        expect(await select.isDisabled()).toBe(true);
      }
    });

    it('shows the error banner with its title and body and keeps the chosen targets', async () => {
      render();
      const select = await loader.getHarness(
        MatSelectHarness.with({ selector: rowSelector('Old Morning') }),
      );
      await select.clickOptions({ text: 'AeroPress' });

      fixture.componentRef.setInput('error', true);
      fixture.detectChanges();

      const banner = root().querySelector('.banner-error');
      expect(banner?.querySelector('strong')?.textContent.trim()).toBe(
        'Couldn’t delete the method',
      );
      const body = banner?.querySelector('div');
      expect(body?.textContent.replace('Couldn’t delete the method', '').trim()).toBe(
        'Nothing was changed. Try again.',
      );
      expect(await select.getValueText()).toBe('AeroPress');
    });

    it('Keep method emits cancelled and never confirm', () => {
      render();
      const cancelled = vi.fn();
      const confirmed = vi.fn();
      fixture.componentInstance.cancelled.subscribe(cancelled);
      fixture.componentInstance.confirm.subscribe(confirmed);

      buttonNamed('Keep method').click();
      expect(cancelled).toHaveBeenCalledOnce();
      expect(confirmed).not.toHaveBeenCalled();
    });

    it('a click on Deleting… while deleting emits no confirm', () => {
      render({ deleting: true });
      const confirmed = vi.fn();
      fixture.componentInstance.confirm.subscribe(confirmed);

      buttonNamed('Deleting…').click();
      expect(confirmed).not.toHaveBeenCalled();
    });

    it('while deleting, Keep method, back and × are blocked and emit nothing, also on Escape', () => {
      render({ deleting: true });
      const cancelled = vi.fn();
      const closed = vi.fn();
      fixture.componentInstance.cancelled.subscribe(cancelled);
      fixture.componentInstance.closeDialog.subscribe(closed);

      for (const button of [
        buttonNamed('Keep method'),
        iconButton('Back to methods'),
        iconButton('Close'),
      ]) {
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.getAttribute('tabindex')).toBe('-1');
        expect(button.hasAttribute('aria-busy')).toBe(false);
        button.click();
      }
      root().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      expect(cancelled).not.toHaveBeenCalled();
      expect(closed).not.toHaveBeenCalled();
    });

    it('when not deleting, back emits cancelled and × emits closeDialog, and neither is blocked', () => {
      render();
      const cancelled = vi.fn();
      const closed = vi.fn();
      fixture.componentInstance.cancelled.subscribe(cancelled);
      fixture.componentInstance.closeDialog.subscribe(closed);

      for (const button of [
        buttonNamed('Keep method'),
        iconButton('Back to methods'),
        iconButton('Close'),
      ]) {
        expect(button.getAttribute('aria-disabled')).not.toBe('true');
      }
      iconButton('Back to methods').click();
      expect(cancelled).toHaveBeenCalledOnce();
      iconButton('Close').click();
      expect(closed).toHaveBeenCalledOnce();
    });
  });
});
