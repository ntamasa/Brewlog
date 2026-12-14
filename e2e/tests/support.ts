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

export async function createMethodWithBrews(
  page: Page,
  methodName: string,
  brews: { name: string; beanName: string; origin: string; brewDate: string }[],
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
        ...brew,
        methodId: method.id,
        roast: "LIGHT",
        rating: 3,
        notes: null,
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
  const { dialog, host } = await openMethodsDialog(page);
  await dialog
    .getByRole("button", { name: `Rename ${methodName}`, exact: true })
    .click();
  await dialog.locator("#rename").fill(newName);
  await dialog.locator("#rename").press("Enter");
  const step = host.locator("app-rename-step");
  await expect(step).toBeVisible();
  return { dialog, host, step };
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
