import { expect, test } from "@playwright/test";
import { deleteAllBrews } from "../cleanup";
import { openMethodsDialog, uniqueName } from "./support";

function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

test.describe("methods over the phone form sheet", () => {
  test("the methods opened from the form sheet look like the methods bottom sheet and leave the form open", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName("R65");
    await page.goto("/journal");
    await page.locator('button.mat-mdc-fab[aria-label="Add brew"]').click();
    await page.locator("#name").fill(name);
    await page.getByRole("combobox", { name: "Brew method" }).click();
    await page.getByRole("option", { name: "Manage methods…" }).click();

    const dialog = page.locator(".brewlog-sheet-dialog mat-dialog-container");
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

    // nothing is saved: the form's Cancel, then Discard
    await page
      .locator("mat-bottom-sheet-container")
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await page.getByRole("button", { name: "Discard", exact: true }).click();
  });

  test("phone: the toast after a method delete leaves Done free to tap", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const method = uniqueName("Toast");
    const created = await page.request.post("/api/methods", {
      data: { name: method },
    });
    expect(created.status()).toBe(201);
    const id = ((await created.json()) as { id: number }).id;
    try {
      const name = uniqueName("R65");
      await page.goto("/journal");
      await page.locator('button.mat-mdc-fab[aria-label="Add brew"]').click();
      await page.locator("#name").fill(name);
      await page.getByRole("combobox", { name: "Brew method" }).click();
      await page.getByRole("option", { name: "Manage methods…" }).click();

      const dialog = page.locator(".brewlog-sheet-dialog mat-dialog-container");
      await dialog
        .getByRole("button", { name: `Delete ${method}`, exact: true })
        .click();
      await dialog
        .getByRole("button", { name: "Delete method", exact: true })
        .click();

      const toast = page.locator("mat-snack-bar-container");
      await expect(toast).toContainText(`“${method}” deleted`);
      const bottom = async () => {
        const box = await toast.boundingBox();
        return box ? box.y + box.height : null;
      };
      await expect.poll(bottom).toBeGreaterThanOrEqual(747);
      await expect.poll(bottom).toBeLessThanOrEqual(749);
      const done = await dialog
        .getByRole("button", { name: "Done", exact: true })
        .boundingBox();
      expect(done).not.toBeNull();
      expect((await bottom())!).toBeLessThanOrEqual(done!.y);

      await dialog
        .getByRole("button", { name: "Done" })
        .click({ timeout: 2000 });
      await expect(dialog).toHaveCount(0);
      await expect(page.locator("#name")).toHaveValue(name);

      // nothing is saved: the form's Cancel, then Discard
      await page
        .locator("mat-bottom-sheet-container")
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      await page.getByRole("button", { name: "Discard", exact: true }).click();
    } finally {
      const removed = await page.request.post(`/api/methods/${id}/delete`, {
        data: { reassignments: [] },
      });
      expect([200, 404]).toContain(removed.status());
    }
  });

  test("desktop: the toast stays at the bottom of the screen", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const method = uniqueName("Toast");
    const created = await page.request.post("/api/methods", {
      data: { name: method },
    });
    expect(created.status()).toBe(201);
    const id = ((await created.json()) as { id: number }).id;
    try {
      const { dialog } = await openMethodsDialog(page);
      await dialog
        .getByRole("button", { name: `Delete ${method}`, exact: true })
        .click();
      await dialog
        .getByRole("button", { name: "Delete method", exact: true })
        .click();

      const toast = page.locator("mat-snack-bar-container");
      await expect(toast).toContainText(`“${method}” deleted`);
      await expect
        .poll(async () => {
          const box = await toast.boundingBox();
          return box ? box.y + box.height : null;
        })
        .toBeGreaterThan(852);
    } finally {
      const removed = await page.request.post(`/api/methods/${id}/delete`, {
        data: { reassignments: [] },
      });
      expect([200, 404]).toContain(removed.status());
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
