import { expect, test } from "@playwright/test";
import { deleteAllBrews } from "../cleanup";
import { uniqueName } from "./support";

function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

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
});
