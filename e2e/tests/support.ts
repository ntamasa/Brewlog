import { expect, type Page } from "@playwright/test";

export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now().toString(36)}`;
}

export const LONG_NAME = "ChemexSixCupClassicWoodCollarMorningBatchBrewerXLs";

export async function openMethodsDialog(page: Page) {
  await page.goto("/journal");
  await expect(page.getByRole("heading", { name: "Your brews" })).toBeVisible();
  await page.getByRole("button", { name: "Manage methods" }).click();
  const dialog = page.locator("mat-dialog-container");
  await expect(dialog.locator("li.m-row", { hasText: "Other" })).toBeVisible();
  return {
    dialog,
    host: dialog.locator("app-methods-dialog"),
    title: dialog.getByRole("heading", { name: "Brew methods" }),
  };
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
