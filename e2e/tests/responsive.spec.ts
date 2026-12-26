import { expect, test, type Locator, type Page } from "@playwright/test";
import { deleteAllBrews } from "../cleanup";
import {
  createMethodWithBrews,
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
  }

  // the one container that holds `view`, once its opening animation has ended
  async function settledContainer(page: Page, view: string): Promise<Locator> {
    const box = page
      .locator("mat-bottom-sheet-container, mat-dialog-container, mat-sidenav")
      .filter({ has: page.locator(view) });
    await expect(box).toHaveCount(1);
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
});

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
