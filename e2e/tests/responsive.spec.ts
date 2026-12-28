import { expect, test, type Locator, type Page } from "@playwright/test";
import { deleteAllBrews } from "../cleanup";
import {
  boxOf,
  createMethodWithBrews,
  expectFloatShadow,
  methodsContainer,
  openMethodsDialog,
  uniqueName,
} from "./support";

test.describe("overlays follow the screen width", () => {
  // the edit form of a brew from its card's ⋮ menu
  async function openEditForm(page: Page, name: string): Promise<void> {
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Edit brew" }).click();
    // the drawer focuses Brew name after its opening, which scrolls the form to its top
    await settledContainer(page, "app-brew-form");
    await expect(page.locator("#name")).toBeFocused();
  }

  // the container that holds `view` at the current width, once the containers of the other
  // width are gone and its opening animation has ended
  async function settledContainer(page: Page, view: string): Promise<Locator> {
    const sheets =
      "mat-bottom-sheet-container, .brewlog-sheet-dialog mat-dialog-container";
    const dialogs =
      ".cdk-overlay-pane:not(.brewlog-sheet-dialog) mat-dialog-container";
    const isPhone = (page.viewportSize()?.width ?? 0) < 768;
    const box = page
      .locator(isPhone ? sheets : `${dialogs}, mat-sidenav`)
      .filter({ has: page.locator(view) });
    // first the new container: it's there only once the app has moved the view
    await expect(box).toHaveCount(1);
    await expect(page.locator(isPhone ? dialogs : sheets)).toHaveCount(0);
    await expect(box).toHaveClass(
      /mat-bottom-sheet-container-enter|mdc-dialog--open|mat-drawer-opened/,
    );
    await expect
      .poll(() =>
        box.evaluate(
          (el) =>
            el
              .getAnimations({ subtree: true })
              .filter((a) => a.playState === "running").length,
        ),
      )
      .toBe(0);
    return box;
  }

  // scrolls the area to `ratio` of its scrollable height and returns the scrollTop it reads then
  async function scrollTo(area: Locator, ratio: number): Promise<number> {
    return area.evaluate(async (el, r) => {
      const max = el.scrollHeight - el.clientHeight;
      if (max <= 0) throw new Error("the area does not scroll");
      el.scrollTop = r * max;
      await new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      );
      return el.scrollTop;
    }, ratio);
  }

  // polls until the area is at `ratio` of its scrollable height, within 1 px
  async function expectPlace(area: Locator, ratio: number): Promise<void> {
    await expect
      .poll(async () => {
        const { top, max } = await area.evaluate((el) => ({
          top: el.scrollTop,
          max: el.scrollHeight - el.clientHeight,
        }));
        return Math.abs(top - ratio * max) <= 1;
      })
      .toBe(true);
  }

  // the area's scrollTop and its largest scrollTop, read after two animation frames
  async function readPlace(
    area: Locator,
  ): Promise<{ top: number; max: number }> {
    return area.evaluate(async (el) => {
      await new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      );
      return { top: el.scrollTop, max: el.scrollHeight - el.clientHeight };
    });
  }

  // a method with one brew whose tasting notes are 60 lines long
  async function createScrollBrew(page: Page): Promise<{
    method: { id: number; name: string; brewIds: number[] };
    brew: string;
  }> {
    const brew = uniqueName("Scroll brew");
    const notes = Array.from({ length: 60 }, (_, i) => `Line ${i + 1}`).join(
      "\n",
    );
    const method = await createMethodWithBrews(page, uniqueName("Scroll"), [
      {
        name: brew,
        beanName: "AA Kiambu",
        origin: "Kenya",
        brewDate: today(),
        notes,
      },
    ]);
    return { method, brew };
  }

  // the scroller of the methods: the bottom sheet from the header below 768 px, else the dialog surface
  function methodsScroller(page: Page, fromHeader: boolean): Locator {
    return fromHeader && (page.viewportSize()?.width ?? 0) < 768
      ? page.locator("mat-bottom-sheet-container")
      : page.locator(".mat-mdc-dialog-surface");
  }

  // deletes the brews, then the method
  async function removeWithBrews(
    page: Page,
    method: { id: number; brewIds: number[] },
  ): Promise<void> {
    for (const id of method.brewIds) {
      const deleted = await page.request.delete(`/api/brews/${id}`);
      expect(deleted.status()).toBe(204);
    }
    const removed = await page.request.post(
      `/api/methods/${method.id}/delete`,
      {
        data: { reassignments: [] },
      },
    );
    expect(removed.status()).toBe(200);
  }

  test("the edit form keeps its changed value when the window narrows", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 1440, height: 900 });
    const name = uniqueName("Rehost");
    let id: number | undefined;
    try {
      const methods = (await (
        await page.request.get("/api/methods")
      ).json()) as { id: number; name: string }[];
      const pourOver = methods.find((m) => m.name === "Pour Over");
      if (!pourOver) throw new Error("the seeded Pour Over method is missing");
      const response = await page.request.post("/api/brews", {
        data: {
          name,
          beanName: "AA Kiambu",
          origin: "Kenya",
          methodId: pourOver.id,
          roast: "LIGHT",
          rating: 4,
          brewDate: today(),
          notes: null,
        },
      });
      expect(response.status()).toBe(201);
      id = ((await response.json()) as { id: number }).id;

      await openEditForm(page, name);
      await page.locator("mat-sidenav #origin").fill("Ethiopia");

      await page.setViewportSize({ width: 390, height: 844 });

      await expect(
        page.locator("mat-bottom-sheet-container #origin"),
      ).toHaveValue("Ethiopia");
      await expect(page.locator("mat-bottom-sheet-container")).toBeVisible();
      await expect(page.locator("mat-sidenav #origin")).toHaveCount(0);
    } finally {
      if (id !== undefined) {
        const deleted = await page.request.delete(`/api/brews/${id}`);
        expect(deleted.status()).toBe(204);
      }
    }
  });

  test("a click on the backdrop of moved methods returns the focus", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const brew = uniqueName("Backdrop brew");
    const method = await createMethodWithBrews(page, uniqueName("Backdrop"), [
      {
        name: brew,
        beanName: "AA Kiambu",
        origin: "Kenya",
        brewDate: today(),
      },
    ]);
    try {
      const sizes = [
        [
          { width: 1440, height: 900 },
          { width: 390, height: 844 },
        ],
        [
          { width: 390, height: 844 },
          { width: 1440, height: 900 },
        ],
      ] as const;
      for (const [first, second] of sizes) {
        // from the header
        await page.setViewportSize(first);
        await openMethodsDialog(page);
        await page.setViewportSize(second);
        await settledContainer(page, "app-methods-dialog");
        await page.mouse.click(5, 5);
        await expect(methodsContainer(page)).toHaveCount(0);
        await expect(
          page.getByRole("button", { name: "Manage methods" }),
        ).toBeFocused();

        // from the form
        await page.setViewportSize(first);
        await openEditForm(page, brew);
        await page.getByRole("combobox", { name: "Brew method" }).click();
        await page.getByRole("option", { name: "Manage methods…" }).click();
        await page.setViewportSize(second);
        await settledContainer(page, "app-methods-dialog");
        await page.mouse.click(5, 5);
        await expect(page.locator("mat-dialog-container")).toHaveCount(0);
        await expect(page.locator("#method-btn")).toBeFocused();
        await expect(page.locator("app-brew-form")).toHaveCount(1);
      }
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("the form stays at its end when the phone is rotated", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 844, height: 390 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      const body = page.locator("app-brew-form .body");
      await scrollTo(body, 1);
      for (const size of [
        { width: 390, height: 844 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize(size);
        await settledContainer(page, "app-brew-form");
        await expectPlace(body, 1);
        await expect(page.locator("#name")).toBeFocused();
        await expect(page.locator("#name")).not.toBeInViewport();
      }
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("the form comes back to the same place after a wide layout", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      const body = page.locator("app-brew-form .body");
      const start = await scrollTo(body, 0.5);
      await page.setViewportSize({ width: 1440, height: 900 });
      await settledContainer(page, "app-brew-form");
      await page.setViewportSize({ width: 390, height: 844 });
      await settledContainer(page, "app-brew-form");
      await expect
        .poll(async () =>
          Math.abs((await body.evaluate((el) => el.scrollTop)) - start),
        )
        .toBeLessThanOrEqual(1);
      await expect(page.locator("#name")).toBeFocused();
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("Tasting notes keep their place", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      const notes = page.locator("#notes");
      await scrollTo(notes, 0.5);
      await page.setViewportSize({ width: 1440, height: 900 });
      await settledContainer(page, "app-brew-form");
      await expectPlace(notes, 0.5);
      await page.setViewportSize({ width: 390, height: 844 });
      await settledContainer(page, "app-brew-form");
      await expectPlace(notes, 0.5);
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("the form keeps the place it has after the window got lower", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 1440, height: 900 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      const body = page.locator("app-brew-form .body");
      await scrollTo(body, 1);
      await page.getByRole("button", { name: "Close without saving" }).focus();
      const before = await readPlace(body);
      await page.setViewportSize({ width: 1440, height: 600 });
      await expect
        .poll(async () => (await readPlace(body)).max)
        .toBeGreaterThan(before.max);
      const lowered = await readPlace(body);
      expect(Math.abs(lowered.top - before.top)).toBeLessThanOrEqual(1);
      await page.setViewportSize({ width: 390, height: 844 });
      await settledContainer(page, "app-brew-form");
      await expectPlace(body, lowered.top / lowered.max);
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("Tasting notes keep the place they have after lines were added", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 1440, height: 900 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      const notes = page.locator("#notes");
      await scrollTo(notes, 0.2);
      await notes.click({ position: { x: 10, y: 84 } });
      const before = await readPlace(notes);
      await notes.evaluate((el: HTMLTextAreaElement) => {
        const at = el.value.split("\n").slice(0, 16).join("\n").length;
        el.setRangeText("\n".repeat(30), at, at, "preserve");
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
      const cursorLine = await notes.evaluate(
        (el: HTMLTextAreaElement) =>
          el.value.slice(0, el.selectionStart).split("\n").length,
      );
      expect(cursorLine).toBe(15);
      await expect
        .poll(async () => (await readPlace(notes)).max)
        .toBeGreaterThan(before.max);
      const grown = await readPlace(notes);
      expect(Math.abs(grown.top - before.top)).toBeLessThanOrEqual(1);
      await page.setViewportSize({ width: 390, height: 844 });
      await settledContainer(page, "app-brew-form");
      await expectPlace(notes, grown.top / grown.max);
      await expect(notes).toBeFocused();
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("the form keeps the place it has after a field error was added", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 1440, height: 900 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      const body = page.locator("app-brew-form .body");
      const origin = page.locator("#origin");
      await origin.fill("");
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.locator("app-brew-form .banner-error")).toBeFocused();
      await origin.fill("Kenya");
      await expect(page.locator("app-brew-form mat-error")).toHaveCount(0);
      await expect(page.locator("app-brew-form .banner-error")).toBeVisible();
      await scrollTo(body, 0.5);
      await expect(origin).toBeInViewport({ ratio: 1 });
      const before = await readPlace(body);
      await origin.fill("");
      await expect(page.locator("app-brew-form mat-error")).toHaveText(
        "Enter where the beans are from",
      );
      await page.getByRole("button", { name: "Close without saving" }).focus();
      await expect
        .poll(async () => (await readPlace(body)).max)
        .toBeGreaterThan(before.max);
      const grown = await readPlace(body);
      expect(Math.abs(grown.top - before.top)).toBeLessThanOrEqual(1);
      await page.setViewportSize({ width: 390, height: 844 });
      await settledContainer(page, "app-brew-form");
      await expectPlace(body, grown.top / grown.max);
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("the methods list keeps the place it has after a method was added", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 390, height: 600 });
    const name = uniqueName("Row");
    const input = page.locator("app-methods-dialog #new-m");
    try {
      await openMethodsDialog(page);
      await settledContainer(page, "app-methods-dialog");
      await expect(
        page
          .locator("app-methods-dialog")
          .getByRole("button", { name: "Close", exact: true }),
      ).toBeFocused();
      await input.fill(name);
      const scroller = methodsScroller(page, true);
      const ratio = await scroller.evaluate((el) => {
        const box = el.querySelector("#new-m")!.getBoundingClientRect();
        const top =
          box.top - el.getBoundingClientRect().top + el.scrollTop - 24;
        return Math.min(1, top / (el.scrollHeight - el.clientHeight));
      });
      await scrollTo(scroller, ratio);
      await expect(input).toBeInViewport({ ratio: 1 });
      const before = await readPlace(scroller);
      expect(before.top).toBeGreaterThan(0);
      await input.press("Enter");
      await expect(
        page.locator("app-methods-dialog li.m-row", { hasText: name }),
      ).toBeVisible();
      await expect(input).toBeFocused();
      await input.blur();
      await expect
        .poll(async () => (await readPlace(methodsScroller(page, true))).max)
        .toBeGreaterThan(before.max);
      const grown = await readPlace(methodsScroller(page, true));
      expect(Math.abs(grown.top - before.top)).toBeLessThanOrEqual(1);
      await page.setViewportSize({ width: 844, height: 390 });
      await settledContainer(page, "app-methods-dialog");
      await expectPlace(methodsScroller(page, true), grown.top / grown.max);
    } finally {
      const listed = await page.request.get("/api/methods");
      expect(listed.status()).toBe(200);
      const methods = (await listed.json()) as { id: number; name: string }[];
      for (const added of methods.filter((m) => m.name === name)) {
        await removeWithBrews(page, { id: added.id, brewIds: [] });
      }
    }
  });

  test("Tasting notes keep the place they have after their handle was dragged", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 1440, height: 1200 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      const notes = page.locator("#notes");
      const body = page.locator("app-brew-form .body");
      await scrollTo(notes, 0.2);
      await notes.click({ position: { x: 10, y: 84 } });
      await expect(notes).toBeFocused();
      await expect(notes).toBeInViewport({ ratio: 1 });
      const before = await readPlace(notes);
      const box = await boxOf(notes);
      const form = await boxOf(body);
      const start = { x: box.x + box.width - 4, y: box.y + box.height - 4 };
      const end = { x: form.x + form.width - 24, y: start.y + 100 };
      const onBody = await page.evaluate(
        ({ x, y }) => document.elementFromPoint(x, y)?.matches(".body"),
        end,
      );
      expect(onBody).toBe(true);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 5 });
      await page.mouse.up();
      await expect
        .poll(async () => (await readPlace(notes)).max)
        .toBeLessThan(before.max);
      const dragged = await readPlace(notes);
      expect(Math.abs(dragged.top - before.top)).toBeLessThanOrEqual(1);
      await page.setViewportSize({ width: 390, height: 844 });
      await settledContainer(page, "app-brew-form");
      await expectPlace(notes, dragged.top / dragged.max);
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("Tasting notes go to the cursor's line when it was scrolled out of view", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 1440, height: 900 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      const body = page.locator("app-brew-form .body");
      const notes = page.locator("#notes");
      await notes.evaluate((el: HTMLTextAreaElement) => {
        el.focus();
        el.setSelectionRange(0, 0);
      });
      await scrollTo(body, 1);
      expect(await scrollTo(notes, 1)).toBeGreaterThan(0);
      await page.setViewportSize({ width: 390, height: 844 });
      await settledContainer(page, "app-brew-form");
      await expect(notes).toBeFocused();
      await expect.poll(() => notes.evaluate((el) => el.scrollTop)).toBe(0);
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("Tasting notes that are scrolled away keep their place", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      const body = page.locator("app-brew-form .body");
      const notes = page.locator("#notes");
      await notes.evaluate((el: HTMLTextAreaElement) => {
        el.focus();
        el.setSelectionRange(0, 0);
      });
      await scrollTo(notes, 1);
      await scrollTo(body, 0);
      await expect(notes).not.toBeInViewport();
      await page.setViewportSize({ width: 844, height: 390 });
      await settledContainer(page, "app-brew-form");
      await expect(notes).toBeFocused();
      await expectPlace(notes, 1);
      await expectPlace(body, 0);
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("the methods list keeps its place, from the header", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 844, height: 390 });
    const { method } = await createScrollBrew(page);
    try {
      await openMethodsDialog(page);
      await settledContainer(page, "app-methods-dialog");
      await expect(
        page
          .locator("app-methods-dialog")
          .getByRole("button", { name: "Close", exact: true }),
      ).toBeFocused();
      await scrollTo(methodsScroller(page, true), 0.5);
      await page.setViewportSize({ width: 390, height: 600 });
      await settledContainer(page, "app-methods-dialog");
      await expectPlace(methodsScroller(page, true), 0.5);
      await page.setViewportSize({ width: 844, height: 390 });
      await settledContainer(page, "app-methods-dialog");
      await expectPlace(methodsScroller(page, true), 0.5);
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("the methods list keeps its place, over the form", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 844, height: 390 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      await page.getByRole("combobox", { name: "Brew method" }).click();
      await page.getByRole("option", { name: "Manage methods…" }).click();
      await settledContainer(page, "app-methods-dialog");
      await expect(
        page
          .locator("app-methods-dialog")
          .getByRole("button", { name: "Close", exact: true }),
      ).toBeFocused();
      await scrollTo(methodsScroller(page, false), 0.5);
      const body = page.locator("app-brew-form .body");
      await scrollTo(body, 0.5);
      await page.setViewportSize({ width: 390, height: 600 });
      await settledContainer(page, "app-methods-dialog");
      await expectPlace(methodsScroller(page, false), 0.5);
      await expectPlace(body, 0.5);
      await page.setViewportSize({ width: 844, height: 390 });
      await settledContainer(page, "app-methods-dialog");
      await expectPlace(methodsScroller(page, false), 0.5);
      await expectPlace(body, 0.5);
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("the delete step's brew list keeps its place", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 1440, height: 900 });
    const method = await createMethodWithBrews(
      page,
      uniqueName("Scroll"),
      Array.from({ length: 8 }, (_, i) => ({
        name: uniqueName(`Scroll brew ${i + 1}`),
        beanName: "AA Kiambu",
        origin: "Kenya",
        brewDate: today(),
      })),
    );
    try {
      await openMethodsDialog(page);
      await page.locator(`button[aria-label="Delete ${method.name}"]`).click();
      const list = page.locator("app-delete-step .rb-list");
      await expect(list).toBeVisible();
      await settledContainer(page, "app-delete-step");
      await scrollTo(list, 0.5);
      await page.setViewportSize({ width: 390, height: 844 });
      await settledContainer(page, "app-delete-step");
      await expectPlace(list, 0.5);
      await page.setViewportSize({ width: 1440, height: 900 });
      await settledContainer(page, "app-delete-step");
      await expectPlace(list, 0.5);
    } finally {
      await removeWithBrews(page, method);
    }
  });

  test("a focused field that was on screen stays on screen", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await openEditForm(page, brew);
      await scrollTo(page.locator("app-brew-form .body"), 0.5);
      await page.locator("#origin").click();
      await page.setViewportSize({ width: 844, height: 390 });
      await settledContainer(page, "app-brew-form");
      await expect(page.locator("#origin")).toBeFocused();
      await expect(page.locator("#origin")).toBeInViewport();
    } finally {
      await removeWithBrews(page, method);
    }
  });

  // the brew detail's scroller: the dialog surface from 768 px, the bottom sheet below
  function detailScroller(page: Page): Locator {
    return (page.viewportSize()?.width ?? 0) < 768
      ? page.locator("mat-bottom-sheet-container")
      : page.locator(".mat-mdc-dialog-surface");
  }

  test("the brew detail keeps its place", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 1440, height: 900 });
    const { method, brew } = await createScrollBrew(page);
    try {
      await page.goto(`/journal?q=${encodeURIComponent(brew)}`);
      await page.getByRole("button", { name: brew, exact: true }).click();
      await settledContainer(page, "app-brew-detail-dialog");
      await expect(
        page
          .locator("app-brew-detail-dialog")
          .getByRole("button", { name: "Close", exact: true }),
      ).toBeFocused();
      await scrollTo(detailScroller(page), 0.5);
      for (const size of [
        { width: 390, height: 844 },
        { width: 1440, height: 900 },
      ]) {
        await page.setViewportSize(size);
        await settledContainer(page, "app-brew-detail-dialog");
        await expectPlace(detailScroller(page), 0.5);
        // the focus doesn't pull the view to the top
        await expect(
          page
            .locator("app-brew-detail-dialog")
            .getByRole("button", { name: "Close", exact: true }),
        ).toBeFocused();
        await expectPlace(detailScroller(page), 0.5);
      }
    } finally {
      await removeWithBrews(page, method);
    }
  });

  // the gaps between the detail's content and the edges of what scrolls it, in px
  async function detailGaps(page: Page): Promise<{
    left: number;
    right: number;
    top: number;
    bottom: number;
  }> {
    return detailScroller(page).evaluate((el) => {
      const box = el.getBoundingClientRect();
      const kicker = el.querySelector(".kicker")!.getBoundingClientRect();
      const actions = el.querySelector(".actions")!.getBoundingClientRect();
      return {
        left: kicker.left - box.left,
        right: box.left + el.clientWidth - kicker.right,
        top: kicker.top - box.top + el.scrollTop,
        bottom: el.scrollHeight - (actions.bottom - box.top + el.scrollTop),
      };
    });
  }

  // the gaps the design asks for: 48 px from 768 px, else the sheet's 24 px (36 px at the top)
  function designGaps(width: number): {
    left: number;
    right: number;
    top: number;
    bottom: number;
  } {
    return width >= 768
      ? { left: 48, right: 48, top: 48, bottom: 48 }
      : { left: 24, right: 24, top: 36, bottom: 24 };
  }

  for (const sizes of [
    [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ],
    [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ],
    [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ],
  ]) {
    test(`the brew detail has its design's padding, ${sizes.map((s) => s.width).join(" to ")} px`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop");
      await page.setViewportSize(sizes[0]);
      const brewName = uniqueName("Pad brew");
      const method = await createMethodWithBrews(page, uniqueName("Pad"), [
        {
          name: brewName,
          beanName: "AA Kiambu",
          origin: "Kenya",
          brewDate: today(),
        },
      ]);
      try {
        await page.goto(`/journal?q=${encodeURIComponent(brewName)}`);
        await page.getByRole("button", { name: brewName, exact: true }).click();
        for (const [i, size] of sizes.entries()) {
          if (i > 0) await page.setViewportSize(size);
          await settledContainer(page, "app-brew-detail-dialog");
          const gaps = await detailGaps(page);
          const expected = designGaps(size.width);
          for (const side of ["left", "right", "top", "bottom"] as const) {
            expect(
              Math.abs(gaps[side] - expected[side]),
              `${side} gap at ${size.width} × ${size.height}`,
            ).toBeLessThanOrEqual(1);
          }
        }
      } finally {
        await removeWithBrews(page, method);
      }
    });
  }

  // the heading "Your brews" behind an open overlay, from the top of the screen
  async function headingTop(page: Page): Promise<number> {
    return page
      .locator("main h1", { hasText: "Your brews" })
      .evaluate((el) => el.getBoundingClientRect().top);
  }

  // a wheel over the backdrop leaves the journal behind it where it is
  async function expectPageStill(page: Page): Promise<void> {
    const before = await headingTop(page);
    await page.mouse.move(5, 5);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(250);
    expect(await headingTop(page)).toBe(before);
  }

  // once the last overlay has closed the journal scrolls again; a closing container holds the
  // page block until its animation ends, so the wheel turns on every poll
  async function expectPageScrolls(page: Page): Promise<void> {
    const before = await headingTop(page);
    await page.mouse.move(5, 5);
    await expect
      .poll(async () => {
        await page.mouse.wheel(0, 400);
        return headingTop(page);
      })
      .toBeLessThan(before);
  }

  // the page is longer than the screen, so that a wheel can move it
  async function expectScrollable(page: Page): Promise<void> {
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollHeight > window.innerHeight,
        ),
      )
      .toBe(true);
  }

  // nine brews of one method, named "<prefix> 1" to "<prefix> 9"; the newest is listed first
  function nineBrews(prefix: string) {
    return Array.from({ length: 9 }, (_, i) => ({
      name: `${prefix} ${i + 1}`,
      beanName: "AA Kiambu",
      origin: "Kenya",
      brewDate: today(),
    }));
  }

  // the journal filtered to the nine brews, with the newest card's name on the screen
  async function openNineBrews(page: Page, prefix: string): Promise<void> {
    await page.goto(`/journal?q=${encodeURIComponent(prefix)}`);
    await expect(
      page.getByRole("button", { name: `${prefix} 9`, exact: true }),
    ).toBeVisible();
    await expectScrollable(page);
  }

  // the edit form of the newest brew, from its card's ⋮ menu
  async function openNewestEdit(page: Page, prefix: string): Promise<void> {
    await page
      .getByRole("button", { name: `Actions for ${prefix} 9`, exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Edit brew" }).click();
  }

  const closeIn = (page: Page, view: string) =>
    page
      .locator(view)
      .getByRole("button", { name: "Close", exact: true })
      .click();

  const overlays: {
    name: string;
    view: string;
    open: (page: Page, prefix: string) => Promise<void>;
    close: (page: Page) => Promise<void>;
  }[] = [
    {
      name: "the brew detail",
      view: "app-brew-detail-dialog",
      open: async (page, prefix) =>
        page.getByRole("button", { name: `${prefix} 9`, exact: true }).click(),
      close: (page) => closeIn(page, "app-brew-detail-dialog"),
    },
    {
      name: "the methods from the header",
      view: "app-methods-dialog",
      open: async (page) =>
        page.getByRole("button", { name: "Manage methods" }).click(),
      close: (page) => closeIn(page, "app-methods-dialog"),
    },
    {
      name: "the methods over the form",
      view: "app-methods-dialog",
      open: async (page, prefix) => {
        await openNewestEdit(page, prefix);
        await page.getByRole("combobox", { name: "Brew method" }).click();
        await page.getByRole("option", { name: "Manage methods…" }).click();
      },
      close: async (page) => {
        await closeIn(page, "app-methods-dialog");
        await expect(page.locator("app-methods-dialog")).toHaveCount(0);
        await settledContainer(page, "app-brew-form");
        await expectPageStill(page);
        await page
          .locator("app-brew-form")
          .getByRole("button", { name: "Close without saving", exact: true })
          .click();
      },
    },
    {
      name: "the edit form",
      view: "app-brew-form",
      open: openNewestEdit,
      close: (page) =>
        page
          .locator("app-brew-form")
          .getByRole("button", { name: "Close without saving", exact: true })
          .click(),
    },
  ];

  for (const [first, second] of [
    [
      { width: 1440, height: 600 },
      { width: 390, height: 844 },
    ],
    [
      { width: 390, height: 844 },
      { width: 1440, height: 600 },
    ],
  ] as const) {
    for (const overlay of overlays) {
      test(`the journal stays still behind ${overlay.name}, ${first.width} px first`, async ({
        page,
      }, testInfo) => {
        test.skip(testInfo.project.name !== "desktop");
        await page.setViewportSize(first);
        const prefix = uniqueName("Lock brew");
        const method = await createMethodWithBrews(
          page,
          uniqueName("Lock"),
          nineBrews(prefix),
        );
        try {
          await openNineBrews(page, prefix);
          await overlay.open(page, prefix);
          await settledContainer(page, overlay.view);
          await expectPageStill(page);
          await page.setViewportSize(second);
          await settledContainer(page, overlay.view);
          await expectPageStill(page);
          await page.setViewportSize(first);
          await settledContainer(page, overlay.view);
          await expectPageStill(page);
          await overlay.close(page);
          await expectPageScrolls(page);
        } finally {
          await removeWithBrews(page, method);
        }
      });
    }
  }

  // the create form is the first overlay since the page was loaded: no CDK overlay was created yet
  for (const size of [
    { width: 1440, height: 600 },
    { width: 1024, height: 700 },
  ]) {
    test(`the journal stays still behind the create form as the first overlay, ${size.width} px`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop");
      await page.setViewportSize(size);
      const prefix = uniqueName("Lock brew");
      const method = await createMethodWithBrews(
        page,
        uniqueName("Lock"),
        nineBrews(prefix),
      );
      try {
        await openNineBrews(page, prefix);
        await expect(page.locator(".cdk-overlay-container")).toHaveCount(0);
        await page
          .locator(".app-header button", { hasText: "Add brew" })
          .click();
        await settledContainer(page, "app-brew-form");
        await expectPageStill(page);
        await page
          .locator("app-brew-form")
          .getByRole("button", { name: "Close without saving", exact: true })
          .click();
        await expectPageScrolls(page);
      } finally {
        await removeWithBrews(page, method);
      }
    });
  }

  test("the landing page scrolls after Back from the open form", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 1440, height: 600 });
    const prefix = uniqueName("Lock brew");
    const method = await createMethodWithBrews(
      page,
      uniqueName("Lock"),
      nineBrews(prefix),
    );
    try {
      await page.goto("/");
      await expectScrollable(page);
      await page.getByRole("link", { name: "Open my journal" }).first().click();
      await expectScrollable(page);
      await page
        .getByRole("button", { name: /^Actions for / })
        .first()
        .click();
      await page.getByRole("menuitem", { name: "Edit brew" }).click();
      await settledContainer(page, "app-brew-form");
      await expectPageStill(page);
      await page.goBack();
      await expect(
        page.getByRole("heading", {
          name: "Remember every cup worth remembering.",
        }),
      ).toBeVisible();
      await expect
        .poll(async () => {
          await page.mouse.move(5, 5);
          await page.mouse.wheel(0, 400);
          return page.evaluate(() => window.scrollY);
        })
        .toBeGreaterThan(0);
    } finally {
      await removeWithBrews(page, method);
    }
  });
});

function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// the methods dialog over the create form, on a phone
async function openMethodsOverForm(page: Page, name: string): Promise<Locator> {
  await page.goto("/journal");
  await page.locator('button.mat-mdc-fab[aria-label="Add brew"]').click();
  await page.locator("#name").fill(name);
  await page.getByRole("combobox", { name: "Brew method" }).click();
  await page.getByRole("option", { name: "Manage methods…" }).click();
  return page.locator(".brewlog-sheet-dialog mat-dialog-container");
}

async function deleteInDialog(dialog: Locator, method: string): Promise<void> {
  await dialog
    .getByRole("button", { name: `Delete ${method}`, exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Delete method", exact: true })
    .click();
}

// waits until the toast holds the text and its opening animation has ended, then returns its surface
async function settledToast(page: Page, text: string): Promise<Locator> {
  const bar = page.locator("mat-snack-bar-container");
  await expect(bar).toContainText(text);
  await expect(bar).toHaveClass(/\bmat-snack-bar-container-enter\b/);
  await expect
    .poll(() =>
      bar.evaluate(
        (el) =>
          el
            .getAnimations({ subtree: true })
            .filter((animation) => animation.playState === "running").length,
      ),
    )
    .toBe(0);
  return page.locator(".mat-mdc-snackbar-surface");
}

// nothing is saved: the form's Cancel, then Discard
async function discardForm(page: Page): Promise<void> {
  await page
    .locator("mat-bottom-sheet-container")
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
}

async function removeMethod(page: Page, id: number): Promise<void> {
  const removed = await page.request.post(`/api/methods/${id}/delete`, {
    data: { reassignments: [] },
  });
  expect([200, 404]).toContain(removed.status());
}

// the text of a toast: its surface and one rect per text line
async function toastText(toast: Locator): Promise<{
  surface: { left: number; top: number; right: number; bottom: number };
  lines: { left: number; top: number; right: number; bottom: number }[];
}> {
  return toast.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el.querySelector(".toast")!.lastChild!);
    const surface = el.getBoundingClientRect();
    return {
      surface: {
        left: surface.left,
        top: surface.top,
        right: surface.right,
        bottom: surface.bottom,
      },
      lines: Array.from(range.getClientRects()).map((r) => ({
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
      })),
    };
  });
}

// the icon is whole inside the toast, and the text is inside it on more than one line (R69)
async function expectWrappedInside(toast: Locator): Promise<void> {
  const box = await toast.boundingBox();
  const icon = await toast.locator(".toast .mat-icon").boundingBox();
  expect(Math.abs(icon!.width - 16)).toBeLessThanOrEqual(1);
  expect(Math.abs(icon!.height - 16)).toBeLessThanOrEqual(1);
  expect(icon!.x).toBeGreaterThanOrEqual(box!.x);
  expect(icon!.y).toBeGreaterThanOrEqual(box!.y);
  expect(icon!.x + icon!.width).toBeLessThanOrEqual(box!.x + box!.width);
  expect(icon!.y + icon!.height).toBeLessThanOrEqual(box!.y + box!.height);

  // the text is the last child of .toast, after the icon: one rect per line
  const text = await toastText(toast);
  expect(text.lines.length).toBeGreaterThan(1);
  expect(
    new Set(text.lines.map((line) => Math.round(line.top))).size,
  ).toBeGreaterThan(1);
  for (const line of text.lines) {
    expect(line.left).toBeGreaterThanOrEqual(text.surface.left - 1);
    expect(line.right).toBeLessThanOrEqual(text.surface.right + 1);
    expect(line.top).toBeGreaterThanOrEqual(text.surface.top - 1);
    expect(line.bottom).toBeLessThanOrEqual(text.surface.bottom + 1);
  }
}

test.describe("methods over the phone form sheet", () => {
  test("the methods opened from the form sheet look like the methods bottom sheet and leave the form open", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName("R65");
    const dialog = await openMethodsOverForm(page, name);
    const surface = dialog.locator(".mat-mdc-dialog-surface");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveClass(/\bmdc-dialog--open\b/);
    await expect
      .poll(() =>
        dialog.evaluate((el) => el.getAnimations({ subtree: true }).length),
      )
      .toBe(0);
    await expect(page.locator("mat-bottom-sheet-container")).toBeVisible();
    await expect(page.locator("#name")).toHaveValue(name);

    const box = await surface.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(box!.width - 390)).toBeLessThanOrEqual(1);
    expect(Math.abs(box!.y + box!.height - 844)).toBeLessThanOrEqual(1);
    expect(box!.height).toBeLessThanOrEqual(0.9 * 844 + 1);

    const radii = await surface.evaluate((el) => {
      const style = getComputedStyle(el);
      return [
        style.borderTopLeftRadius,
        style.borderTopRightRadius,
        style.borderBottomLeftRadius,
        style.borderBottomRightRadius,
      ];
    });
    expect(radii).toEqual(["4px", "4px", "0px", "0px"]);

    const handle = dialog.locator(".sheet-handle");
    await expect(handle).toBeVisible();
    const handleBox = await handle.boundingBox();
    expect(handleBox).not.toBeNull();
    expect(Math.abs(handleBox!.width - 36)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(handleBox!.height - 4)).toBeLessThanOrEqual(0.5);

    const backdrops = page.locator(
      ".cdk-overlay-backdrop.cdk-overlay-backdrop-showing",
    );
    await expect(backdrops).toHaveCount(2);
    for (const index of [0, 1]) {
      await expect(backdrops.nth(index)).toHaveCSS(
        "background-color",
        "rgba(43, 29, 22, 0.5)",
      );
    }

    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("#name")).toHaveValue(name);

    await discardForm(page);
  });

  test("phone: the toast after a method delete is at the top and leaves Add to journal free to tap", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const method = uniqueName("Toast");
    const { id } = await createMethodWithBrews(page, method, []);
    try {
      const name = uniqueName("R65");
      const dialog = await openMethodsOverForm(page, name);
      await deleteInDialog(dialog, method);

      const toast = await settledToast(page, `“${method}” deleted`);
      await expectFloatShadow(toast);
      const toastLabel = toast.locator(".toast");
      await expect(toastLabel).toHaveCSS("font-size", "14px");
      await expect(toastLabel).toHaveCSS("font-weight", "500");
      await expect(toastLabel).toHaveCSS("line-height", "18.2px");
      const top = async () => (await toast.boundingBox())!.y;
      await expect.poll(top).toBeGreaterThanOrEqual(15);
      await expect.poll(top).toBeLessThanOrEqual(17);

      // a short toast is centered, only as wide as its text, with its icon at the start of the text
      const shortBox = await toast.boundingBox();
      const shortIcon = await toast.locator(".toast .mat-icon").boundingBox();
      const shortText = await toastText(toast);
      expect(shortText.lines).toHaveLength(1);
      expect(
        Math.abs(shortBox!.x - (390 - (shortBox!.x + shortBox!.width))),
      ).toBeLessThanOrEqual(1);
      expect(shortBox!.width).toBeLessThan(358);
      expect(
        Math.abs(
          shortIcon!.x -
            shortBox!.x -
            (shortBox!.x + shortBox!.width - shortText.lines[0].right),
        ),
      ).toBeLessThanOrEqual(1);

      await dialog
        .getByRole("button", { name: "Done" })
        .click({ timeout: 2000 });
      await expect(dialog).toHaveCount(0);
      await expect(page.locator("#name")).toHaveValue(name);

      const add = page
        .locator("mat-bottom-sheet-container")
        .getByRole("button", { name: "Add to journal" });
      const toastBox = await toast.boundingBox();
      const addBox = await add.boundingBox();
      expect(toastBox!.y + toastBox!.height).toBeLessThanOrEqual(addBox!.y + 1);
      await add.click({ trial: true, timeout: 2000 });

      await discardForm(page);
    } finally {
      await removeMethod(page, id);
    }
  });

  test("phone: a long toast wraps and keeps 16 px to the sides", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    for (const width of [390, 320]) {
      const method = `LongToast${Date.now().toString(36)}`.padEnd(50, "x");
      await page.setViewportSize({ width, height: 844 });
      const { id } = await createMethodWithBrews(page, method, []);
      try {
        const { dialog } = await openMethodsDialog(page);
        await deleteInDialog(dialog, method);

        const toast = await settledToast(page, `“${method}” deleted`);
        const top = async () => (await toast.boundingBox())!.y;
        await expect.poll(top).toBeGreaterThanOrEqual(15);
        await expect.poll(top).toBeLessThanOrEqual(17);
        const box = await toast.boundingBox();
        expect(box!.x).toBeGreaterThanOrEqual(15);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width - 15);

        await expectWrappedInside(toast);
      } finally {
        await removeMethod(page, id);
      }
    }
  });

  test("desktop: the toast stays at the bottom of the screen", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const method = uniqueName("Toast");
    const { id } = await createMethodWithBrews(page, method, []);
    try {
      const { dialog } = await openMethodsDialog(page);
      await deleteInDialog(dialog, method);

      const toast = page.locator("mat-snack-bar-container");
      await expect(toast).toContainText(`“${method}” deleted`);
      await expect
        .poll(async () => {
          const box = await toast.boundingBox();
          return box ? box.y + box.height : null;
        })
        .toBeGreaterThan(852);
      const surface = await settledToast(page, `“${method}” deleted`);
      await expectFloatShadow(surface);
      const surfaceText = surface.locator(".toast");
      await expect(surfaceText).toHaveCSS("font-size", "14px");
      await expect(surfaceText).toHaveCSS("font-weight", "500");
      await expect(surfaceText).toHaveCSS("line-height", "18.2px");
    } finally {
      await removeMethod(page, id);
    }
  });

  test("desktop: a long toast wraps inside its bar", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    for (const width of [768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const method = uniqueName("Toast");
      const brew = uniqueName("Toast brew");
      const { id, brewIds } = await createMethodWithBrews(page, method, [
        {
          name: brew,
          beanName: "AA Kiambu",
          origin: "Kenya",
          brewDate: today(),
        },
      ]);
      try {
        await page.goto(`/journal?q=${encodeURIComponent(brew)}`);
        await page.getByRole("button", { name: `Actions for ${brew}` }).click();
        await page.getByRole("menuitem", { name: "Edit brew" }).click();
        const name = `LongToast${Date.now().toString(36)}`.padEnd(100, "x");
        await page.locator("#name").fill(name);
        await page.getByRole("button", { name: "Save changes" }).click();

        const toast = await settledToast(
          page,
          `“${name}” saved to your journal`,
        );
        const box = await toast.boundingBox();
        expect(box!.width).toBeLessThanOrEqual(672);
        expect(Math.abs(box!.y + box!.height - (900 - 8))).toBeLessThanOrEqual(
          1,
        );
        await expectWrappedInside(toast);
      } finally {
        const deleted = await page.request.delete(`/api/brews/${brewIds[0]}`);
        expect(deleted.status()).toBe(204);
        await removeMethod(page, id);
      }
    }
  });
});

test.describe("journal pagination on phone", () => {
  test("keeps a 7-page journal inside the phone screen and opens the form from the FAB", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await deleteAllBrews(page.request);
    const created: number[] = [];
    try {
      const methods = (await (
        await page.request.get("/api/methods")
      ).json()) as {
        id: number;
        name: string;
      }[];
      const pourOver = methods.find((m) => m.name === "Pour Over");
      if (!pourOver) throw new Error("the seeded Pour Over method is missing");
      for (let i = 0; i < 73; i++) {
        const response = await page.request.post("/api/brews", {
          data: {
            name: uniqueName("Page fill"),
            beanName: "AA Kiambu",
            origin: "Kenya",
            methodId: pourOver.id,
            roast: "LIGHT",
            rating: 4,
            brewDate: today(),
            notes: null,
          },
        });
        expect(response.status()).toBe(201);
        created.push(((await response.json()) as { id: number }).id);
      }

      await page.goto("/journal");
      await expect(
        page.getByRole("heading", { name: "Your brews" }),
      ).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(390);
      await expect(page.locator("app-pagination")).toContainText("PAGE 1 OF 7");

      await page.locator('button.mat-mdc-fab[aria-label="Add brew"]').click();
      await expect(
        page
          .locator("mat-bottom-sheet-container")
          .getByRole("button", { name: "Add to journal" }),
      ).toBeVisible();
    } finally {
      for (const id of created) {
        const response = await page.request.delete(`/api/brews/${id}`);
        expect(response.status()).toBe(204);
      }
    }
  });
});

type Api = import("@playwright/test").APIRequestContext;
type Place = { x: number; y: number };

// 13 brews named `${p} 1` … `${p} 13`, in that order; their ids go into `ids` as they are made
async function createNamedBrews(
  api: Api,
  p: string,
  ids: number[],
): Promise<void> {
  const methods = (await (await api.get("/api/methods")).json()) as {
    id: number;
    name: string;
  }[];
  const pourOver = methods.find((m) => m.name === "Pour Over");
  if (!pourOver) throw new Error("the seeded Pour Over method is missing");
  for (let i = 1; i <= 13; i++) {
    const response = await api.post("/api/brews", {
      data: {
        name: `${p} ${i}`,
        beanName: "AA Kiambu",
        origin: "Kenya",
        methodId: pourOver.id,
        roast: "LIGHT",
        rating: 4,
        brewDate: today(),
        notes: null,
      },
    });
    expect(response.status()).toBe(201);
    ids.push(((await response.json()) as { id: number }).id);
  }
}

async function deleteBrews(api: Api, ids: number[]): Promise<void> {
  for (const id of ids) {
    const response = await api.delete(`/api/brews/${id}`);
    expect(response.status()).toBe(204);
  }
}

// the 12 cards of page 1, read in one go
async function cardPlaces(
  page: import("@playwright/test").Page,
): Promise<Place[]> {
  const cards = page.locator("app-brew-card");
  await expect(cards).toHaveCount(12);
  return cards.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y };
    }),
  );
}

test.describe("landing layout on phone", () => {
  test("stacks the hero and the photo, and the feature list below them, without horizontal scroll", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await page.goto("/");
    const heading = page.getByRole("heading", {
      level: 1,
      name: "Remember every cup worth remembering.",
    });
    const photo = page.getByAltText("Close-up of freshly roasted coffee beans");
    const log = page.getByRole("heading", { name: "Log every brew" });
    const find = page.getByRole("heading", { name: "Find any cup again" });
    await expect(photo).toBeVisible();

    const h = await heading.boundingBox();
    const ph = await photo.boundingBox();
    const l = await log.boundingBox();
    const f = await find.boundingBox();
    expect(ph!.y).toBeGreaterThan(h!.y + h!.height);
    expect(l!.y).toBeGreaterThan(ph!.y + ph!.height);
    expect(Math.abs(l!.x - f!.x)).toBeLessThanOrEqual(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  });
});

test.describe("journal layout on phone", () => {
  test("shows one column, Search and Filters, the FAB and the phone pagination", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const p = uniqueName("R");
    const ids: number[] = [];
    try {
      await createNamedBrews(page.request, p, ids);
      await page.goto(`/journal?q=${encodeURIComponent(p)}`);

      const places = await cardPlaces(page);
      expect(new Set(places.map((pl) => Math.round(pl.x))).size).toBe(1);
      await expect(page.locator("#q")).toBeVisible();
      await expect(page.getByRole("button", { name: /Filters/ })).toBeVisible();
      await expect(page.locator("#f-method")).toHaveCount(0);
      await expect(
        page.locator('button.mat-mdc-fab[aria-label="Add brew"]'),
      ).toBeVisible();
      await expect(
        page.locator(".app-header button", { hasText: "Add brew" }),
      ).toBeHidden();
      await expect(page.locator("app-pagination")).toContainText("PAGE 1 OF 2");
    } finally {
      await deleteBrews(page.request, ids);
    }
  });

  test("opens the filters, the detail, the form and the methods as bottom sheets", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const p = uniqueName("R");
    const ids: number[] = [];
    try {
      await createNamedBrews(page.request, p, ids);
      await page.goto(`/journal?q=${encodeURIComponent(p)}`);
      await cardPlaces(page);
      const sheet = page.locator("mat-bottom-sheet-container");

      await page.getByRole("button", { name: /Filters/ }).click();
      await expect(
        sheet.getByRole("heading", { name: "Filter & sort" }),
      ).toBeVisible();
      await sheet.getByRole("button", { name: "Show 13 brews" }).click();
      await expect(sheet).toHaveCount(0);

      await page.getByRole("button", { name: `${p} 13`, exact: true }).click();
      await expect(sheet.locator("app-brew-detail-dialog")).toBeVisible();
      await sheet.getByRole("button", { name: "Close", exact: true }).click();
      await expect(sheet).toHaveCount(0);

      await page.locator('button.mat-mdc-fab[aria-label="Add brew"]').click();
      await expect(
        sheet.getByRole("heading", { name: "Log a brew" }),
      ).toBeVisible();
      await sheet
        .getByRole("button", { name: "Close without saving", exact: true })
        .click();
      await expect(sheet).toHaveCount(0);

      await page.getByRole("button", { name: "Manage methods" }).click();
      await expect(
        sheet.getByRole("heading", { name: "Brew methods" }),
      ).toBeVisible();
      await sheet.getByRole("button", { name: "Close", exact: true }).click();
      await expect(sheet).toHaveCount(0);
    } finally {
      await deleteBrews(page.request, ids);
    }
  });
});

test.describe("journal layout on desktop", () => {
  test("shows three columns, one toolbar row, the header button and a 520 px drawer", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const p = uniqueName("R");
    const ids: number[] = [];
    try {
      await createNamedBrews(page.request, p, ids);
      await page.goto(`/journal?q=${encodeURIComponent(p)}`);

      const places = await cardPlaces(page);
      const firstRowY = places[0].y;
      const firstRowXs = places
        .filter((pl) => Math.abs(pl.y - firstRowY) <= 1)
        .map((pl) => Math.round(pl.x));
      expect(new Set(firstRowXs).size).toBe(3);

      const controls = page.locator(
        "app-journal-toolbar .toolbar mat-form-field",
      );
      await expect(controls).toHaveCount(5);
      const boxes = await controls.evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().y),
      );
      for (const y of boxes)
        expect(Math.abs(y - boxes[0])).toBeLessThanOrEqual(1);

      await expect(
        page
          .locator("mat-sidenav")
          .getByRole("heading", { name: "Log a brew" }),
      ).toBeHidden();
      await expect(
        page.locator(".app-header button", { hasText: "Add brew" }),
      ).toBeVisible();
      await page.locator(".app-header button", { hasText: "Add brew" }).click();
      const drawer = page.locator("mat-sidenav");
      await expect(
        drawer.getByRole("heading", { name: "Log a brew" }),
      ).toBeVisible();
      await expect
        .poll(async () => {
          const box = await drawer.boundingBox();
          return (
            box && { width: box.width, right: Math.round(box.x + box.width) }
          );
        })
        .toEqual({ width: 520, right: 1440 });
    } finally {
      await deleteBrews(page.request, ids);
    }
  });
});

test.describe("journal layout on tablet", () => {
  test("shows two columns at 900 px", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const p = uniqueName("R");
    const ids: number[] = [];
    try {
      await createNamedBrews(page.request, p, ids);
      await page.setViewportSize({ width: 900, height: 1000 });
      await page.goto(`/journal?q=${encodeURIComponent(p)}`);

      const places = await cardPlaces(page);
      const firstRowY = places[0].y;
      const firstRowXs = places
        .filter((pl) => Math.abs(pl.y - firstRowY) <= 1)
        .map((pl) => Math.round(pl.x));
      expect(new Set(firstRowXs).size).toBe(2);
    } finally {
      await deleteBrews(page.request, ids);
    }
  });

  test("opens Filter & sort as wide as a 1024 px screen, with its two buttons side by side", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const p = uniqueName("R");
    const ids: number[] = [];
    try {
      await createNamedBrews(page.request, p, ids);
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.goto(`/journal?q=${encodeURIComponent(p)}`);
      await cardPlaces(page);
      await expect(page.locator("#q")).toBeVisible();
      await expect(page.locator("#f-method")).toHaveCount(0);

      await page.getByRole("button", { name: /Filters/ }).click();
      const sheet = page.locator("mat-bottom-sheet-container");
      await expect(sheet).toBeVisible();
      await expect(page.locator("mat-dialog-container")).toHaveCount(0);
      await expect
        .poll(() =>
          sheet.evaluate(
            (el) =>
              el
                .getAnimations({ subtree: true })
                .filter((a) => a.playState === "running").length,
          ),
        )
        .toBe(0);

      const sheetBox = await sheet.boundingBox();
      const clearBox = await sheet
        .getByRole("button", { name: "Clear all", exact: true })
        .boundingBox();
      const showBox = await sheet
        .getByRole("button", { name: "Show 13 brews", exact: true })
        .boundingBox();
      if (!sheetBox || !clearBox || !showBox) throw new Error("no box");
      const near = (actual: number, expected: number) =>
        expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);
      near(sheetBox.x, 0);
      near(sheetBox.width, 1024);
      expect(sheetBox.height).toBeLessThanOrEqual(691.2 + 1);
      near(clearBox.x, 24);
      near(clearBox.width, 484);
      near(showBox.x, 516);
      near(showBox.width, 484);
      near(clearBox.y, showBox.y);
    } finally {
      await deleteBrews(page.request, ids);
    }
  });

  test("keeps Add brew in the header and Search across the row from 768 to 1119 px", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const p = uniqueName("R");
    const ids: number[] = [];
    try {
      await createNamedBrews(page.request, p, ids);
      for (const width of [768, 1119]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/journal?q=${encodeURIComponent(p)}`);
        await cardPlaces(page);

        await expect(
          page.locator(".app-header").getByRole("button", { name: "Add brew" }),
        ).toBeVisible();
        await expect(
          page.locator('button.mat-mdc-fab[aria-label="Add brew"]'),
        ).toBeHidden();

        const toolbar = page.locator("app-journal-toolbar .toolbar");
        const search = toolbar.locator("mat-form-field", {
          has: page.locator("#q"),
        });
        const filters = toolbar.getByRole("button", { name: /Filters/ });
        await expect(page.locator("#f-method")).toHaveCount(0);
        await expect(page.locator("#f-roast")).toHaveCount(0);
        await expect(page.locator("#f-min")).toHaveCount(0);
        await expect(page.locator("#f-sort")).toHaveCount(0);

        const near = (actual: number, expected: number) =>
          expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);
        await expect
          .poll(async () => {
            const toolbarBox = await toolbar.boundingBox();
            const searchBox = await search.boundingBox();
            return Math.abs(searchBox!.x - toolbarBox!.x) <= 1;
          })
          .toBe(true);
        const toolbarBox = await toolbar.boundingBox();
        const searchBox = await search.boundingBox();
        const filtersBox = await filters.boundingBox();
        if (!toolbarBox || !searchBox || !filtersBox) throw new Error("no box");
        near(searchBox.x, toolbarBox.x);
        near(searchBox.x + searchBox.width, filtersBox.x - 8);
        near(filtersBox.x + filtersBox.width, toolbarBox.x + toolbarBox.width);
      }
    } finally {
      await deleteBrews(page.request, ids);
    }
  });

  test("shows the five controls in one row at 1120 px", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const p = uniqueName("R");
    const ids: number[] = [];
    try {
      await createNamedBrews(page.request, p, ids);
      await page.setViewportSize({ width: 1120, height: 900 });
      await page.goto(`/journal?q=${encodeURIComponent(p)}`);
      await cardPlaces(page);

      const toolbar = page.locator("app-journal-toolbar .toolbar");
      const ids5 = ["#q", "#f-method", "#f-roast", "#f-min", "#f-sort"];
      const fields = ids5.map((id) =>
        toolbar.locator("mat-form-field", { has: page.locator(id) }),
      );
      await expect(page.getByRole("button", { name: /Filters/ })).toHaveCount(
        0,
      );

      await expect
        .poll(async () => {
          const toolbarBox = await toolbar.boundingBox();
          const boxes = [];
          for (const field of fields) boxes.push(await field.boundingBox());
          const ys = boxes.map((b) => b!.y);
          const sameY = ys.every((y) => Math.abs(y - ys[0]) <= 1);
          let ordered = true;
          for (let i = 1; i < boxes.length; i++) {
            if (boxes[i]!.x < boxes[i - 1]!.x + boxes[i - 1]!.width)
              ordered = false;
          }
          const first = Math.abs(boxes[0]!.x - toolbarBox!.x) <= 1;
          const last =
            Math.abs(
              boxes[boxes.length - 1]!.x +
                boxes[boxes.length - 1]!.width -
                (toolbarBox!.x + toolbarBox!.width),
            ) <= 1;
          return sameY && ordered && first && last;
        })
        .toBe(true);
    } finally {
      await deleteBrews(page.request, ids);
    }
  });
});
