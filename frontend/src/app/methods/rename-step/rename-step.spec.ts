import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { BrewMethod, MethodBrew } from '../../core/models';
import { RenameStep } from './rename-step';

const POUR_OVER: BrewMethod = {
  id: 2,
  name: 'Pour Over',
  iconKey: 'pour-over',
  predefined: true,
  protected: false,
  position: 2,
  brewCount: 14,
};

const BREW: MethodBrew = {
  id: 3,
  name: 'Morning pour',
  beanName: 'AA Kiambu',
  origin: 'Kenya',
  brewDate: '2026-10-01',
};

describe('RenameStep (R33, R56)', () => {
  let fixture: ComponentFixture<RenameStep>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [RenameStep] });
    fixture = TestBed.createComponent(RenameStep);
    fixture.componentRef.setInput('method', POUR_OVER);
    fixture.componentRef.setInput('newName', 'Pour Over (V60)');
    fixture.componentRef.setInput('brews', [BREW]);
    fixture.componentRef.setInput('saving', false);
    fixture.componentRef.setInput('error', false);
    fixture.detectChanges();
  });

  function buttonNamed(label: string): HTMLButtonElement {
    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find((b) => b.textContent.trim() === label);
    if (!button) {
      throw new Error(`no "${label}" button`);
    }
    return button;
  }

  function closeX(): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Close"]',
    )!;
  }

  function back(): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Back to methods"]',
    )!;
  }

  it('with saving false, × emits closeDialog once and Escape on the host emits cancelled once and is prevented', () => {
    const cancelled = vi.fn();
    const closeDialog = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    fixture.componentInstance.closeDialog.subscribe(closeDialog);

    closeX().click();
    expect(closeDialog).toHaveBeenCalledTimes(1);

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    (fixture.nativeElement as HTMLElement).dispatchEvent(escape);
    expect(cancelled).toHaveBeenCalledTimes(1);
    expect(escape.defaultPrevented).toBe(true);
  });

  it('with saving true, clicks on Cancel, back and × emit neither cancelled nor closeDialog', () => {
    const cancelled = vi.fn();
    const closeDialog = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    fixture.componentInstance.closeDialog.subscribe(closeDialog);
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();

    buttonNamed('Cancel').click();
    back().click();
    closeX().click();

    expect(cancelled).not.toHaveBeenCalled();
    expect(closeDialog).not.toHaveBeenCalled();
  });

  it('with saving false, back and Cancel each emit cancelled once and never closeDialog', () => {
    const cancelled = vi.fn();
    const closeDialog = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    fixture.componentInstance.closeDialog.subscribe(closeDialog);

    back().click();
    expect(cancelled).toHaveBeenCalledTimes(1);

    buttonNamed('Cancel').click();
    expect(cancelled).toHaveBeenCalledTimes(2);

    expect(closeDialog).not.toHaveBeenCalled();
  });

  it('with saving true, Escape emits nothing but is still stopped and prevented', () => {
    const cancelled = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();
    const documentListener = vi.fn();
    document.addEventListener('keydown', documentListener);

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    (fixture.nativeElement as HTMLElement).dispatchEvent(escape);

    document.removeEventListener('keydown', documentListener);
    expect(cancelled).not.toHaveBeenCalled();
    expect(escape.defaultPrevented).toBe(true);
    expect(documentListener).not.toHaveBeenCalled();
  });
});
