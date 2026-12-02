import { expect, test } from "@playwright/test";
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
    await expect(
      dialog.locator("li.m-row", { hasText: name }),
    ).toContainText("0 brews · added by you");

    await dialog.locator("#new-m").fill(name);
    await add.click();

    await expect(dialog).toContainText(
      `“${name}” already exists. Method names must be unique.`,
    );
  });
});
