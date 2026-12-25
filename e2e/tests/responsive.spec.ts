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
