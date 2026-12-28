import { expect, type Locator, type Page } from "@playwright/test";

export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now().toString(36)}`;
}

export const LONG_NAME = "ChemexSixCupClassicWoodCollarMorningBatchBrewerXLs";

// a design text style: Inter, 400, no letter spacing, with its size and line height
export async function expectBodyType(
  locator: Locator,
  size: string,
  lineHeight: string,
): Promise<void> {
  await expect(locator).toHaveCSS("font-family", /Inter/);
  await expect(locator).toHaveCSS("font-size", size);
  await expect(locator).toHaveCSS("font-weight", "400");
  await expect(locator).toHaveCSS("line-height", lineHeight);
  await expect(locator).toHaveCSS("letter-spacing", "normal");
}

// the element's box; fails the test when it has none (not rendered, or hidden)
export async function boxOf(locator: Locator): Promise<{
  x: number;
  y: number;
  width: number;
  height: number;
}> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("the element has no box");
  return box;
}

// the design's backdrop: exactly one backdrop is showing, and it has this colour
export async function expectBackdrop(
  page: Page,
  color = "rgba(43, 29, 22, 0.5)",
): Promise<void> {
  const showing = page.locator(".cdk-overlay-backdrop-showing");
  await expect
    .poll(() =>
      showing.evaluateAll((els) =>
        els.map((el) => getComputedStyle(el).backgroundColor),
      ),
    )
    .toEqual([color]);
}

// the design's shadow under a floating layer (DESIGN.md → Elevation & Depth)
export async function expectFloatShadow(layer: Locator): Promise<void> {
  await expect(layer).toHaveCSS(
    "box-shadow",
    /^color\(srgb 0\.1686\d* 0\.1137\d* 0\.0862\d* \/ 0\.35\) 0px 24px 64px -24px$/,
  );
}

// the popover look of a select list, date picker popup or menu: the design's float shadow, a 1px outline, 2px corners
export async function expectPopoverLook(layer: Locator): Promise<void> {
  await expectFloatShadow(layer);
  await expect(layer).toHaveCSS("border-top-width", "1px");
  await expect(layer).toHaveCSS("border-bottom-width", "1px");
  await expect(layer).toHaveCSS("border-top-color", "rgb(220, 210, 195)");
  await expect(layer).toHaveCSS("border-top-left-radius", "2px");
  await expect(layer).toHaveCSS("border-bottom-right-radius", "2px");
}

export function methodsContainer(page: Page): Locator {
  return page.locator(
    page.viewportSize()!.width < 768
      ? "mat-bottom-sheet-container"
      : "mat-dialog-container",
  );
}

// below 768 px the methods sheet slides up: wait until its open animation has ended
export async function waitForSheetSettled(page: Page): Promise<void> {
  if (page.viewportSize()!.width >= 768) return;
  await page.waitForFunction(async () => {
    const el = document.querySelector<HTMLElement>(
      "mat-bottom-sheet-container",
    );
    if (!el) return false;
    const root = el.closest<HTMLElement>(".cdk-overlay-pane") ?? el;
    // finished animations with fill "forwards" stay listed, so only running ones count
    const running = () =>
      root
        .getAnimations({ subtree: true })
        .filter((animation) => animation.playState === "running");
    for (;;) {
      await Promise.all(
        running().map((animation) => animation.finished.catch(() => undefined)),
      );
      const frame = async () => {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve()),
        );
        return {
          animations: running().length,
          rect: el.getBoundingClientRect(),
        };
      };
      const first = await frame();
      const second = await frame();
      if (
        first.animations === 0 &&
        second.animations === 0 &&
        first.rect.top === second.rect.top &&
        first.rect.height === second.rect.height
      ) {
        return true;
      }
    }
  });
}

export async function openMethodsDialog(page: Page) {
  await page.goto("/journal");
  await expect(page.getByRole("heading", { name: "Your brews" })).toBeVisible();
  await page.getByRole("button", { name: "Manage methods" }).click();
  const dialog = methodsContainer(page);
  await expect(dialog.locator("li.m-row", { hasText: "Other" })).toBeVisible();
  await waitForSheetSettled(page);
  return {
    dialog,
    host: dialog.locator("app-methods-dialog"),
    title: dialog.getByRole("heading", { name: "Brew methods" }),
    scroller:
      page.viewportSize()!.width < 768
        ? dialog
        : dialog.locator(".mat-mdc-dialog-surface"),
  };
}

export async function createMethodWithBrews(
  page: Page,
  methodName: string,
  brews: {
    name: string;
    beanName: string;
    origin: string;
    brewDate: string;
    notes?: string;
  }[],
): Promise<{ id: number; name: string; brewIds: number[] }> {
  const created = await page.request.post("/api/methods", {
    data: { name: methodName },
  });
  expect(created.status()).toBe(201);
  const method = (await created.json()) as { id: number; name: string };
  const brewIds: number[] = [];
  for (const brew of brews) {
    const response = await page.request.post("/api/brews", {
      data: {
        notes: null,
        ...brew,
        methodId: method.id,
        roast: "LIGHT",
        rating: 3,
      },
    });
    expect(response.status()).toBe(201);
    brewIds.push(((await response.json()) as { id: number }).id);
  }
  return { id: method.id, name: method.name, brewIds };
}

export async function openRenameStep(
  page: Page,
  methodName: string,
  newName: string,
) {
  const { dialog, host, scroller } = await openMethodsDialog(page);
  await dialog
    .getByRole("button", { name: `Rename ${methodName}`, exact: true })
    .click();
  await dialog.locator("#rename").fill(newName);
  await dialog.locator("#rename").press("Enter");
  const step = host.locator("app-rename-step");
  await expect(step).toBeVisible();
  return { dialog, host, step, scroller };
}

export async function ensureLongNameMethod(page: Page): Promise<number> {
  const listed = await page.request.get("/api/methods");
  expect(listed.status()).toBe(200);
  const methods = (await listed.json()) as { id: number; name: string }[];
  const existing = methods.find((method) => method.name === LONG_NAME);
  if (existing) return existing.id;
  const created = await page.request.post("/api/methods", {
    data: { name: LONG_NAME },
  });
  expect(created.status()).toBe(201);
  const body = (await created.json()) as { id: number };
  return body.id;
}

// the buttons, given top to bottom, are one per row, 8 px apart, each as wide as the bottom sheet
// minus 24 px on both sides, with every label on one line (R68)
export async function expectStacked(
  page: Page,
  buttons: Locator[],
): Promise<void> {
  const sheet = page.locator("mat-bottom-sheet-container");
  let above: Locator | null = null;
  for (const button of buttons) {
    await expect
      .poll(async () => {
        const box = await button.boundingBox();
        const sheetBox = await sheet.boundingBox();
        if (!box || !sheetBox) return false;
        return (
          Math.abs(box.x - (sheetBox.x + 24)) <= 1 &&
          Math.abs(box.width - (sheetBox.width - 48)) <= 1
        );
      })
      .toBe(true);
    if (above) {
      await expect
        .poll(async () => {
          const upper = await above!.boundingBox();
          const lower = await button.boundingBox();
          if (!upper || !lower) return false;
          return Math.abs(upper.y + upper.height + 8 - lower.y) <= 1;
        })
        .toBe(true);
    }
    await expectOneLine(button.locator(".mdc-button__label"));
    above = button;
  }
}

// everything in the element, its text and a spinner before it, sits on one line
export async function expectOneLine(locator: Locator): Promise<void> {
  const rects = await locator.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return Array.from(range.getClientRects()).map(({ top, bottom }) => ({
      top,
      bottom,
    }));
  });
  expect(rects.length).toBeGreaterThan(0);
  // a second line starts below the first one's bottom
  expect(Math.max(...rects.map((rect) => rect.top))).toBeLessThan(
    Math.min(...rects.map((rect) => rect.bottom)),
  );
}

// Material's ring is the ::before of the button's own .mat-focus-indicator span
export const ringOf = (button: Locator) =>
  button.evaluate((el) => {
    const s = getComputedStyle(
      el.querySelector(".mat-focus-indicator")!,
      "::before",
    );
    return {
      display: s.display,
      content: s.content,
      width: s.borderTopWidth,
      style: s.borderTopStyle,
      color: s.borderTopColor,
      marginTop: s.marginTop,
    };
  });

// deletes the brews, then the method
export async function removeWithBrews(
  page: Page,
  method: { id: number; brewIds: number[] },
): Promise<void> {
  for (const id of method.brewIds) {
    const deleted = await page.request.delete(`/api/brews/${id}`);
    expect(deleted.status()).toBe(204);
  }
  const removed = await page.request.post(`/api/methods/${method.id}/delete`, {
    data: { reassignments: [] },
  });
  expect(removed.status()).toBe(200);
}
