import { expect, type Locator, type Page, test } from "@playwright/test";
import { deleteAllBrews } from "../cleanup";
import {
  createMethodWithBrews,
  openMethodsDialog,
  uniqueName,
} from "./support";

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
