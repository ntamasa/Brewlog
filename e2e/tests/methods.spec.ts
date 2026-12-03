import { expect, test, type Page } from "@playwright/test";
import { uniqueName } from "./support";

test.describe("brew methods", () => {
  test("adds a method from the journal and refuses the same name again", async ({
    page,
  }) => {
    const name = uniqueName("Chemex");
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Manage methods" }).click();
    const dialog = page.locator("mat-dialog-container");
    const add = dialog.getByRole("button", { name: "Add", exact: true });

    await dialog.locator("#new-m").fill(name);
    await add.click();

    await expect(page.locator("mat-snack-bar-container")).toContainText(
      `“${name}” added`,
    );
    await expect(dialog.locator("li.m-row", { hasText: name })).toContainText(
      "0 brews · added by you",
    );

    await dialog.locator("#new-m").fill(name);
    await add.click();

    await expect(dialog).toContainText(
      `“${name}” already exists. Method names must be unique.`,
    );
  });

  async function openMethodsDialog(page: Page) {
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Manage methods" }).click();
    const dialog = page.locator("mat-dialog-container");
    await expect(
      dialog.locator("li.m-row", { hasText: "Other" }),
    ).toBeVisible();
    return {
      dialog,
      host: dialog.locator("app-methods-dialog"),
      title: dialog.getByRole("heading", { name: "Brew methods" }),
    };
  }

  test("desktop: the dialog content is inset 32 px from the dialog edge", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const { dialog, host, title } = await openMethodsDialog(page);

    await expect(host).toHaveCSS("padding-top", "32px");
    await expect(host).toHaveCSS("padding-right", "32px");
    await expect(host).toHaveCSS("padding-bottom", "32px");
    await expect(host).toHaveCSS("padding-left", "32px");
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        const titleBox = await title.boundingBox();
        if (!box || !titleBox) return false;
        return (
          Math.abs(titleBox.x - box.x - 32) <= 1 && titleBox.y - box.y >= 32
        );
      })
      .toBe(true);
  });

  test("phone: the dialog content is inset 24 px from the dialog edge", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const { dialog, host, title } = await openMethodsDialog(page);

    await expect(host).toHaveCSS("padding-top", "24px");
    await expect(host).toHaveCSS("padding-right", "24px");
    await expect(host).toHaveCSS("padding-bottom", "24px");
    await expect(host).toHaveCSS("padding-left", "24px");
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        const titleBox = await title.boundingBox();
        if (!box || !titleBox) return false;
        return Math.abs(titleBox.x - box.x - 24) <= 1;
      })
      .toBe(true);
  });

  test("the phone inset does not leak to desktop and the desktop inset not to phone", async ({
    page,
  }, testInfo) => {
    const { host } = await openMethodsDialog(page);

    if (testInfo.project.name === "desktop") {
      await expect(host).not.toHaveCSS("padding-left", "24px");
    } else {
      await expect(host).not.toHaveCSS("padding-left", "32px");
    }
  });
});
