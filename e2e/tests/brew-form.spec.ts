import { execSync } from "node:child_process";
import path from "node:path";
import { test, expect, type Locator, type Page } from "@playwright/test";
import {
  boxOf,
  ensureLongNameMethod,
  expectBackdrop,
  expectBodyType,
  expectFloatShadow,
  expectOneLine,
  expectPopoverLook,
  expectStacked,
  LONG_NAME,
  ringOf,
  uniqueName,
  waitForSheetSettled,
} from "./support";

const repoRoot = path.resolve(__dirname, "..", "..");

// Desktop shows "+ Add brew" in the header, phone shows the FAB; the other one is hidden.
function addBrewTriggers(page: Page): { header: Locator; fab: Locator } {
  return {
    header: page.locator(".app-header button", { hasText: "Add brew" }),
    fab: page.locator('button.mat-mdc-fab[aria-label="Add brew"]'),
  };
}

function isPhone(testName: string): boolean {
  return testName === "phone";
}

// the form is in a bottom sheet below 768 px and in the drawer from 768 px
function formPanel(page: Page, phone: boolean): Locator {
  return page.locator(phone ? "mat-bottom-sheet-container" : "mat-sidenav");
}

// open, with its opening animation ended
async function expectFormOpen(page: Page, phone: boolean): Promise<void> {
  const panel = formPanel(page, phone);
  if (phone) {
    await expect(panel).toBeVisible();
    await waitForSheetSettled(page);
    return;
  }
  await expect(panel).toHaveClass(/mat-drawer-opened/);
  await expect(panel).not.toHaveClass(/mat-drawer-animating/);
}

// the closed sheet leaves the page; the closed drawer stays in it
async function expectFormClosed(page: Page, phone: boolean): Promise<void> {
  const panel = formPanel(page, phone);
  if (phone) await expect(panel).toHaveCount(0);
  else await expect(panel).not.toHaveClass(/mat-drawer-opened/);
}

// the create form, opened from the journal: the FAB on phone, "+ Add brew" on desktop
async function openFormFromJournal(
  page: Page,
  phone: boolean,
): Promise<Locator> {
  const { header, fab } = addBrewTriggers(page);
  await page.goto("/journal");
  await (phone ? fab : header).click();
  await expectFormOpen(page, phone);
  return formPanel(page, phone);
}

// a brew saved, then its edit form opened from the journal card's menu; every PATCH and POST
// to /api/brews waits until release() is called
async function openHeldEditForm(
  page: Page,
  name: string,
): Promise<{ panel: Locator; id: number; release: () => void }> {
  const methods: { id: number; name: string }[] = await (
    await page.request.get("/api/methods")
  ).json();
  const otherId = methods.find((method) => method.name === "Other")?.id;
  expect(otherId).toBeDefined();
  const seeded = await page.request.post("/api/brews", {
    data: {
      name,
      beanName: "AA Kiambu",
      origin: "Kenya",
      methodId: otherId,
      roast: "LIGHT",
      rating: 5,
      brewDate: "2026-10-25",
      notes: null,
    },
  });
  expect(seeded.status()).toBe(201);
  const id = ((await seeded.json()) as { id: number }).id;

  let waiting: (() => void)[] = [];
  await page.route(/\/api\/brews(\/\d+)?$/, async (route) => {
    if (!["PATCH", "POST"].includes(route.request().method()))
      return route.continue();
    await new Promise<void>((resolve) => waiting.push(resolve));
    await route.continue();
  });
  const release = () => {
    waiting.forEach((resolve) => resolve());
    waiting = [];
  };

  await page.goto(`/journal?q=${encodeURIComponent(name)}`);
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Edit brew" }).click();
  await expectFormOpen(page, true);
  return { panel: formPanel(page, true), id, release };
}

// the buttons stacked at 390 px, again at 320 px, and back at 390 px
async function stackedAtBothWidths(
  page: Page,
  buttons: Locator[],
): Promise<void> {
  await expectStacked(page, buttons);
  await page.setViewportSize({ width: 320, height: 844 });
  await expectStacked(page, buttons);
  await page.setViewportSize({ width: 390, height: 844 });
}

test.describe("brew form", () => {
  test("logs a brew from the journal and keeps it after a backend restart", async ({
    page,
  }, testInfo) => {
    const name = uniqueName("Kenyan Morning");
    const { header, fab } = addBrewTriggers(page);
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();

    if (isPhone(testInfo.project.name)) {
      await expect(fab).toBeVisible();
      await expect(header).toBeHidden();
    } else {
      await expect(header).toBeVisible();
      await expect(fab).toBeHidden();
    }

    await (isPhone(testInfo.project.name) ? fab : header).click();
    const phone = isPhone(testInfo.project.name);
    const drawer = formPanel(page, phone);
    await expectFormOpen(page, phone);
    await expect(
      drawer.getByRole("heading", { name: "Log a brew" }),
    ).toBeVisible();

    await drawer.getByLabel("Brew name", { exact: true }).fill(name);
    await drawer.getByLabel("Bean name", { exact: true }).fill("AA Kiambu");
    await drawer.getByLabel("Origin", { exact: true }).fill("Kenya");
    await drawer.getByRole("combobox").click();
    await page.getByRole("option", { name: "Pour Over", exact: true }).click();
    await drawer.locator("mat-button-toggle", { hasText: "Light" }).click();
    await drawer
      .getByRole("radiogroup", { name: "Rating" })
      .locator("label")
      .nth(4)
      .click();
    await expect(drawer).toContainText("5 of 5");
    await drawer.getByRole("button", { name: "Add to journal" }).click();

    await expect(
      page.getByText(`“${name}” saved to your journal`),
    ).toBeVisible();
    const bar = page.locator("mat-snack-bar-container");
    await expect(bar).toContainText(`“${name}” saved to your journal`);
    await expect(
      bar.locator('mat-icon[data-mat-icon-name="check"]'),
    ).toBeVisible();
    await expectFormClosed(page, phone);
    await expect(
      page.locator("app-brew-card h3", { hasText: name }),
    ).toBeVisible();

    execSync("docker compose restart backend", {
      cwd: repoRoot,
      stdio: "pipe",
    });
    await expect
      .poll(async () => (await page.request.get("/api/brews")).status(), {
        timeout: 60_000,
      })
      .toBe(200);

    await page.reload();
    await expect(
      page.locator("app-brew-card h3", { hasText: name }),
    ).toBeVisible();
  });

  test("places the form drawer at the viewport edge when the journal is scrolled", async ({
    page,
  }, testInfo) => {
    test.skip(
      isPhone(testInfo.project.name),
      "the phone form is a bottom sheet",
    );
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    await page.addStyleTag({
      content: "main.container { min-height: 300vh; }",
    });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

    const header = await page.locator(".app-header").boundingBox();
    expect(header!.y).toBe(0);

    const { header: headerAdd } = addBrewTriggers(page);
    await headerAdd.click();

    const drawer = page.locator("mat-sidenav");
    await expect(
      drawer.getByRole("heading", { name: "Log a brew" }),
    ).toBeVisible();
    const viewport = page.viewportSize()!;
    await expect
      .poll(async () => {
        const box = await drawer.boundingBox();
        const clientWidth = await page.evaluate(
          () => document.documentElement.clientWidth,
        );
        return (
          box && {
            y: box.y,
            height: box.height,
            width: box.width,
            rightEdge: Math.round(box.x + box.width) === clientWidth,
          }
        );
      })
      .toEqual({ y: 0, height: viewport.height, width: 520, rightEdge: true });
  });

  test("draws outlined fields with labels above, hairline dividers and the method chevron", async ({
    page,
  }, testInfo) => {
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    const { header, fab } = addBrewTriggers(page);
    await (isPhone(testInfo.project.name) ? fab : header).click();

    const phone = isPhone(testInfo.project.name);
    const drawer = formPanel(page, phone);
    await expectFormOpen(page, phone);
    await expect(
      drawer.getByRole("heading", { name: "Log a brew" }),
    ).toBeVisible();

    const headBorder = await drawer
      .locator(".head")
      .evaluate((el) => getComputedStyle(el).borderBottom);
    expect(headBorder).toBe("1px solid rgb(220, 210, 195)");
    const footBorder = await drawer
      .locator(".foot")
      .evaluate((el) => getComputedStyle(el).borderTop);
    expect(footBorder).toBe("1px solid rgb(220, 210, 195)");

    const wrapper = drawer.locator(
      '[data-field="name"] .mat-mdc-text-field-wrapper',
    );
    const wrapperBackground = await wrapper.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(wrapperBackground).toBe("rgb(255, 253, 248)");
    const wrapperBox = await wrapper.boundingBox();
    expect(wrapperBox!.height).toBe(44);

    const label = await drawer.locator('label[for="name"]').boundingBox();
    expect(label!.y + label!.height).toBeLessThanOrEqual(wrapperBox!.y);
    await expect(drawer.locator(".mdc-floating-label")).toHaveCount(0);

    const arrow = drawer.locator(
      '[data-field="method"] .mat-mdc-select-arrow-wrapper',
    );
    expect(await arrow.evaluate((el) => getComputedStyle(el).display)).toBe(
      "none",
    );
    await expect(
      drawer.locator(
        '[data-field="method"] mat-icon[data-mat-icon-name="chevron-down"]',
      ),
    ).toBeVisible();
  });

  test("shows the method icon in the field, terracotta icons in the list and a bold selected option with a dot", async ({
    page,
  }, testInfo) => {
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    const { header, fab } = addBrewTriggers(page);
    await (isPhone(testInfo.project.name) ? fab : header).click();

    const phone = isPhone(testInfo.project.name);
    const drawer = formPanel(page, phone);
    await expect(
      drawer.getByRole("heading", { name: "Log a brew" }),
    ).toBeVisible();

    const panel = page.locator(".mat-mdc-select-panel");
    await drawer.getByRole("combobox").click();
    await page.getByRole("option", { name: "Pour Over", exact: true }).click();
    await expect(panel).toBeHidden();

    const fieldIcon = drawer.locator(
      '#method-btn .method-value mat-icon[data-mat-icon-name="pour-over"]',
    );
    await expect(fieldIcon).toBeVisible();
    expect(await fieldIcon.evaluate((el) => getComputedStyle(el).color)).toBe(
      "rgb(180, 83, 42)",
    );

    await drawer.getByRole("combobox").click();
    await expect(panel).toBeVisible();
    await expectPopoverLook(panel);
    expect(await panel.evaluate((el) => getComputedStyle(el).maxHeight)).toBe(
      "320px",
    );
    expect(
      await panel.evaluate((el) => el.scrollHeight > el.clientHeight),
    ).toBe(true);

    const pourOver = page.getByRole("option", {
      name: "Pour Over",
      exact: true,
    });
    expect(
      await pourOver.evaluate((el) => getComputedStyle(el).fontWeight),
    ).toBe("600");
    const dot = await pourOver.evaluate((el) => {
      const style = getComputedStyle(el, "::after");
      return { background: style.backgroundColor, width: style.width };
    });
    expect(dot).toEqual({ background: "rgb(180, 83, 42)", width: "6px" });

    const aeroPress = page.getByRole("option", {
      name: "AeroPress",
      exact: true,
    });
    expect(
      await aeroPress.evaluate((el) => getComputedStyle(el).fontWeight),
    ).toBe("400");
    const aeroLabel = aeroPress.locator(".mdc-list-item__primary-text");
    expect(
      await aeroLabel.evaluate((el) => getComputedStyle(el).fontSize),
    ).toBe("15px");
    expect(
      await aeroLabel.evaluate((el) => getComputedStyle(el).letterSpacing),
    ).toBe("normal");
    const aeroHeight = (await aeroPress.boundingBox())!.height;
    expect(Math.abs(aeroHeight - 40)).toBeLessThanOrEqual(0.5);
    const aeroIcon = aeroPress.locator("mat-icon");
    expect(await aeroIcon.evaluate((el) => getComputedStyle(el).color)).toBe(
      "rgb(180, 83, 42)",
    );

    expect(await panel.locator(".mat-pseudo-checkbox").count()).toBe(0);
  });

  test("the method list shows the focus ring only when opened with the keyboard", async ({
    page,
  }, testInfo) => {
    const phone = isPhone(testInfo.project.name);
    const drawer = await openFormFromJournal(page, phone);
    const select = drawer.locator("#method-btn");
    const panel = page.locator(".mat-mdc-select-panel");
    const active = page.locator(".mat-mdc-select-panel .mat-mdc-option-active");
    const pourOver = page.getByRole("option", {
      name: "Pour Over",
      exact: true,
    });

    // opened by click or tap: the highlighted option keeps its sunken fill and draws no ring
    await (phone ? select.tap() : select.click());
    await expect(active).toHaveCount(1);
    await expect(active).toHaveCSS("background-color", "rgb(239, 232, 220)");
    expect((await ringOf(active)).content).toBe("none");

    await pourOver.click();
    await expect(panel).toBeHidden();
    await (phone ? select.tap() : select.click());
    await expect(pourOver).toHaveClass(/mat-mdc-option-active/);
    await expect(active).toHaveCSS("background-color", "rgb(239, 232, 220)");
    expect((await ringOf(active)).content).toBe("none");
    await pourOver.click();
    await expect(panel).toBeHidden();

    // opened from the keyboard: the same highlighted option shows the ring
    await drawer.locator("#origin").focus();
    await page.keyboard.press("Tab");
    await expect(select).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(pourOver).toHaveClass(/mat-mdc-option-active/);
    await expect(active).toHaveCSS("background-color", "rgb(239, 232, 220)");
    const ring = await ringOf(active);
    expect({
      content: ring.content,
      width: ring.width,
      style: ring.style,
      color: ring.color,
    }).toEqual({
      content: '""',
      width: "2px",
      style: "solid",
      color: "rgb(180, 83, 42)",
    });
  });

  test("draws the roast as three equal segments and marks Light with no checkmark", async ({
    page,
  }, testInfo) => {
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    const { header, fab } = addBrewTriggers(page);
    await (isPhone(testInfo.project.name) ? fab : header).click();

    const phone = isPhone(testInfo.project.name);
    const drawer = formPanel(page, phone);
    await expectFormOpen(page, phone);

    const group = drawer.getByRole("radiogroup", { name: "Roast level" });
    const light = drawer.locator("mat-button-toggle", { hasText: "Light" });
    const toggles = [
      light,
      drawer.locator("mat-button-toggle", { hasText: "Medium" }),
      drawer.locator("mat-button-toggle", { hasText: "Dark" }),
    ];
    const groupBox = (await group.boundingBox())!;
    const boxes = [];
    for (const toggle of toggles) {
      boxes.push((await toggle.boundingBox())!);
    }

    for (const box of boxes) {
      expect(Math.abs(box.width - boxes[0].width)).toBeLessThanOrEqual(0.5);
    }
    const leftGap = boxes[0].x - groupBox.x;
    const rightGap =
      groupBox.x + groupBox.width - (boxes[2].x + boxes[2].width);
    expect(leftGap).toBeGreaterThanOrEqual(2.5);
    expect(leftGap).toBeLessThanOrEqual(3.5);
    expect(rightGap).toBeGreaterThanOrEqual(2.5);
    expect(rightGap).toBeLessThanOrEqual(3.5);
    expect(groupBox.height).toBe(44);

    await light.click();
    await expect(light).toHaveCSS("background-color", "rgb(43, 29, 22)");
    await expect(light).toHaveCSS("color", "rgb(250, 246, 238)");
    await expect(group.locator(".mat-pseudo-checkbox")).toHaveCount(0);
  });

  test("shows every form-field error with a 16 px alert icon and a 4 px gap", async ({
    page,
  }, testInfo) => {
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    const { header, fab } = addBrewTriggers(page);
    await (isPhone(testInfo.project.name) ? fab : header).click();

    const phone = isPhone(testInfo.project.name);
    const drawer = formPanel(page, phone);
    await expectFormOpen(page, phone);
    await drawer.getByRole("button", { name: "Add to journal" }).click();

    const nameError = drawer.locator('[data-field="name"] mat-error');
    await expect(nameError).toHaveText("Enter a brew name");
    await expect(nameError).toHaveCSS("display", "flex");
    await expect(nameError).toHaveCSS("column-gap", "4px");
    const nameIcon = nameError.locator("mat-icon");
    await expect(nameIcon).toHaveCSS("width", "16px");
    await expect(nameIcon).toHaveCSS("height", "16px");
    await expect(nameIcon).toHaveCSS("margin-top", "2px");
    await expect(nameIcon).toHaveCSS("flex-shrink", "0");

    const formFieldErrors = drawer.locator("mat-error.field-error");
    await expect(formFieldErrors).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      const error = formFieldErrors.nth(i);
      await expect(error).toHaveCSS("display", "flex");
      await expect(error).toHaveCSS("column-gap", "4px");
      const icon = error.locator("mat-icon");
      await expect(icon).toHaveCSS("width", "16px");
      await expect(icon).toHaveCSS("height", "16px");
      await expect(icon).toHaveCSS("flex-shrink", "0");
    }

    const roastError = drawer.locator('[data-field="roast"] p.field-error');
    await expect(roastError).toHaveText("Choose a roast level");
    await expect(roastError).toHaveCSS("display", "flex");
    await expect(roastError).toHaveCSS("column-gap", "4px");
    const roastIcon = roastError.locator("mat-icon");
    await expect(roastIcon).toHaveCSS("width", "16px");
    await expect(roastIcon).toHaveCSS("height", "16px");
    await expect(roastIcon).toHaveCSS("margin-top", "2px");
  });

  test("closes only the method listbox on Esc and keeps the drawer open with the typed name", async ({
    page,
  }, testInfo) => {
    const name = uniqueName("Esc");
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    const { header, fab } = addBrewTriggers(page);
    await (isPhone(testInfo.project.name) ? fab : header).click();

    const phone = isPhone(testInfo.project.name);
    const drawer = formPanel(page, phone);
    await expect(
      drawer.getByRole("heading", { name: "Log a brew" }),
    ).toBeVisible();
    await drawer.getByLabel("Brew name", { exact: true }).fill(name);
    await drawer.getByRole("combobox").click();
    const panel = page.locator(".mat-mdc-select-panel");
    await expect(panel).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(panel).toBeHidden();
    await expect(
      drawer.getByRole("heading", { name: "Log a brew" }),
    ).toBeVisible();
    await expectFormOpen(page, phone);
    await expect(drawer.getByLabel("Brew name", { exact: true })).toHaveValue(
      name,
    );
  });

  test("opens one form for a double Enter and a new one when it is reopened while closing", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "the header's Add brew is desktop only",
    );
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    const { header } = addBrewTriggers(page);
    const drawer = page.locator("mat-sidenav");
    const brewName = drawer.getByLabel("Brew name", { exact: true });

    await header.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(brewName).toBeFocused();
    await expect(page.locator("app-brew-form")).toHaveCount(1);

    await page.keyboard.press("Escape");
    await page.keyboard.press("Enter");
    await expect(brewName).toBeFocused();
    await expect(page.locator("app-brew-form")).toHaveCount(1);
    await expect(drawer).toHaveClass(/mat-drawer-opened/);

    await page.keyboard.press("Escape");
    await expect(page.locator("app-brew-form")).toHaveCount(0);
    await expect(header).toBeFocused();
  });

  test("sets the form's fields in body-md and its hints and errors in body-sm", async ({
    page,
  }, testInfo) => {
    const phone = isPhone(testInfo.project.name);
    const panel = await openFormFromJournal(page, phone);

    await expect(
      panel.locator('[data-field="name"] .mat-mdc-text-field-wrapper'),
    ).toHaveCSS("height", "44px");
    await expectBodyType(panel.locator("#name"), "15px", "24px");
    await expectBodyType(panel.locator("#notes"), "15px", "24px");
    await expectBodyType(
      panel.locator("mat-select#method-btn"),
      "15px",
      "24px",
    );
    await expectBodyType(
      panel.locator('[data-field="name"] mat-hint'),
      "13px",
      "19.5px",
    );

    await panel.getByRole("button", { name: "Add to journal" }).click();
    await expectBodyType(
      panel.locator('[data-field="name"] mat-error'),
      "13px",
      "19.5px",
    );
  });

  test("keeps the Brew name hint on one line in the drawer", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");

    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const panel = await openFormFromJournal(page, false);
      const hint = panel.locator('[data-field="name"] mat-hint');

      await expect
        .poll(async () => {
          const box = await hint.boundingBox();
          return Math.abs(box!.width - 455) <= 1;
        })
        .toBe(true);
      await expectOneLine(hint);
    }
  });

  test("keeps the Brew method field 44 px high once a method is picked", async ({
    page,
  }, testInfo) => {
    const phone = isPhone(testInfo.project.name);
    const form = await openFormFromJournal(page, phone);
    const field = form.locator(
      '[data-field="method"] .mat-mdc-text-field-wrapper',
    );
    const roast = form.locator('[data-field="roast"]');
    const selectPanel = page.locator(".mat-mdc-select-panel");
    const distanceToRoast = async () =>
      (await boxOf(roast)).y - (await boxOf(field)).y;

    await expect
      .poll(async () => Math.abs((await boxOf(field)).height - 44) <= 1)
      .toBe(true);
    const before = await distanceToRoast();

    await form.getByRole("combobox", { name: "Brew method" }).click();
    await page.getByRole("option", { name: "Pour Over", exact: true }).click();
    await expect(selectPanel).toBeHidden();

    await expect
      .poll(async () => Math.abs((await boxOf(field)).height - 44) <= 1)
      .toBe(true);
    await expect
      .poll(async () => Math.abs((await distanceToRoast()) - before) <= 1)
      .toBe(true);
    const fieldBox = await boxOf(field);
    const fieldMiddle = fieldBox.y + fieldBox.height / 2;
    for (const selector of [
      '[data-field="method"] .method-value mat-icon',
      '[data-field="method"] .method-value > span',
    ]) {
      await expect
        .poll(async () => {
          const box = await boxOf(form.locator(selector));
          return Math.abs(box.y + box.height / 2 - fieldMiddle) <= 1;
        })
        .toBe(true);
    }
  });

  test("keeps the Brew method field 44 px high with a long method name", async ({
    page,
  }, testInfo) => {
    const phone = isPhone(testInfo.project.name);
    const longId = await ensureLongNameMethod(page);
    try {
      const form = await openFormFromJournal(page, phone);
      const field = form.locator(
        '[data-field="method"] .mat-mdc-text-field-wrapper',
      );
      const selectPanel = page.locator(".mat-mdc-select-panel");

      await form.getByRole("combobox", { name: "Brew method" }).click();
      await page.getByRole("option", { name: LONG_NAME, exact: true }).click();
      await expect(selectPanel).toBeHidden();

      await expect
        .poll(async () => Math.abs((await boxOf(field)).height - 44) <= 1)
        .toBe(true);
    } finally {
      const removed = await page.request.post(`/api/methods/${longId}/delete`, {
        data: { reassignments: [] },
      });
      expect(removed.status()).toBe(200);
    }
  });

  test("shows the busy Saving button with its spinner, keeps the disabled fields in their normal look and blocks Cancel and Close without saving", async ({
    page,
  }, testInfo) => {
    await page.route("**/api/brews", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await route.continue();
    });
    const name = uniqueName("Busy");
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    const { header, fab } = addBrewTriggers(page);
    await (isPhone(testInfo.project.name) ? fab : header).click();

    const phone = isPhone(testInfo.project.name);
    const drawer = formPanel(page, phone);
    await expect(
      drawer.getByRole("heading", { name: "Log a brew" }),
    ).toBeVisible();
    await drawer.getByLabel("Brew name", { exact: true }).fill(name);
    await drawer.getByLabel("Bean name", { exact: true }).fill("AA Kiambu");
    await drawer.getByLabel("Origin", { exact: true }).fill("Kenya");
    await drawer.getByRole("combobox").click();
    await page.getByRole("option", { name: "Pour Over", exact: true }).click();
    await drawer.locator("mat-button-toggle", { hasText: "Light" }).click();
    await drawer
      .getByRole("radiogroup", { name: "Rating" })
      .locator("label")
      .nth(4)
      .click();
    await expect(drawer).toContainText("5 of 5");

    const toggle = drawer.locator(
      '[data-field="date"] .mat-datepicker-toggle button',
    );
    const toggleColor = await toggle.evaluate(
      (el) => getComputedStyle(el).color,
    );
    await drawer.getByRole("button", { name: "Add to journal" }).click();

    const saving = drawer.getByRole("button", { name: "Saving…" });
    await expect(saving).toHaveCSS("background-color", "rgb(43, 29, 22)");
    await expect(saving).toHaveCSS("color", "rgb(250, 246, 238)");
    await expect(saving).toHaveCSS("opacity", "0.75");
    await expect(saving).toHaveCSS("cursor", "progress");
    const spinner = saving.locator(".spinner");
    await expect(spinner).toHaveCSS("display", "inline-block");
    await expect(spinner).toHaveCSS("width", "16px");
    await expect(spinner).toHaveCSS("height", "16px");
    await expect(spinner).toHaveCSS("border-top-color", "rgb(250, 246, 238)");
    await expect(spinner).toHaveCSS("margin-inline-end", "8px");

    await expect(drawer.locator("#name")).toHaveCSS("color", "rgb(43, 29, 22)");
    const outline = drawer.locator(
      '[data-field="name"] .mdc-notched-outline__leading',
    );
    await expect(outline).toHaveCSS("border-top-color", "rgb(220, 210, 195)");
    await expect(outline).toHaveCSS("border-top-width", "1px");
    await expect(
      drawer.locator('[data-field="name"] .mat-mdc-text-field-wrapper'),
    ).toHaveCSS("background-color", "rgb(255, 253, 248)");
    await expect(drawer.locator("#method-btn .method-value")).toHaveCSS(
      "color",
      "rgb(43, 29, 22)",
    );
    await expect(drawer.locator("#date")).toHaveCSS("color", "rgb(43, 29, 22)");

    const light = drawer.locator("mat-button-toggle", { hasText: "Light" });
    const medium = drawer.locator("mat-button-toggle", { hasText: "Medium" });
    const dark = drawer.locator("mat-button-toggle", { hasText: "Dark" });
    await expect(light).toHaveCSS("background-color", "rgb(43, 29, 22)");
    await expect(light).toHaveCSS("color", "rgb(250, 246, 238)");
    for (const other of [medium, dark]) {
      await expect(other).toHaveCSS("color", "rgb(43, 29, 22)");
      await expect(other).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    }
    for (const segment of [light, medium, dark]) {
      await expect(segment).toHaveClass(/mat-button-toggle-disabled/);
      await expect(segment.locator("button")).toBeDisabled();
    }
    await expect(light).toHaveClass(/mat-button-toggle-checked/);
    await expect(medium).not.toHaveClass(/mat-button-toggle-checked/);
    await expect(dark).not.toHaveClass(/mat-button-toggle-checked/);

    await expect(toggle).toHaveCSS("opacity", "1");
    await expect(toggle).toHaveCSS("color", toggleColor);

    const cancel = drawer.getByRole("button", { name: "Cancel" });
    const close = drawer.getByRole("button", { name: "Close without saving" });
    for (const blocked of [cancel, close]) {
      await expect(blocked).toHaveAttribute("aria-disabled", "true");
      await expect(blocked).toHaveAttribute("tabindex", "-1");
      await expect(blocked).toHaveCSS("opacity", "0.75");
      await expect(blocked).toHaveCSS("pointer-events", "none");
      await expect(blocked).not.toHaveAttribute("aria-busy");
    }

    await expect(
      page.getByText(`“${name}” saved to your journal`),
    ).toBeVisible();
  });

  test("keeps the disabled next-month arrow of the date picker in Material's grey", async ({
    page,
  }, testInfo) => {
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    const { header, fab } = addBrewTriggers(page);
    await (isPhone(testInfo.project.name) ? fab : header).click();

    const phone = isPhone(testInfo.project.name);
    const drawer = formPanel(page, phone);
    await expect(
      drawer.getByRole("heading", { name: "Log a brew" }),
    ).toBeVisible();

    // The browser's own serialisation of on-surface at 38%.
    const grey = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color =
        "color-mix(in srgb, rgb(43, 29, 22) 38%, transparent)";
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });

    await drawer
      .locator('[data-field="date"] .mat-datepicker-toggle button')
      .click();
    const next = page.locator(".mat-calendar-next-button");
    await expect(next).toBeDisabled();
    await expect(next).toHaveCSS("opacity", "1");
    await expect(next).toHaveCSS("color", grey);
  });
  test("the form's title and labels are on-surface", async ({
    page,
  }, testInfo) => {
    const phone = isPhone(testInfo.project.name);
    const drawer = await openFormFromJournal(page, phone);
    await drawer.getByRole("combobox").click();
    await page
      .getByRole("option", { name: "Add new method…", exact: true })
      .click();

    const espresso = "rgb(43, 29, 22)";
    await expect(drawer.getByRole("heading", { name: "Log a brew" })).toHaveCSS(
      "color",
      espresso,
    );
    await expect(
      drawer.locator(".field-label", { hasText: "New method name" }),
    ).toHaveCSS("color", espresso);
    const labels = drawer.locator(".field-label");
    for (const label of await labels.all())
      await expect(label).toHaveCSS("color", espresso);
    await expect(drawer.getByText("Not rated", { exact: true })).toHaveCSS(
      "color",
      espresso,
    );
    await expect(
      drawer.getByText("Everything is required except tasting notes."),
    ).toHaveCSS("color", "rgb(107, 90, 78)");
  });

  test("the date picker's popup has an outline, 2 px corners and the float shadow", async ({
    page,
  }, testInfo) => {
    const drawer = await openFormFromJournal(
      page,
      isPhone(testInfo.project.name),
    );

    await drawer
      .locator('[data-field="date"] .mat-datepicker-toggle button')
      .click();
    await expectPopoverLook(page.locator(".mat-datepicker-content"));
  });

  test("gives the phone form sheet the design's backdrop and shadow, named Log a brew", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name));
    const { fab } = addBrewTriggers(page);
    await page.goto("/journal");
    await fab.click();
    await expectFormOpen(page, true);

    await expectBackdrop(page);
    await expectFloatShadow(formPanel(page, true));
    await expect(
      page.getByRole("dialog", { name: "Log a brew" }),
    ).toBeVisible();
  });
  test("scrolls only the body of the form, and the head and foot stay on screen", async ({
    page,
  }, testInfo) => {
    const phone = isPhone(testInfo.project.name);
    const panel = await openFormFromJournal(page, phone);
    const head = panel.locator(".head");
    const body = panel.locator(".body");
    const foot = panel.locator(".foot");
    const headBefore = await head.boundingBox();
    expect(headBefore).not.toBeNull();

    await panel.getByRole("button", { name: "Add to journal" }).click();
    await panel
      .locator(".banner-error a", {
        hasText: "Choose a rating from 1 to 5 beans",
      })
      .click();

    await expect(panel.locator('[data-field="rating"]')).toBeInViewport();
    expect(await panel.evaluate((el) => el.scrollTop)).toBe(0);
    expect(
      await panel.evaluate((el) => el.scrollHeight - el.clientHeight),
    ).toBeLessThanOrEqual(1);
    expect(await body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    const headAfter = await head.boundingBox();
    expect(Math.abs(headAfter!.y - headBefore!.y)).toBeLessThanOrEqual(1);
    const footBox = await foot.boundingBox();
    const viewport = page.viewportSize()!;
    expect(
      Math.abs(footBox!.y + footBox!.height - viewport.height),
    ).toBeLessThanOrEqual(1);
  });

  test("gives the phone form its head, body and foot paddings, with the title and field 24 px in", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name));
    const panel = await openFormFromJournal(page, true);

    await expect(panel.locator(".head")).toHaveCSS(
      "padding",
      "8px 16px 16px 24px",
    );
    await expect(panel.locator(".body")).toHaveCSS("padding", "24px");
    await expect(panel.locator(".foot")).toHaveCSS("padding", "16px 24px 24px");

    const sheet = (await panel.boundingBox())!;
    const title = (await panel
      .getByRole("heading", { name: "Log a brew" })
      .boundingBox())!;
    const field = (await panel
      .locator("mat-form-field")
      .first()
      .boundingBox())!;
    const close = (await panel
      .getByRole("button", { name: "Close without saving" })
      .boundingBox())!;
    expect(Math.abs(title.x - sheet.x - 24)).toBeLessThanOrEqual(1);
    expect(Math.abs(field.x - sheet.x - 24)).toBeLessThanOrEqual(1);
    expect(Math.abs(field.width - 342)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(sheet.x + sheet.width - (close.x + close.width) - 16),
    ).toBeLessThanOrEqual(1);
  });

  test("makes the phone form sheet 90% of the viewport high, also on a tall viewport", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name));
    const panel = await openFormFromJournal(page, true);

    const sheet = (await panel.boundingBox())!;
    expect(Math.abs(sheet.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(sheet.width - 390)).toBeLessThanOrEqual(1);
    expect(Math.abs(sheet.height - 759.6)).toBeLessThanOrEqual(1);
    expect(Math.abs(sheet.y + sheet.height - 844)).toBeLessThanOrEqual(1);

    await page.setViewportSize({ width: 390, height: 2000 });
    await expect
      .poll(async () => Math.abs((await panel.boundingBox())!.height - 1800))
      .toBeLessThanOrEqual(1);
    const tall = (await panel.boundingBox())!;
    expect(Math.abs(tall.y + tall.height - 2000)).toBeLessThanOrEqual(1);
  });

  test("keeps the desktop form's head, body and foot paddings", async ({
    page,
  }, testInfo) => {
    test.skip(isPhone(testInfo.project.name));
    const panel = await openFormFromJournal(page, false);

    await expect(panel.locator(".head")).toHaveCSS("padding", "24px 32px");
    await expect(panel.locator(".body")).toHaveCSS("padding", "32px");
    await expect(panel.locator(".foot")).toHaveCSS("padding", "16px 32px");
  });
  test("stacks Add to journal above Cancel at full width on phone", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name));
    const panel = await openFormFromJournal(page, true);
    const add = () => panel.getByRole("button", { name: "Add to journal" });
    const cancel = () =>
      panel.getByRole("button", { name: "Cancel", exact: true });

    await expectStacked(page, [add(), cancel()]);
    await page.setViewportSize({ width: 320, height: 844 });
    await expectStacked(page, [add(), cancel()]);
  });

  test("keeps the quick-add box inside the form, with Add beside its input and Cancel beside its help text", async ({
    page,
  }, testInfo) => {
    const phone = isPhone(testInfo.project.name);
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") posts.push(request.url());
    });
    const panel = await openFormFromJournal(page, phone);
    await panel.getByRole("combobox").click();
    await page
      .getByRole("option", { name: "Add new method…", exact: true })
      .click();

    const box = panel.locator(".add-method");
    const input = box.locator(".mat-mdc-text-field-wrapper");
    const help = box.locator(".field-help");
    const add = box.getByRole("button", { name: "Add", exact: true });
    const cancel = box.getByRole("button", { name: "Cancel", exact: true });
    const body = panel.locator(".body");
    const pad = phone ? 24 : 32;
    const near = (a: number, b: number) => Math.abs(a - b) <= 1;

    // the names of the checks that fail now, so expect.poll shows which ones
    const failures = async (): Promise<string[]> => {
      const [b, bd, i, h, a, c] = await Promise.all([
        box.boundingBox(),
        body.boundingBox(),
        input.boundingBox(),
        help.boundingBox(),
        add.boundingBox(),
        cancel.boundingBox(),
      ]);
      if (!b || !bd || !i || !h || !a || !c) return ["not rendered"];
      const overflow = await body.evaluate(
        (el) => el.scrollWidth - el.clientWidth,
      );
      const problems: string[] = [];
      if (!near(b.x, bd.x + pad)) problems.push("box x");
      if (!near(b.width, bd.width - 2 * pad)) problems.push("box width");
      if (!near(i.x, b.x + 17)) problems.push("input x");
      if (!near(a.y, i.y)) problems.push("Add y");
      if (!near(a.x, i.x + i.width + 8)) problems.push("Add x");
      if (c.x < h.x + h.width - 1) problems.push("Cancel beside help");
      if (!near(c.y + c.height / 2, h.y + h.height / 2))
        problems.push("Cancel centre");
      if (!near(a.x + a.width, b.x + b.width - 17))
        problems.push("Add right edge");
      if (!near(c.x + c.width, b.x + b.width - 17))
        problems.push("Cancel right edge");
      if (overflow > 0) problems.push("body scrolls sideways");
      return problems;
    };
    const checkAll = async () => {
      await expect.poll(failures).toEqual([]);
      await expectOneLine(add.locator(".mdc-button__label"));
      await expectOneLine(cancel.locator(".mdc-button__label"));
    };

    await checkAll();
    if (phone) {
      await page.setViewportSize({ width: 320, height: 844 });
      await checkAll();
      await page.setViewportSize({ width: 390, height: 844 });
    }

    // with the input empty, Add shows the error; the layout must hold at the same widths
    await add.click();
    await expect(
      box.locator("mat-error", { hasText: "Enter a method name" }),
    ).toBeVisible();
    await checkAll();
    if (phone) {
      await page.setViewportSize({ width: 320, height: 844 });
      await checkAll();
      await page.setViewportSize({ width: 390, height: 844 });
    }
    expect(posts).toEqual([]);
  });

  test("stacks Save changes, then Saving…, above Cancel at full width on phone", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name));
    const name = uniqueName("Stack edit");
    const { panel, release } = await openHeldEditForm(page, name);
    const save = () =>
      panel.getByRole("button", { name: "Save changes", exact: true });
    const saving = () =>
      panel.getByRole("button", { name: "Saving…", exact: true });
    const cancel = () =>
      panel.getByRole("button", { name: "Cancel", exact: true });

    await stackedAtBothWidths(page, [save(), cancel()]);
    await panel.getByLabel("Origin", { exact: true }).fill("Kenya Nyeri");
    await save().click();
    await expect(saving()).toHaveAttribute("aria-busy", "true");
    await stackedAtBothWidths(page, [saving(), cancel()]);

    release();
    await expectFormClosed(page, true);
    await expect(
      page.getByText(`“${name}” saved to your journal`),
    ).toBeVisible();
  });

  test("stacks Save as new brew, then Saving…, above Close at full width on phone once the brew is gone", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name));
    const name = uniqueName("Stack gone");
    const { panel, id, release } = await openHeldEditForm(page, name);
    const save = () =>
      panel.getByRole("button", { name: "Save changes", exact: true });
    const saveAsNew = () =>
      panel.getByRole("button", { name: "Save as new brew", exact: true });
    const saving = () =>
      panel.getByRole("button", { name: "Saving…", exact: true });
    const close = () =>
      panel.getByRole("button", { name: "Close", exact: true });

    await panel.getByLabel("Origin", { exact: true }).fill("Kenya Nyeri");
    await save().click();
    const deleted = await page.request.delete(`/api/brews/${id}`);
    expect(deleted.status()).toBe(204);
    release();
    await expect(panel).toContainText("This brew no longer exists");

    await stackedAtBothWidths(page, [saveAsNew(), close()]);
    await saveAsNew().click();
    await expect(saving()).toHaveAttribute("aria-busy", "true");
    await stackedAtBothWidths(page, [saving(), close()]);

    release();
    await expectFormClosed(page, true);
    await expect(
      page.getByText(`“${name}” saved to your journal`),
    ).toBeVisible();
  });

  test("stacks the discard prompt on phone: question on its own row, Discard above Keep editing, then Discard closes", async ({
    page,
  }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name));
    const name = uniqueName("Discard");
    const panel = await openFormFromJournal(page, true);
    await panel.getByLabel("Brew name", { exact: true }).fill(name);
    await panel.getByRole("button", { name: "Cancel", exact: true }).click();

    const discard = () =>
      panel.getByRole("button", { name: "Discard", exact: true });
    const keep = () =>
      panel.getByRole("button", { name: "Keep editing", exact: true });
    const question = panel.locator(".discard-text");
    const checkLayout = async () => {
      await expectStacked(page, [discard(), keep()]);
      await expectOneLine(question);
      const sheet = (await panel.boundingBox())!;
      const questionBox = (await question.boundingBox())!;
      const discardBox = (await discard().boundingBox())!;
      expect(Math.abs(questionBox.x - (sheet.x + 24))).toBeLessThanOrEqual(1);
      expect(
        Math.abs(questionBox.y + questionBox.height + 8 - discardBox.y),
      ).toBeLessThanOrEqual(1);
    };

    await checkLayout();
    await page.setViewportSize({ width: 320, height: 844 });
    await checkLayout();

    await discard().click();
    await expectFormClosed(page, true);
    const response = await page.request.get(
      `/api/brews?q=${encodeURIComponent(name)}`,
    );
    expect(response.status()).toBe(200);
    expect((await response.json()).matchingCount).toBe(0);
  });

  test("keeps the discard prompt on one row on desktop, with Keep editing then Discard at the right", async ({
    page,
  }, testInfo) => {
    test.skip(isPhone(testInfo.project.name));
    const name = uniqueName("Discard");
    const panel = await openFormFromJournal(page, false);
    await panel.getByLabel("Brew name", { exact: true }).fill(name);
    await panel.getByRole("button", { name: "Cancel", exact: true }).click();

    const question = (await panel.locator(".discard-text").boundingBox())!;
    const keep = (await panel
      .getByRole("button", { name: "Keep editing", exact: true })
      .boundingBox())!;
    const discard = (await panel
      .getByRole("button", { name: "Discard", exact: true })
      .boundingBox())!;
    const foot = (await panel.locator(".foot").boundingBox())!;
    const style = await panel
      .locator(".foot")
      .evaluate((el) => getComputedStyle(el));
    const padLeft = parseFloat(style.paddingLeft);
    const padRight = parseFloat(style.paddingRight);

    const centre = (box: { y: number; height: number }) =>
      box.y + box.height / 2;
    expect(Math.abs(centre(question) - centre(keep))).toBeLessThanOrEqual(1);
    expect(Math.abs(centre(question) - centre(discard))).toBeLessThanOrEqual(1);
    expect(Math.abs(question.x - (foot.x + padLeft))).toBeLessThanOrEqual(1);
    expect(keep.x).toBeLessThan(discard.x);
    expect(
      Math.abs(discard.x + discard.width - (foot.x + foot.width - padRight)),
    ).toBeLessThanOrEqual(1);

    await panel.getByRole("button", { name: "Discard", exact: true }).click();
    await expectFormClosed(page, false);
  });
  test("keeps the focus in the form after the methods picked by pointer close, and Tab stays in the form", async ({
    page,
  }, testInfo) => {
    const phone = isPhone(testInfo.project.name);
    const name = uniqueName("Focus");
    const panel = await openFormFromJournal(page, phone);
    await panel.getByLabel("Brew name", { exact: true }).fill(name);
    const select = panel.locator("#method-btn");
    const methods = page.locator("mat-dialog-container");
    const closeX = methods.getByRole("button", { name: "Close", exact: true });
    const closers: [string, () => Promise<void>][] = [
      [
        "Done",
        () =>
          methods.getByRole("button", { name: "Done", exact: true }).click(),
      ],
      ["Close", () => closeX.click()],
      ["Escape", () => page.keyboard.press("Escape")],
    ];

    for (const [, close] of closers) {
      await panel.getByRole("combobox").click();
      const manage = page.getByRole("option", {
        name: "Manage methods…",
        exact: true,
      });
      if (phone) await manage.tap();
      else await manage.click();
      await expect(methods).toBeVisible();
      await expect(closeX).toBeFocused();

      await close();

      await expect(methods).toHaveCount(0);
      await expect(select).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(panel.locator(":focus")).toHaveCount(1);
      await expectFormOpen(page, phone);
      await expect(panel.getByLabel("Brew name", { exact: true })).toHaveValue(
        name,
      );
    }

    const response = await page.request.get(
      `/api/brews?q=${encodeURIComponent(name)}`,
    );
    expect(response.status()).toBe(200);
    expect((await response.json()).matchingCount).toBe(0);
  });
});

test.describe("brew form duplicate name", () => {
  test("shows the duplicate-name error for a lower-case copy of an existing brew name and keeps the form open", async ({
    page,
  }, testInfo) => {
    const name = uniqueName("Dup");
    const methods: { id: number; name: string }[] = await (
      await page.request.get("/api/methods")
    ).json();
    const otherId = methods.find((method) => method.name === "Other")?.id;
    expect(otherId).toBeDefined();
    const seeded = await page.request.post("/api/brews", {
      data: {
        name,
        beanName: "AA Kiambu",
        origin: "Kenya",
        methodId: otherId,
        roast: "LIGHT",
        rating: 5,
        brewDate: "2026-10-25",
        notes: null,
      },
    });
    expect(seeded.status()).toBe(201);

    const { header, fab } = addBrewTriggers(page);
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    await (isPhone(testInfo.project.name) ? fab : header).click();
    const phone = isPhone(testInfo.project.name);
    const drawer = formPanel(page, phone);
    await expect(
      drawer.getByRole("heading", { name: "Log a brew" }),
    ).toBeVisible();

    const lower = name.toLowerCase();
    await drawer.getByLabel("Brew name", { exact: true }).fill(lower);
    await drawer.getByLabel("Bean name", { exact: true }).fill("AA Kiambu");
    await drawer.getByLabel("Origin", { exact: true }).fill("Kenya");
    await drawer.getByRole("combobox").click();
    await page.getByRole("option", { name: "Pour Over", exact: true }).click();
    await drawer.locator("mat-button-toggle", { hasText: "Light" }).click();
    await drawer
      .getByRole("radiogroup", { name: "Rating" })
      .locator("label")
      .nth(4)
      .click();
    await drawer.getByRole("button", { name: "Add to journal" }).click();

    await expect(
      drawer.locator(".mat-mdc-form-field-error", {
        hasText: `You already have a brew called “${lower}”. Brew names must be unique, ignoring capitals.`,
      }),
    ).toBeVisible();
    await expectFormOpen(page, phone);
    await expect(drawer.getByLabel("Brew name", { exact: true })).toHaveValue(
      lower,
    );
  });
});
