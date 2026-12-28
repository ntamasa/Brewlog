import {
  Component,
  ComponentRef,
  DestroyRef,
  ElementRef,
  EnvironmentInjector,
  Injector,
  OnInit,
  ViewContainerRef,
  afterNextRender,
  computed,
  createComponent,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from '@angular/router';
import { MatBottomSheet, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { filter, switchMap, take } from 'rxjs';
import { BrewForm } from '../../brew-form/brew-form';
import { brewCount } from '../../core/format';
import { ScrollPlaces } from '../../core/scroll-places';
import { Brew, BrewQuery } from '../../core/models';
import { Toaster } from '../../core/toast';
import { MethodStore } from '../../methods/method.store';
import { MethodsDialog } from '../../methods/methods-dialog/methods-dialog';
import { OVERLAY_HANDLE, OverlayOutlet } from '../../core/overlay-outlet';
import { PageScrollLock } from '../../core/page-scroll-lock';
import { SheetOrDialog, SheetOrDialogRef } from '../../core/sheet-or-dialog';
import { Viewport } from '../../core/viewport';
import { BrewCard } from '../brew-card/brew-card';
import { BrewDeleteDialog, BrewDeleteResult } from '../brew-delete-dialog/brew-delete-dialog';
import { BrewDetailDialog, BrewDetailResult } from '../brew-detail-dialog/brew-detail-dialog';
import { FilterChips } from '../filter-chips/filter-chips';
import { FiltersSheet } from '../filters-sheet/filters-sheet';
import { JournalToolbar } from '../journal-toolbar/journal-toolbar';
import { FilterKey, queryFromParams, queryToParams, sanitizeQuery } from '../journal-query';
import { JournalStore } from '../journal.store';
import { Pagination } from '../pagination/pagination';

const PAGE_SIZE = 12;

// where focus goes when the brew form (R53) or the delete dialog (R55) closes
type FocusReturn =
  | { kind: 'create'; opener: HTMLElement }
  | { kind: 'edit'; brewId: number; via: 'menu' | 'detail' }
  | { kind: 'delete'; brewId: number; via: 'menu' | 'detail' };

@Component({
  selector: 'app-journal-page',
  host: { '(document:keydown.escape)': 'onBodyEscape($event)' },
  providers: [ScrollPlaces],
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatSidenavModule,
    BrewCard,
    Pagination,
    JournalToolbar,
    FilterChips,
  ],
  templateUrl: './journal-page.html',
  styleUrl: './journal-page.scss',
})
export class JournalPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toaster = inject(Toaster);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly environmentInjector = inject(EnvironmentInjector);
  // the brew form is created here and its live view is shown in the drawer (Overlay hosting)
  private formRef: ComponentRef<BrewForm> | null = null;
  private formSheet: MatBottomSheetRef<OverlayOutlet> | null = null;
  private formEscOff: (() => void) | null = null;
  // the methods dialog, hosted the same way (Overlay hosting)
  private methodsRef: ComponentRef<MethodsDialog> | null = null;
  private methodsFrom: 'header' | 'form' = 'header';
  private methodsHost: SheetOrDialogRef<OverlayOutlet, void> | null = null;
  private methodsEscOff: (() => void) | null = null;
  private readonly sheetOrDialog = inject(SheetOrDialog);
  private readonly viewport = inject(Viewport);
  private readonly scrollPlaces = inject(ScrollPlaces);
  private readonly pageScrollLock = inject(PageScrollLock);
  // the drawer has no CDK overlay, so the page block of the form drawer is held here (Page scroll block)
  private readonly drawerLock = this.pageScrollLock.strategy();
  private readonly formSlot = viewChild.required('formSlot', { read: ViewContainerRef });
  private focusReturn: FocusReturn | null = null;
  // the form's close animation is running: a new form may replace it
  private formClosing = false;
  private readonly focusPending = signal(false);
  // R72: where the focus goes once the list has answered, if it is on no element then
  private readonly listFocus = signal<'card' | 'heading' | null>(null);
  private readonly cards = viewChildren(BrewCard);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly gridTop = viewChild<ElementRef<HTMLElement>>('gridTop');
  private readonly chips = viewChild(FilterChips);
  private readonly tryAgain = viewChild('tryAgain', { read: ElementRef });
  // the counterparts of the create form's opener and of the methods' opener, one per width (R66)
  private readonly addBrew = viewChild.required('addBrew', { read: ElementRef });
  private readonly fab = viewChild.required('fab', { read: ElementRef });
  private readonly methodsText = viewChild.required('methodsText', { read: ElementRef });
  private readonly methodsIcon = viewChild.required('methodsIcon', { read: ElementRef });
  // the overlays a width crossing moved: each is reset when it opens (Re-host on crossing)
  private formMoved = false;
  private methodsMoved = false;
  private detailMoved = false;
  private detail: { ref: SheetOrDialogRef<BrewDetailDialog, BrewDetailResult>; brew: Brew } | null =
    null;
  private filtersRef: MatBottomSheetRef<FiltersSheet> | null = null;
  private readonly urlReady = signal(false);
  private readonly destroyRef = inject(DestroyRef);
  // a container that closes with the page (tests, navigation) must not schedule focus after it
  private destroyed = false;
  protected readonly store = inject(JournalStore);
  protected readonly methodStore = inject(MethodStore);
  protected readonly sidenav = viewChild.required(MatSidenav);
  protected readonly skeletonCards: readonly number[] = [1, 2, 3, 4, 5, 6];

  protected readonly countText = computed(() =>
    this.store.isFiltered()
      ? this.store.matchingCount() + ' of ' + brewCount(this.store.totalCount())
      : brewCount(this.store.totalCount()),
  );
  protected readonly isEmpty = computed(
    () => this.store.status() === 'ready' && this.store.totalCount() === 0,
  );
  protected readonly footerText = computed(() => {
    const first = (this.store.page() - 1) * PAGE_SIZE + 1;
    const last = first + this.store.items().length - 1;
    return `Showing ${first}–${last} of ${this.store.matchingCount()}`;
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      // Back with the drawer open destroys the page without closing the drawer
      this.drawerLock.disable();
    });
    // the only writer of the URL: a change replaces the entry only when the store says so (B29)
    effect(() => {
      if (!this.urlReady()) return;
      const params = queryToParams(this.store.query());
      const replaceUrl = this.store.urlReplace();
      if (sameParams(this.route.snapshot.queryParams, params)) return;
      void this.router.navigate([], {
        queryParams: params,
        // the router must not scroll to the top: the page keeps its place, or paging scrolls it (R8)
        scroll: 'manual',
        ...(replaceUrl ? { replaceUrl: true } : {}),
      });
    });
    // R71, B35: every freshly loaded methods list drops a filter on a method it doesn't have
    effect(() => {
      if (!this.urlReady() || this.methodStore.status() !== 'ready') return;
      const { query, dropped } = sanitizeQuery(this.store.query(), this.methodStore.methods());
      if (dropped.length === 0) return;
      untracked(() => this.store.setQuery({ ...query, page: 1 }, { replaceUrl: true }));
    });
    // a close without saving focuses at once; a save waits until the reloaded list is in
    effect(() => {
      if (this.focusPending() && this.store.status() !== 'loading') {
        this.focusPending.set(false);
        afterNextRender(() => this.returnFocus(), { injector: this.injector });
      }
    });
    // R72: paging, "Try again" and an empty journal remove the focused control; the focus moves
    // once the list has answered
    effect(() => {
      const target = this.listFocus();
      if (target === null || this.store.status() === 'loading') return;
      this.listFocus.set(null);
      afterNextRender(() => this.focusList(target), { injector: this.injector });
    });
    // a crossing of 768 px moves the open form and methods into the other container (R66, B33)
    let firstRun = true;
    effect(() => {
      this.viewport.isPhone(); // the effect runs again on every change
      if (firstRun) {
        firstRun = false;
        return;
      }
      untracked(() => this.rehost());
    });
    // "Filter & sort" closes only when the full toolbar appears, at 1120 px (R66, B33)
    effect(() => {
      if (!this.viewport.isDesktop()) return;
      untracked(() => {
        if (!this.filtersRef) return;
        this.filtersRef.dismiss();
        afterNextRender(() => document.querySelector<HTMLElement>('#q')?.focus(), {
          injector: this.injector,
        });
      });
    });
  }

  ngOnInit(): void {
    this.store.markLoading();
    this.methodStore.load();
    // the list waits for the methods, so a URL with an unknown method is cleaned before it loads
    toObservable(this.methodStore.status, { injector: this.injector })
      .pipe(
        filter((status) => status === 'ready' || status === 'error'),
        take(1),
        switchMap(() => this.route.queryParamMap),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((map) => this.applyUrlQuery(map));
  }

  private applyUrlQuery(map: ParamMap): void {
    let query = queryFromParams(map).query;
    if (this.methodStore.status() === 'ready') {
      query = sanitizeQuery(query, this.methodStore.methods()).query;
    }
    // the first query always loads, also when it equals an earlier visit's; later ones
    // (Back, Forward, links, our own URL writes) only when the query really changed
    if (this.urlReady() && sameQuery(query, this.store.query())) {
      // the list is already the right one; only the URL can still hold a param it doesn't have (R71)
      if (!sameParams(this.route.snapshot.queryParams, queryToParams(query))) {
        this.store.urlCorrected();
      }
      return;
    }
    this.store.setQuery(query, { replaceUrl: true });
    this.urlReady.set(true);
  }

  protected openCreate(event: Event): void {
    this.openForm({ kind: 'create', opener: event.currentTarget as HTMLElement }, null);
  }

  protected openEdit(brew: Brew, via: 'menu' | 'detail'): void {
    this.openForm({ kind: 'edit', brewId: brew.id, via }, brew);
  }

  // one form at a time: nothing happens while one opens or is open; one that is closing goes first
  private openForm(focusReturn: FocusReturn, brew: Brew | null): void {
    if (this.formRef && !this.formClosing) return;
    this.dropForm();
    if (this.methodStore.status() === 'idle') this.methodStore.load();
    this.focusReturn = focusReturn;
    this.formMoved = false;
    this.createForm(brew ? 'edit' : 'create', brew);
    this.hostForm(false);
  }

  private dropForm(): void {
    this.formSlot().detach();
    this.formRef?.destroy();
    this.formRef = null;
    this.formSheet = null;
    this.formClosing = false;
  }

  private createForm(mode: 'create' | 'edit', brew: Brew | null): void {
    this.formRef = createComponent(BrewForm, {
      environmentInjector: this.environmentInjector,
      elementInjector: this.injector,
    });
    this.formRef.setInput('mode', mode);
    this.formRef.setInput('brew', brew);
    const form = this.formRef.instance;
    form.saved.subscribe((saved) => this.onSaved(saved));
    form.closed.subscribe(() => this.onFormClosed());
    form.stale.subscribe(() => this.onStale());
    form.manageMethods.subscribe(() => this.openMethods());
  }

  // below 768 px the form's live view goes into a bottom sheet, from 768 px into the drawer
  private hostForm(rehost: boolean): void {
    const ref = this.formRef;
    if (!ref) return;
    if (this.viewport.isPhone()) {
      const sheet = this.bottomSheet.open(OverlayOutlet, {
        data: { view: ref.hostView },
        ariaLabel: ref.instance.mode() === 'edit' ? 'Edit brew' : 'Log a brew',
        ariaModal: true,
        backdropClass: 'brewlog-backdrop',
        autoFocus: rehost ? false : '[cdkFocusInitial]',
        disableClose: true,
        restoreFocus: false,
        scrollStrategy: this.pageScrollLock.strategy(),
        panelClass: ['brewlog-sheet', 'brew-form-sheet'],
      });
      this.formSheet = sheet;
      sheet.backdropClick().subscribe(() => ref.instance.requestClose());
      // closeForm() and Back/Forward both end here; a sheet that is no longer current does nothing
      sheet.afterDismissed().subscribe(() => {
        if (sheet === this.formSheet) this.formClosed();
      });
      this.formEscOff = this.listenContainerEscape(ref, 'form');
      return;
    }
    this.formSlot().insert(ref.hostView);
    this.sidenav().autoFocus = rehost ? false : '[cdkFocusInitial]';
    this.drawerLock.enable();
    void this.sidenav().open();
  }

  protected onFormClosed(): void {
    this.closeForm();
  }

  protected onSaved(brew: Brew): void {
    this.toaster.show(`“${brew.name}” saved to your journal`);
    this.store.highlight(brew.id);
    this.store.reload();
    this.closeForm();
  }

  protected openDelete(brew: Brew, via: 'menu' | 'detail'): void {
    this.focusReturn = { kind: 'delete', brewId: brew.id, via };
    this.dialog
      .open<BrewDeleteDialog, { brew: Brew }, BrewDeleteResult | false>(BrewDeleteDialog, {
        data: { brew },
        width: '480px',
        maxHeight: 'calc(100vh - 2 * var(--spacing-xl))',
        autoFocus: '[cdkFocusInitial]',
        role: 'alertdialog',
        ariaModal: true,
        ariaDescribedBy: 'del-desc',
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === 'deleted') {
          this.toaster.show('Brew deleted');
        } else if (result === 'gone') {
          this.toaster.show('This brew no longer exists', 'alert');
        } else {
          // Keep, Esc, backdrop (also after a failed delete): no reload, focus back on the card (R55)
          this.focusPending.set(true);
          return;
        }
        this.store.reloadAfterDelete();
        // the heading gets focus once the reloaded list is in (R55), not the card's menu
        this.focusReturn = null;
        this.focusPending.set(true);
      });
  }

  // the brew-gone state: the brew is no longer there to return focus to
  protected onStale(): void {
    this.focusReturn = null;
    this.store.reload();
  }

  private closeForm(): void {
    const ref = this.formRef;
    if (!ref || this.formClosing) return;
    this.formClosing = true;
    const sheet = this.formSheet;
    if (sheet) {
      this.discardFormSheet(sheet); // hostForm()'s afterDismissed() handler does the rest
      return;
    }
    // MatDrawer.close() also resolves when a reopen emits "open", so the form is checked, not the promise
    this.drawerLock.disable();
    void this.sidenav()
      .close()
      .then(() => {
        // a crossing that interrupted this close has re-hosted the form: it stays
        if (ref === this.formRef && this.formClosing) this.formClosed();
      });
  }

  // the only place with the release order of the form sheet. It doesn't touch formSheet:
  // closeForm() leaves it set, so afterDismissed() still calls formClosed()
  private discardFormSheet(sheet: MatBottomSheetRef<OverlayOutlet>): void {
    this.formEscOff?.(); // before release(): the listener sits on this sheet's container
    this.formEscOff = null;
    sheet.instance.release(); // first, or the closing sheet destroys the form's view
    sheet.dismiss();
  }

  // the only place with the release order of the methods' container. closed: it closed itself
  // (Back, Forward), so Material has already destroyed the view
  private discardMethodsHost(closed = false): void {
    const host = this.methodsHost;
    if (!host) return;
    this.methodsHost = null; // no longer current: its afterClosed() does nothing
    this.methodsEscOff?.(); // before release(): the listener sits on the old container
    this.methodsEscOff = null;
    if (closed) return;
    host.componentInstance.release(); // first, or the closing container destroys the view
    host.close();
  }

  private formClosed(): void {
    this.dropForm();
    this.focusPending.set(true);
  }

  // Esc on the container itself (no focused control inside it) reaches the container's handler
  protected onContainerEscape(event: Event, overlay: 'form' | 'methods'): void {
    if (event.target !== event.currentTarget) return;
    if (overlay === 'form') this.formRef?.instance.requestClose();
    else this.methodsRef?.instance.onEscape(event);
  }

  // R67: Esc with focus on <body>. CDK's listener on <body> runs first: a select panel, menu or
  // other overlay that handled the Esc has called preventDefault(), so it is not handled twice.
  protected onBodyEscape(event: Event): void {
    if (event.target !== document.body || event.defaultPrevented) return;
    if (this.methodsRef !== null) this.methodsRef.instance.onEscape(event);
    else this.formRef?.instance.requestClose();
  }

  private returnFocus(): void {
    const target = this.focusReturn;
    this.focusReturn = null;
    if (target?.kind === 'create') {
      const opener = this.formMoved ? this.counterpart(target.opener) : target.opener;
      if (opener.isConnected) {
        opener.focus();
      } else {
        this.heading().nativeElement.focus();
      }
      return;
    }
    if (target?.kind === 'edit' || target?.kind === 'delete') {
      this.focusCard(target.brewId, target.via);
      return;
    }
    this.heading().nativeElement.focus();
  }

  // the brew's card, its ⋮ or its name, or the heading when the card is gone (R53, R55, R66)
  private focusCard(brewId: number, via: 'menu' | 'detail'): void {
    const card = this.cards().find((c) => c.brew().id === brewId);
    if (!card) this.heading().nativeElement.focus();
    else if (via === 'menu') card.focusMenu();
    else card.focusName();
  }

  // after a move, the header or FAB button of the new width stands in for the one that opened the form
  private counterpart(opener: HTMLElement): HTMLElement {
    const addBrew = this.addBrew().nativeElement;
    const fab = this.fab().nativeElement;
    if (opener !== addBrew && opener !== fab) return opener;
    return this.viewport.isPhone() ? fab : addBrew;
  }

  protected openDetail(brew: Brew, rehost = false): void {
    if (!rehost) this.detailMoved = false;
    // a moved detail gets no initial focus and no focus return: rehost() puts the focus back
    const moved = rehost ? ({ autoFocus: false, restoreFocus: false } as const) : {};
    const ref = this.sheetOrDialog.open<BrewDetailDialog, BrewDetailResult | undefined>(
      BrewDetailDialog,
      {
        data: { brew },
        ariaLabel: brew.name,
        width: '640px',
        maxWidth: '100vw',
        maxHeight: 'calc(100vh - 2 * var(--spacing-xl))',
        panelClass: 'brew-detail-panel',
        ...moved,
      },
    );
    this.detail = { ref, brew };
    ref.afterClosed().subscribe((result) => {
      if (ref !== this.detail?.ref) return; // closed by a move: it runs no effect
      this.detail = null;
      if (result === 'edit') {
        this.openEdit(brew, 'detail');
      } else if (result === 'delete') {
        this.openDelete(brew, 'detail');
      } else if (this.detailMoved && !this.destroyed) {
        // the card's name, or the heading when a search has taken the card away
        afterNextRender(() => this.focusCard(brew.id, 'detail'), { injector: this.injector });
      }
    });
  }

  protected onPageChange(page: number): void {
    this.store.setPage(page);
    this.listFocus.set('card');
    const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth';
    this.gridTop()?.nativeElement.scrollIntoView({ block: 'start', behavior });
  }

  // R72: the used × or button is gone, so the focus moves at once, without waiting for the list.
  // An empty journal then removes the chips too: listFocus catches the focus once the list answers
  protected onRemoveFilter(key: FilterKey): void {
    this.store.removeFilter(key); // first: the status is 'loading' when the effect runs
    this.listFocus.set('heading');
    afterNextRender(
      () => {
        if (!this.chips()?.focusAfter(key)) this.heading().nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  protected onTryAgain(): void {
    this.store.reload(); // first: the status is 'loading' when the effect runs
    this.listFocus.set('heading');
  }

  // the user has moved the focus while the list loaded: it stays there
  private focusList(target: 'card' | 'heading'): void {
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const card = this.cards().at(0);
    if (this.store.status() === 'error') this.tryAgain()?.nativeElement.focus();
    else if (target === 'card' && card) card.focusName({ preventScroll: true });
    else this.heading().nativeElement.focus();
  }

  protected onClearFilters(): void {
    this.store.clearFilters();
    this.heading().nativeElement.focus();
  }

  protected openMethods(): void {
    if (this.methodsRef) return;
    // a form that is closing counts as closed: the methods never go over it
    if (this.formClosing) this.dropForm();
    this.methodsRef = createComponent(MethodsDialog, {
      environmentInjector: this.environmentInjector,
      elementInjector: Injector.create({
        providers: [{ provide: OVERLAY_HANDLE, useValue: { close: () => this.closeMethods() } }],
        parent: this.injector,
      }),
    });
    this.methodsFrom = this.formRef ? 'form' : 'header';
    this.methodsMoved = false;
    this.hostMethods(false);
  }

  private hostMethods(rehost: boolean): void {
    const ref = this.methodsRef;
    if (!ref) return;
    // a moved container gets no initial focus and no focus return: rehost() puts the focus back
    const moved = rehost ? ({ autoFocus: false, restoreFocus: false } as const) : {};
    // below 768 px over an open form sheet: a sheet-styled dialog, as Material allows one sheet
    const host =
      this.viewport.isPhone() && this.formRef !== null
        ? this.sheetOrDialog.openOverSheet<OverlayOutlet, void>(OverlayOutlet, {
            data: { view: ref.hostView },
            ariaLabel: 'Brew methods',
            disableClose: true,
            ...moved,
          })
        : this.sheetOrDialog.open<OverlayOutlet, void>(OverlayOutlet, {
            data: { view: ref.hostView },
            ariaLabel: 'Brew methods',
            width: '560px',
            maxHeight: 'calc(100vh - 2 * var(--spacing-xl))',
            disableClose: true,
            ...moved,
          });
    this.methodsHost = host;
    host.backdropClick().subscribe(() => ref.instance.requestClose());
    this.methodsEscOff = this.listenContainerEscape(ref, 'methods');
    host.afterClosed().subscribe(() => {
      if (host === this.methodsHost) this.closeMethods(true);
    });
  }

  // closed: the container closed itself (Back, Forward), so Material has destroyed the view
  private closeMethods(closed = false): void {
    const ref = this.methodsRef;
    if (!ref || !this.methodsHost) return;
    const from = this.methodsFrom;
    // Material takes the focus back into the container on a backdrop click, so not before it has closed
    if (this.methodsMoved && !closed) {
      this.methodsHost.afterClosed().subscribe(() => this.focusAfterMethodsMoved(from));
    }
    this.discardMethodsHost(closed);
    this.methodStore.load();
    this.store.reload();
    this.formRef?.instance.methodsDeleted(ref.instance.deletedIds());
    ref.destroy();
    this.methodsRef = null;
    // Back and Forward have already closed the container: its focus return is now
    if (this.methodsMoved && closed) this.focusAfterMethodsMoved(from);
  }

  // R66: the methods that were moved go back to their opener's counterpart, or to the form's method select
  private focusAfterMethodsMoved(from: 'header' | 'form'): void {
    if (this.destroyed) return;
    afterNextRender(
      () => {
        // the user has moved the focus to another control by now: it stays there
        const active = document.activeElement;
        if (active && active !== document.body) return;
        if (from === 'form') this.formRef?.instance.focusMethodSelect();
        else
          (this.viewport.isPhone() ? this.methodsIcon() : this.methodsText()).nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  // R66: the open form and methods move into the container of the new width, with their state
  private rehost(): void {
    this.scrollPlaces.crossed();
    const restores = [this.formRef, this.methodsRef].flatMap((ref) =>
      ref ? [this.scrollPlaces.take(ref.location.nativeElement)] : [],
    );
    // an open calendar or list closes first: it would stay behind the moved view
    const opener =
      this.methodsRef?.instance.closePopups() ?? this.formRef?.instance.closePopups() ?? null;
    const active = opener ?? (document.activeElement as HTMLElement | null);
    const keep = [this.formRef, this.methodsRef].some((ref) =>
      ref?.location.nativeElement.contains(active),
    )
      ? active
      : null;
    const methodsOpen = this.methodsRef !== null && this.methodsHost !== null;
    if (methodsOpen) {
      this.discardMethodsHost();
    }
    if (this.formRef) {
      this.formClosing = false; // a crossing during the close animation re-hosts the form
      if (this.formSheet) {
        const old = this.formSheet;
        this.formSheet = null; // no longer current: its afterDismissed() does nothing
        this.discardFormSheet(old);
      } else {
        this.formSlot().detach();
        this.drawerLock.disable();
        void this.sidenav().close();
      }
      this.hostForm(true);
      this.formMoved = true;
    }
    // after the form, so the methods stay on top of it
    if (methodsOpen) {
      this.hostMethods(true);
      this.methodsMoved = true;
    }
    if (this.detail) {
      const { ref, brew } = this.detail;
      const old = ref.componentInstance.host;
      const hadFocus = old.querySelector('[cdkFocusInitial]') === document.activeElement;
      const restore = this.scrollPlaces.take(old);
      this.detail = null; // no longer current: its afterClosed does nothing
      ref.close();
      this.openDetail(brew, true);
      this.detailMoved = true;
      // the old detail is still in the DOM while it closes, so the new one is reached through its host
      const host = this.detail!.ref.componentInstance.host;
      afterNextRender(
        () => {
          restore(host);
          const close = host.querySelector<HTMLElement>('[cdkFocusInitial]');
          if (close) this.scrollPlaces.focus(close, hadFocus);
        },
        { injector: this.injector },
      );
    }
    const top = this.methodsRef ?? this.formRef; // the methods lie over the form
    if (top) {
      afterNextRender(
        () => {
          const host: HTMLElement = top.location.nativeElement;
          for (const restore of restores) restore();
          const kept = keep?.isConnected ? keep : null;
          const target = kept ?? host.querySelector<HTMLElement>('[cdkFocusInitial]');
          if (target) this.scrollPlaces.focus(target, kept !== null);
        },
        // the moved view's injector: with JournalPage's own, the form sheet's focus hook runs later and wins
        { injector: top.injector },
      );
    }
  }

  // Esc on a container itself: the host handler of the component inside never sees it
  private listenContainerEscape(
    ref: ComponentRef<unknown>,
    overlay: 'form' | 'methods',
  ): () => void {
    const container: Element | null = ref.location.nativeElement.closest(
      'mat-bottom-sheet-container, mat-dialog-container',
    );
    const onKeydown = (event: Event) => {
      if ((event as KeyboardEvent).key === 'Escape') this.onContainerEscape(event, overlay);
    };
    container?.addEventListener('keydown', onKeydown);
    return () => container?.removeEventListener('keydown', onKeydown);
  }

  protected openFilters(): void {
    const ref = this.bottomSheet.open(FiltersSheet, {
      ariaLabel: 'Filter & sort',
      ariaModal: true,
      backdropClass: 'brewlog-backdrop',
      autoFocus: '[cdkFocusInitial]',
      panelClass: 'brewlog-sheet',
    });
    this.filtersRef = ref;
    ref.afterDismissed().subscribe(() => {
      if (this.filtersRef === ref) this.filtersRef = null;
    });
  }
}

// URL params are strings; queryToParams gives numbers for methodId, minRating and page
function sameParams(url: Params, wanted: Params): boolean {
  const keys = Object.keys(wanted);
  return (
    Object.keys(url).length === keys.length && keys.every((key) => url[key] === String(wanted[key]))
  );
}

function sameQuery(a: BrewQuery, b: BrewQuery): boolean {
  return JSON.stringify(queryToParams(a)) === JSON.stringify(queryToParams(b)); // same key order
}
