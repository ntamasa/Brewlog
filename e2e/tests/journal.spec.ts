import { test, expect, type Locator, type Page } from "@playwright/test";
import {
  boxOf,
  ringOf,
  createMethodWithBrews,
  expectBackdrop,
  expectBodyType,
  expectFloatShadow,
  expectPopoverLook,
  expectStacked,
  removeWithBrews,
  uniqueName,
  waitForSheetSettled,
} from "./support";

async function createBrew(
  page: Page,
  name: string,
  rating = 5,
  notes: string | null = null,
): Promise<void> {
  const methods: { id: number; name: string }[] = await (
    await page.request.get("/api/methods")
  ).json();
  const otherId = methods.find((method) => method.name === "Other")?.id;
  expect(otherId).toBeDefined();
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  const response = await page.request.post("/api/brews", {
    data: {
      name,
      beanName: "Santos",
      origin: "Brazil",
      methodId: otherId,
      roast: "LIGHT",
      rating,
      brewDate: today,
      notes,
    },
  });
  expect(response.status()).toBe(201);
}

// MatDialog adds mdc-dialog--open one frame after the dialog is attached, then runs
// a 150 ms transform and opacity transition: wait for the class, then for no running animation
async function dialogOpened(dialog: Locator): Promise<void> {
  await expect(dialog).toHaveClass(/\bmdc-dialog--open\b/);
  await expect
    .poll(() =>
      dialog.evaluate((el) => el.getAnimations({ subtree: true }).length),
    )
    .toBe(0);
}

// the opacity of a Material button's state layer
async function fillOpacity(button: Locator): Promise<string> {
  return button.evaluate(
    (el) =>
      getComputedStyle(
        el.querySelector(".mat-mdc-button-persistent-ripple")!,
        "::before",
      ).opacity,
  );
}

// the detail is in a bottom sheet below 768 px and in a dialog from 768 px
async function detailOpened(page: Page, phone: boolean): Promise<void> {
  if (phone) {
    await expect(page.locator("mat-bottom-sheet-container")).toBeVisible();
    await waitForSheetSettled(page);
    return;
  }
  await dialogOpened(page.locator("mat-dialog-container"));
}

test.describe("journal search", () => {
  test("searches brews by name from the toolbar and shows the matches and the chip", async ({
    page,
  }, testInfo) => {
    const p = uniqueName(`S ${testInfo.project.name}`);
    const methods: { id: number; name: string }[] = await (
      await page.request.get("/api/methods")
    ).json();
    const otherId = methods.find((method) => method.name === "Other")?.id;
    expect(otherId).toBeDefined();

    const brews = [
      {
        name: `${p} Kenyan Morning`,
        beanName: "AA Kiambu",
        origin: "Kenya",
        methodId: otherId,
        roast: "LIGHT",
        rating: 5,
        brewDate: "2026-11-01",
        notes: null,
      },
      {
        name: `${p} KENYA AA Batch`,
        beanName: "AA Batch",
        origin: "Kenya",
        methodId: otherId,
        roast: "MEDIUM",
        rating: 4,
        brewDate: "2026-10-30",
        notes: "Blackcurrant and lime",
      },
      {
        name: `${p} Sunday Moka`,
        beanName: "Santos",
        origin: "Brazil",
        methodId: otherId,
        roast: "DARK",
        rating: 3,
        brewDate: "2026-10-25",
        notes: null,
      },
    ];
    for (const data of brews) {
      const response = await page.request.post("/api/brews", { data });
      expect(response.status()).toBe(201);
    }

    await page.goto("/journal");
    await page.getByPlaceholder("Search brew names").fill(`  ${p} kenya `);

    const cards = page.locator("app-brew-card");
    await expect(cards).toHaveCount(2);
    await expect(cards.filter({ hasText: `${p} Kenyan Morning` })).toHaveCount(
      1,
    );
    await expect(cards.filter({ hasText: `${p} KENYA AA Batch` })).toHaveCount(
      1,
    );
    await expect(page.locator(".chip")).toContainText(`“${p} kenya”`);
    await expect(page).toHaveURL(/q=/);
  });
});

test.describe("journal toolbar layout", () => {
  async function openJournalWithBrew(page: Page, projectName: string) {
    const p = uniqueName(`T ${projectName}`);
    const methods: { id: number; name: string }[] = await (
      await page.request.get("/api/methods")
    ).json();
    const otherId = methods.find((method) => method.name === "Other")?.id;
    expect(otherId).toBeDefined();

    const response = await page.request.post("/api/brews", {
      data: {
        name: `${p} Toolbar brew`,
        beanName: "Santos",
        origin: "Brazil",
        methodId: otherId,
        roast: "MEDIUM",
        rating: 3,
        brewDate: "2026-10-25",
        notes: null,
      },
    });
    expect(response.status()).toBe(201);

    await page.goto("/journal");
    await expect(page.getByPlaceholder("Search brew names")).toBeVisible();
  }

  test("spans the phone toolbar with Search and Filters, and renders no Search caption", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await openJournalWithBrew(page, testInfo.project.name);

    const toolbar = page.locator("app-journal-toolbar .toolbar");
    const field = toolbar.locator("mat-form-field", {
      has: page.locator("#q"),
    });
    const filters = toolbar.locator("button", { hasText: "Filters" });
    const caption = toolbar.locator('label.field-label[for="q"]');
    const search = page.getByPlaceholder("Search brew names");

    await expect
      .poll(async () => {
        const fieldBox = await field.boundingBox();
        const toolbarBox = await toolbar.boundingBox();
        return Math.abs(fieldBox!.x - toolbarBox!.x);
      })
      .toBeLessThanOrEqual(1);
    await expect
      .poll(async () => {
        const filtersBox = await filters.boundingBox();
        const toolbarBox = await toolbar.boundingBox();
        return Math.abs(
          filtersBox!.x +
            filtersBox!.width -
            (toolbarBox!.x + toolbarBox!.width),
        );
      })
      .toBeLessThanOrEqual(1);

    await expect(caption).toHaveCount(0);
    await expect(page.locator("#q")).toHaveAccessibleName("Search brew names");

    await search.fill("panama natural");
    await expect
      .poll(() =>
        search.evaluate(
          (el: HTMLInputElement) => el.scrollWidth <= el.clientWidth,
        ),
      )
      .toBe(true);
  });

  test("keeps the desktop toolbar with its visible caption", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await openJournalWithBrew(page, testInfo.project.name);

    const toolbar = page.locator("app-journal-toolbar .toolbar");
    const field = toolbar.locator("mat-form-field", {
      has: page.locator("#q"),
    });
    const caption = toolbar.locator('label.field-label[for="q"]');

    await expect(caption).toHaveCSS("position", "static");
    await expect(caption).toHaveText("Search");
    await expect
      .poll(async () => {
        const fieldBox = await field.boundingBox();
        const toolbarBox = await toolbar.boundingBox();
        return fieldBox!.width < toolbarBox!.width / 2;
      })
      .toBe(true);
  });

  test("starts the search text 42 px into the field", async ({
    page,
  }, testInfo) => {
    await openJournalWithBrew(page, testInfo.project.name);

    const wrapper = page
      .locator("app-journal-toolbar mat-form-field", {
        has: page.locator("#q"),
      })
      .locator(".mat-mdc-text-field-wrapper");
    const icon = wrapper.locator("svg");
    const search = page.locator("#q");
    const offsets = async () => {
      const wrapperBox = await wrapper.boundingBox();
      const iconBox = await icon.boundingBox();
      const searchBox = await search.boundingBox();
      if (!wrapperBox || !iconBox || !searchBox) return null;
      return [
        iconBox.x - wrapperBox.x,
        iconBox.width,
        iconBox.height,
        searchBox.x - wrapperBox.x,
      ];
    };
    const near = (actual: number[] | null, expected: number[]) =>
      actual !== null &&
      actual.every((value, i) => Math.abs(value - expected[i]) <= 1);

    await expect
      .poll(async () => near(await offsets(), [14, 20, 20, 42]))
      .toBe(true);

    if (testInfo.project.name === "desktop") {
      await page.setViewportSize({ width: 900, height: 900 });
      await expect(page.getByRole("button", { name: /Filters/ })).toBeVisible();
      await expect
        .poll(async () => near(await offsets(), [14, 20, 20, 42]))
        .toBe(true);
    }
  });

  test("shows the Sort select on desktop with its name and Newest first", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await openJournalWithBrew(page, testInfo.project.name);

    const sort = page.locator("#f-sort");
    await expect(sort).toBeVisible();
    await expect(sort).toHaveAccessibleName("Sort");
    await expect(sort).toContainText("Newest first");
  });

  test("the toolbar's Sort list looks like the design's listbox", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await openJournalWithBrew(page, testInfo.project.name);

    await page.locator("#f-sort").click();
    const panel = page.locator(".mat-mdc-select-panel");
    await expect(panel).toBeVisible();
    await expectPopoverLook(panel);

    const options = page.getByRole("option");
    await expect(options).toHaveCount(4);
    for (const option of await options.all()) {
      const height = (await option.boundingBox())!.height;
      expect(Math.abs(height - 40)).toBeLessThanOrEqual(0.5);
    }

    // the highlighted option, not the focused one: mat-select keeps the DOM focus on its trigger
    const newest = page.getByRole("option", {
      name: "Newest first",
      exact: true,
    });
    const oldest = page.getByRole("option", {
      name: "Oldest first",
      exact: true,
    });
    await page.mouse.move(0, 0);
    await expect(newest).toHaveClass(/mat-mdc-option-active/);
    await expect(newest).toHaveCSS("background-color", "rgb(239, 232, 220)");
    expect((await ringOf(newest)).content).toBe("none");
    await page.keyboard.press("ArrowDown");
    await expect(oldest).toHaveClass(/mat-mdc-option-active/);
    await expect(newest).not.toHaveClass(/mat-mdc-option-active/);
    await expect(newest).toHaveAttribute("aria-selected", "true");
    await expect(newest).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  });

  test("hides the Sort select on phone, and shows Search as #q named Search brew names with no caption", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await openJournalWithBrew(page, testInfo.project.name);

    await expect(page.locator("#f-sort")).toBeHidden();
    await expect(page.locator("#f-sort-label")).toBeHidden();
    await expect(page.locator("#q")).toBeVisible();
    await expect(page.locator("#q")).toHaveCount(1);
    await expect(page.locator("#q")).toHaveAccessibleName("Search brew names");
    await expect(page.locator('label.field-label[for="q"]')).toHaveCount(0);
    await expect(page.locator('label[for="q"]')).toHaveCount(0);
  });

  test("shows the Sort select from 1120 px wide, and hides it below", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await openJournalWithBrew(page, testInfo.project.name);

    await page.setViewportSize({ width: 1119, height: 900 });
    await expect(page.locator("#f-sort")).toBeHidden();
    await expect(page.getByRole("button", { name: /Filters/ })).toBeVisible();

    await page.setViewportSize({ width: 1120, height: 900 });
    await expect(page.locator("#f-sort")).toBeVisible();
    await expect(page.getByRole("button", { name: /Filters/ })).toBeHidden();
  });
});

test.describe("journal button icons", () => {
  // the svg of a button is size × size (±0.5) and its centre is the button's centre: vertically,
  // and horizontally too when `horizontal` (a button without a label)
  async function expectIcon(
    button: Locator,
    size: number,
    horizontal: boolean,
  ): Promise<void> {
    await expect
      .poll(async () => {
        const b = await button.boundingBox();
        const s = await button.locator("svg").first().boundingBox();
        if (!b || !s) return null;
        return {
          sized:
            Math.abs(s.width - size) <= 0.5 && Math.abs(s.height - size) <= 0.5,
          centredY: Math.abs(s.y + s.height / 2 - (b.y + b.height / 2)) <= 1,
          centredX:
            !horizontal ||
            Math.abs(s.x + s.width / 2 - (b.x + b.width / 2)) <= 1,
        };
      })
      .toEqual({ sized: true, centredY: true, centredX: true });
  }

  // the right edge of a button's text: its text nodes only, outside icons and the badge
  async function textEnd(button: Locator): Promise<number> {
    return button.evaluate((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let right = -Infinity;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        if (node.parentElement?.closest("mat-icon, svg, .badge")) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of Array.from(range.getClientRects())) {
          right = Math.max(right, rect.right);
        }
      }
      return right;
    });
  }

  // a button's side padding, from its icon to its left edge and from its text to its right edge,
  // and its width, in whole pixels
  async function paddingOf(
    button: Locator,
  ): Promise<{ left: number; right: number; width: number }> {
    const box = await boxOf(button);
    const icon = await boxOf(button.locator("svg").first());
    const end = await textEnd(button);
    return {
      left: Math.round(icon.x - box.x),
      right: Math.round(box.x + box.width - end),
      width: Math.round(box.width),
    };
  }

  test("pads the header's buttons evenly", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName("I desktop Header");
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);

    const addBrew = page.locator(".app-header button", {
      hasText: "Add brew",
    });
    const manage = page.getByRole("button", {
      name: "Manage methods",
      exact: true,
    });
    await expect
      .poll(() => paddingOf(addBrew))
      .toEqual({ left: 25, right: 25, width: 140 });
    await expect
      .poll(() => paddingOf(manage))
      .toEqual({ left: 17, right: 17, width: 174 });

    // the focus ring of each button sits on its whole box, so its gap is measured from the edge
    for (const button of [addBrew, manage]) {
      await expect
        .poll(async () => {
          const box = await boxOf(button);
          const ring = await boxOf(button.locator(".mat-focus-indicator"));
          return [
            Math.abs(ring.x - box.x) <= 0.5,
            Math.abs(ring.y - box.y) <= 0.5,
            Math.abs(ring.width - box.width) <= 0.5,
            Math.abs(ring.height - box.height) <= 0.5,
          ];
        })
        .toEqual([true, true, true, true]);
    }
  });

  test("pads Filters evenly, with its badge 8 px after the text", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`I ${testInfo.project.name} Badge`);
    await createBrew(page, name);
    if (testInfo.project.name === "desktop") {
      await page.setViewportSize({ width: 900, height: 900 });
    }
    await page.goto("/journal");

    const filters = page.getByRole("button", { name: /Filters/ });
    await expect
      .poll(() => paddingOf(filters))
      .toEqual({ left: 17, right: 17, width: 100 });

    await page.goto("/journal?roast=LIGHT");
    const badge = filters.locator(".badge");
    await expect(badge).toHaveText("1");
    await expect
      .poll(async () => {
        const button = await boxOf(filters);
        const badgeBox = await boxOf(badge);
        const end = await textEnd(filters);
        return {
          gap: Math.round(badgeBox.x - end),
          rightGap: Math.round(
            button.x + button.width - (badgeBox.x + badgeBox.width),
          ),
        };
      })
      .toEqual({ gap: 8, rightGap: 17 });
  });

  test("pads the detail's Edit brew evenly", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName("I desktop EditBrew");
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, false);

    const edit = page
      .locator("mat-dialog-container")
      .getByRole("button", { name: "Edit brew", exact: true });
    await expect
      .poll(() => paddingOf(edit))
      .toEqual({ left: 25, right: 25, width: 138 });
  });

  test("centres the icons in the journal's buttons", async ({
    page,
  }, testInfo) => {
    const phone = testInfo.project.name === "phone";
    const name = uniqueName(`I ${testInfo.project.name} Icons`);
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await expect(
      page.getByRole("button", { name, exact: false }).first(),
    ).toBeVisible();

    await expectIcon(
      page.getByRole("button", { name: `Actions for ${name}`, exact: true }),
      20,
      true,
    );
    const manage = page.getByRole("button", {
      name: "Manage methods",
      exact: true,
    });
    if (phone) {
      await expectIcon(manage, 20, true);
      await expectIcon(
        page.getByRole("button", { name: /Filters/ }),
        16,
        false,
      );
      await expectIcon(
        page.locator('button.mat-mdc-fab[aria-label="Add brew"]'),
        24,
        true,
      );
    } else {
      await expectIcon(manage, 16, false);
      await expectIcon(
        page.locator(".app-header button", { hasText: "Add brew" }),
        16,
        false,
      );
    }
  });

  test("centres the icons in the detail's buttons", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`I ${testInfo.project.name} Detail`);
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, testInfo.project.name === "phone");

    const scope =
      testInfo.project.name === "phone"
        ? page.locator("mat-bottom-sheet-container")
        : page.locator("mat-dialog-container");
    await expectIcon(
      scope.getByRole("button", { name: "Close", exact: true }),
      20,
      true,
    );
    await expectIcon(
      scope.getByRole("button", { name: "Delete", exact: true }),
      16,
      false,
    );
    await expectIcon(
      scope.getByRole("button", { name: "Edit brew", exact: true }),
      16,
      false,
    );
  });

  test("fills the secondary buttons with the surface colour", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName("I phone Fill");
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);

    const filters = page.getByRole("button", { name: /Filters/ });
    await expect(filters).toHaveCSS("background-color", "rgb(255, 253, 248)");
    await filters.click();
    const sheet = page.locator("mat-bottom-sheet-container");
    await expect(sheet).toBeVisible();
    await expect(
      sheet.getByRole("button", { name: "Clear all", exact: true }),
    ).toHaveCSS("background-color", "rgb(255, 253, 248)");
  });

  test("keeps the primary button's colour in the same sheet", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName("I phone Primary");
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);

    await page.getByRole("button", { name: /Filters/ }).click();
    const sheet = page.locator("mat-bottom-sheet-container");
    await expect(sheet).toBeVisible();
    await expect(
      sheet.getByRole("button", { name: "Show 1 brew", exact: true }),
    ).toHaveCSS("background-color", "rgb(43, 29, 22)");
  });
});

test.describe("journal page look", () => {
  test("draws the cards flat, with a muted ⋮", async ({ page }, testInfo) => {
    const name = uniqueName(`L ${testInfo.project.name} Flat`);
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);

    const card = page.locator("app-brew-card mat-card").first();
    await expect(card).toHaveCSS("box-shadow", "none");
    await expect(card).toHaveCSS("border-top-width", "1px");
    await expect(
      page.getByRole("button", { name: `Actions for ${name}`, exact: true }),
    ).toHaveCSS("color", "rgb(107, 90, 78)");
  });

  test("puts the card's ⋮ 15 px from the card's edge", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`L ${testInfo.project.name} Menu`);
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);

    const card = page.locator("app-brew-card mat-card").first();
    const top = card.locator(".card-top");
    const menu = page.getByRole("button", {
      name: `Actions for ${name}`,
      exact: true,
    });
    await expect
      .poll(async () => {
        const cardBox = await boxOf(card);
        const topBox = await boxOf(top);
        const menuBox = await boxOf(menu);
        return {
          size: [Math.round(menuBox.width), Math.round(menuBox.height)],
          rightGap: Math.round(
            cardBox.x + cardBox.width - (menuBox.x + menuBox.width),
          ),
          topHeight: Math.round(topBox.height),
          centreGap: Math.round(
            menuBox.y + menuBox.height / 2 - (topBox.y + topBox.height / 2),
          ),
        };
      })
      .toEqual({ size: [44, 44], rightGap: 15, topHeight: 40, centreGap: 0 });
  });

  test("puts the detail's × in its corner", async ({ page }, testInfo) => {
    const phone = testInfo.project.name === "phone";
    const name = uniqueName(`L ${testInfo.project.name} Corner`);
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, phone);

    const scope = phone
      ? page.locator("mat-bottom-sheet-container")
      : page.locator("mat-dialog-container");
    const close = scope.getByRole("button", { name: "Close", exact: true });
    const detail = page.locator("app-brew-detail-dialog");
    const kicker = detail.locator(".kicker");
    await expect
      .poll(async () => {
        const detailBox = await boxOf(detail);
        const kickerBox = await boxOf(kicker);
        const closeBox = await boxOf(close);
        return {
          size: [Math.round(closeBox.width), Math.round(closeBox.height)],
          aboveKicker: Math.round(kickerBox.y - closeBox.y),
          kickerHeight: Math.round(kickerBox.height),
          rightGap: Math.round(
            detailBox.x + detailBox.width - (closeBox.x + closeBox.width),
          ),
        };
      })
      .toEqual({
        size: [44, 44],
        aboveKicker: 10,
        kickerHeight: 40,
        rightGap: phone ? 14 : 38,
      });
  });

  test("gives the page head its phone and desktop title and padding", async ({
    page,
  }, testInfo) => {
    const phone = testInfo.project.name === "phone";
    const name = uniqueName(`L ${testInfo.project.name} Head`);
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);

    const head = page.locator(".page-head");
    await expect(head).toHaveCSS("padding-top", phone ? "32px" : "64px");
    await expect(head).toHaveCSS("padding-bottom", phone ? "16px" : "32px");
    await expect(head.locator("h1")).toHaveCSS(
      "font-size",
      phone ? "30px" : "40px",
    );
  });

  test("keeps the desktop page head at 768 px", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName("L desktop Narrow");
    await createBrew(page, name);
    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);

    const head = page.locator(".page-head");
    await expect(head).toHaveCSS("padding-top", "64px");
    await expect(head).toHaveCSS("padding-bottom", "32px");
    await expect(head.locator("h1")).toHaveCSS("font-size", "40px");
  });

  test("sets Search and the selects in body-md", async ({ page }, testInfo) => {
    const name = uniqueName(`L ${testInfo.project.name} Type`);
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);

    await expectBodyType(page.locator("#q"), "15px", "24px");
    if (testInfo.project.name === "desktop") {
      await expectBodyType(page.locator("#f-method"), "15px", "24px");
      await expectBodyType(page.locator("#f-sort"), "15px", "24px");
      return;
    }
    await page.getByRole("button", { name: /Filters/ }).click();
    const sheet = page.locator("mat-bottom-sheet-container");
    await expect(sheet).toBeVisible();
    await expectBodyType(sheet.locator("#s-method"), "15px", "24px");
    await expectBodyType(sheet.locator("#s-sort"), "15px", "24px");
  });
});

test.describe("journal overlay look", () => {
  test("gives the detail dialog the design's backdrop and shadow", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName(`O ${testInfo.project.name} Detail`);
    await createBrew(page, name);

    for (const width of [1440, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/journal?q=${encodeURIComponent(name)}`);
      await page.getByRole("button", { name, exact: true }).click();
      await detailOpened(page, false);

      await expectBackdrop(page);
      await expectFloatShadow(
        page.locator("mat-dialog-container .mat-mdc-dialog-surface"),
      );
      await page.keyboard.press("Escape");
    }
  });

  test("gives the delete dialog the design's backdrop and shadow", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`O ${testInfo.project.name} Delete`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this brew?",
    });
    await dialogOpened(dialog);

    await expectBackdrop(page);
    await expectFloatShadow(dialog.locator(".mat-mdc-dialog-surface"));
  });

  test("gives the card's menu the design's shadow and leaves the page undimmed", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`O ${testInfo.project.name} Menu`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();

    await expectFloatShadow(page.getByRole("menu"));
    await expectBackdrop(page, "rgba(0, 0, 0, 0)");
  });

  test("gives the card's menu the design's size, border, padding and type", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`O ${testInfo.project.name} Menu Size`);
    await createBrew(page, name);

    const widths = testInfo.project.name === "phone" ? [null] : [1440, 768];
    for (const width of widths) {
      if (width !== null) await page.setViewportSize({ width, height: 900 });
      await page.goto(`/journal?q=${encodeURIComponent(name)}`);
      await page.getByRole("button", { name: `Actions for ${name}` }).click();

      const panel = page.getByRole("menu");
      await expect(panel).toBeVisible();
      const items = {
        edit: page.getByRole("menuitem", { name: "Edit brew" }),
        delete: page.getByRole("menuitem", { name: "Delete brew" }),
      };

      // the menu grows when it opens: read every box of it in one poll
      const measure = async () => {
        const round = (n: number) => Math.round(n);
        const box = await boxOf(panel);
        const result: Record<string, number> = {
          panelWidth: round(box.width),
          panelHeight: round(box.height),
        };
        for (const key of ["edit", "delete"] as const) {
          const item = await boxOf(items[key]);
          const icon = await boxOf(items[key].locator("mat-icon svg"));
          const text = await boxOf(
            items[key].locator(".mat-mdc-menu-item-text"),
          );
          result[`${key}Height`] = round(item.height);
          result[`${key}Width`] = round(item.width);
          result[`${key}LeftGap`] = round(item.x - box.x);
          result[`${key}IconWidth`] = round(icon.width);
          result[`${key}IconHeight`] = round(icon.height);
          result[`${key}IconLeftGap`] = round(icon.x - item.x);
          result[`${key}IconCentreGap`] = round(
            icon.y + icon.height / 2 - (item.y + item.height / 2),
          );
          result[`${key}TextGap`] = round(text.x - (icon.x + icon.width));
        }
        return result;
      };
      await expect.poll(measure).toEqual({
        panelWidth: 168,
        panelHeight: 90,
        editHeight: 40,
        editWidth: 158,
        editLeftGap: 5,
        editIconWidth: 16,
        editIconHeight: 16,
        editIconLeftGap: 16,
        editIconCentreGap: 0,
        editTextGap: 8,
        deleteHeight: 40,
        deleteWidth: 158,
        deleteLeftGap: 5,
        deleteIconWidth: 16,
        deleteIconHeight: 16,
        deleteIconLeftGap: 16,
        deleteIconCentreGap: 0,
        deleteTextGap: 8,
      });

      for (const side of ["top", "right", "bottom", "left"]) {
        await expect(panel).toHaveCSS(`border-${side}-width`, "1px");
        await expect(panel.locator(".mat-mdc-menu-content")).toHaveCSS(
          `padding-${side}`,
          "4px",
        );
      }
      await expect(panel).toHaveCSS("border-top-style", "solid");
      await expect(panel).toHaveCSS("border-top-color", "rgb(220, 210, 195)");
      await expect(panel).toHaveCSS("border-top-left-radius", "2px");

      for (const key of ["edit", "delete"] as const) {
        const item = items[key];
        await expect(item).toHaveCSS("padding-left", "16px");
        await expect(item).toHaveCSS("padding-right", "16px");
        await expect(item).toHaveCSS("border-top-left-radius", "2px");
        await expectBodyType(
          item.locator(".mat-mdc-menu-item-text"),
          "14px",
          "22.4px",
        );
      }

      await expect(items.edit.locator("mat-icon")).toHaveCSS(
        "color",
        "rgb(43, 29, 22)",
      );
      // "Delete brew" keeps the error colour
      await expect(items.delete.locator("mat-icon")).toHaveCSS(
        "color",
        "rgb(163, 48, 42)",
      );
      await expect(
        items.delete.locator(".mat-mdc-menu-item-text span"),
      ).toHaveCSS("color", "rgb(163, 48, 42)");

      await page.keyboard.press("Escape");
    }
  });
});

test.describe("journal sort", () => {
  function isoDay(daysAgo: number): string {
    const day = new Date();
    day.setDate(day.getDate() - daysAgo);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
  }

  test("sorts the cards by the URL sort, newest first by default", async ({
    page,
  }, testInfo) => {
    const p = uniqueName(`Sort ${testInfo.project.name}`);
    const methods: { id: number; name: string }[] = await (
      await page.request.get("/api/methods")
    ).json();
    const otherId = methods.find((method) => method.name === "Other")?.id;
    expect(otherId).toBeDefined();

    const brews = [
      { name: `${p} A`, rating: 4, brewDate: isoDay(0) },
      { name: `${p} B`, rating: 4, brewDate: isoDay(0) },
      { name: `${p} C`, rating: 5, brewDate: isoDay(1) },
    ];
    for (const brew of brews) {
      const response = await page.request.post("/api/brews", {
        data: {
          name: brew.name,
          beanName: "AA Kiambu",
          origin: "Kenya",
          methodId: otherId,
          roast: "MEDIUM",
          rating: brew.rating,
          brewDate: brew.brewDate,
          notes: null,
        },
      });
      expect(response.status()).toBe(201);
    }

    const cards = page.getByRole("heading", { level: 3, name: p });
    const search = (sort?: string) => {
      const params = new URLSearchParams({ q: p });
      if (sort) params.set("sort", sort);
      return `/journal?${params.toString()}`;
    };

    await page.goto(search());
    await expect(cards).toHaveText([`${p} B`, `${p} A`, `${p} C`]);

    await page.goto(search("OLDEST"));
    await expect(cards).toHaveText([`${p} C`, `${p} A`, `${p} B`]);

    await page.goto(search("HIGHEST"));
    await expect(cards).toHaveText([`${p} C`, `${p} B`, `${p} A`]);

    await page.goto(search("LOWEST"));
    await expect(cards).toHaveText([`${p} B`, `${p} A`, `${p} C`]);
  });
});

test.describe("journal edit brew", () => {
  test("edits a brew from its card menu and shows the toast and the new rating on the card", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`E ${testInfo.project.name} Edit me`);
    const methods: { id: number; name: string }[] = await (
      await page.request.get("/api/methods")
    ).json();
    const otherId = methods.find((method) => method.name === "Other")?.id;
    expect(otherId).toBeDefined();
    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");

    const response = await page.request.post("/api/brews", {
      data: {
        name,
        beanName: "Santos",
        origin: "Brazil",
        methodId: otherId,
        roast: "LIGHT",
        rating: 5,
        brewDate: today,
        notes: null,
      },
    });
    expect(response.status()).toBe(201);

    await page.goto("/journal");
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Edit brew" }).click();
    await page.getByRole("radio", { name: "4 of 5 beans" }).check();
    await page.getByRole("button", { name: "Save changes" }).click();

    await expect(
      page.getByText(`“${name}” saved to your journal`),
    ).toBeVisible();
    const card = page.locator("app-brew-card").filter({ hasText: name });
    await expect(card.getByRole("img", { name: "4 of 5 beans" })).toBeVisible();
  });
});

// BREW-132: the heading has no focus ring, and focus returns after the brew form closes

test.describe("journal heading focus", () => {
  test("focuses the heading with no focus ring, and still rings other links", async ({
    page,
  }) => {
    await page.goto("/journal");
    await expect(page.locator("h1")).toHaveText("Your brews");

    await page.keyboard.press("Tab");
    await page.locator("h1").focus();

    await expect(page.locator("h1")).toBeFocused();
    await expect(page.locator("h1")).toHaveCSS("outline-style", "none");
    await page.locator("a.brand").focus();
    await expect(page.locator("a.brand")).toHaveCSS("outline-style", "solid");
  });
});

test.describe("journal focus after the brew form closes", () => {
  test("returns keyboard focus to the card's Actions button after Esc and after Close without saving", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`F ${testInfo.project.name} Focus me`);
    const methods: { id: number; name: string }[] = await (
      await page.request.get("/api/methods")
    ).json();
    const otherId = methods.find((method) => method.name === "Other")?.id;
    expect(otherId).toBeDefined();
    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");

    const response = await page.request.post("/api/brews", {
      data: {
        name,
        beanName: "Santos",
        origin: "Brazil",
        methodId: otherId,
        roast: "LIGHT",
        rating: 5,
        brewDate: today,
        notes: null,
      },
    });
    expect(response.status()).toBe(201);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    const menu = page.getByRole("button", { name: `Actions for ${name}` });
    const openEditByKeyboard = async () => {
      await menu.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("menuitem", { name: "Edit brew" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByLabel("Brew name", { exact: true })).toBeFocused();
    };
    const bodyIsFocused = () =>
      page.evaluate(() => document.activeElement === document.body);

    await openEditByKeyboard();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "Edit brew" })).toBeHidden();
    await expect(menu).toBeFocused();
    expect(await bodyIsFocused()).toBe(false);

    await openEditByKeyboard();
    await page.getByRole("button", { name: "Close without saving" }).click();
    await expect(page.getByRole("heading", { name: "Edit brew" })).toBeHidden();
    await expect(menu).toBeFocused();
    expect(await bodyIsFocused()).toBe(false);
  });
});

test.describe("journal card menu position", () => {
  test("opens the card's menu under the ⋮, right-aligned with it and inside the card, and closes on Escape back to the ⋮", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`M ${testInfo.project.name} Menu me`);
    const methods: { id: number; name: string }[] = await (
      await page.request.get("/api/methods")
    ).json();
    const otherId = methods.find((method) => method.name === "Other")?.id;
    expect(otherId).toBeDefined();
    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");

    const response = await page.request.post("/api/brews", {
      data: {
        name,
        beanName: "Santos",
        origin: "Brazil",
        methodId: otherId,
        roast: "LIGHT",
        rating: 5,
        brewDate: today,
        notes: null,
      },
    });
    expect(response.status()).toBe(201);

    if (testInfo.project.name === "desktop") {
      await page.setViewportSize({ width: 1280, height: 800 });
    }
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    const trigger = page.getByRole("button", { name: `Actions for ${name}` });
    const card = page
      .locator("app-brew-card mat-card")
      .filter({ hasText: name });
    const panel = page.getByRole("menu");

    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(
      panel.getByRole("menuitem", { name: "Edit brew" }),
    ).toBeVisible();

    const triggerBox = await trigger.boundingBox();
    const cardBox = await card.boundingBox();
    const panelBox = await panel.boundingBox();
    expect(triggerBox).not.toBeNull();
    expect(cardBox).not.toBeNull();
    expect(panelBox).not.toBeNull();
    const t = triggerBox!;
    const c = cardBox!;
    const m = panelBox!;

    expect(m.x + m.width).toBeLessThanOrEqual(c.x + c.width);
    expect(Math.abs(m.x + m.width - (t.x + t.width))).toBeLessThanOrEqual(1);
    expect(m.x).toBeGreaterThanOrEqual(c.x);
    expect(m.y).toBeGreaterThanOrEqual(t.y + t.height - 1);
    expect(m.y).toBeLessThanOrEqual(t.y + t.height + 8);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

// BREW-39: delete a brew from the card menu
test.describe("journal delete brew", () => {
  // the 24 px between the trash circle and the title, and the 8 px between the title and the text
  async function titleGapsHold(dialog: Locator): Promise<boolean> {
    const circle = await dialog.locator(".icon-circle").boundingBox();
    const title = await dialog.locator("h2").boundingBox();
    const description = await dialog.locator(".description").boundingBox();
    return (
      circle !== null &&
      title !== null &&
      description !== null &&
      Math.abs(title.y - (circle.y + circle.height) - 24) <= 1 &&
      Math.abs(description.y - (title.y + title.height) - 8) <= 1
    );
  }

  test("deletes a brew from its card menu, shows the toast and no card with that name remains", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`D ${testInfo.project.name} Delete me`);
    await createBrew(page, name);

    await page.goto("/journal");
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();
    await page
      .locator("mat-dialog-container")
      .getByRole("button", { name: "Delete brew" })
      .click();

    await expect(page.getByText("Brew deleted")).toBeVisible();
    await expect(
      page.locator("app-brew-card").filter({ hasText: name }),
    ).toHaveCount(0);
  });

  test("holds Deleting… busy and blocks Keep brew while the DELETE is in flight", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`D ${testInfo.project.name} Deleting`);
    await createBrew(page, name);
    // Hold the DELETE 2.5 s, then let it reach the real backend.
    await page.route("**/api/brews/*", async (route) => {
      if (route.request().method() !== "DELETE") return route.continue();
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await route.continue();
    });

    await page.goto("/journal");
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();
    const dialog = page.locator("mat-dialog-container");
    await dialog.getByRole("button", { name: "Delete brew" }).click();

    const deleting = dialog.getByRole("button", { name: "Deleting…" });
    await expect(deleting).toHaveCSS("background-color", "rgb(163, 48, 42)");
    await expect(deleting).toHaveCSS("color", "rgb(250, 246, 238)");
    await expect(deleting).toHaveCSS("opacity", "0.75");
    await expect(deleting).toHaveCSS("cursor", "progress");
    await expect(deleting.locator(".spinner")).toHaveCSS("width", "16px");
    await expect(deleting.locator(".spinner")).toHaveCSS("height", "16px");
    await expect(deleting.locator(".spinner")).toHaveCSS(
      "border-top-color",
      "rgb(250, 246, 238)",
    );

    const keep = dialog.getByRole("button", { name: "Keep brew" });
    await expect(keep).toHaveCSS("opacity", "0.75");
    await expect(keep).toHaveCSS("cursor", "default");
    await expect(keep).toHaveCSS("pointer-events", "none");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();

    await expect(page.getByText("Brew deleted")).toBeVisible();
  });

  test("gives the summary box the ivory fill and the method icon", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`L ${testInfo.project.name} Look`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const summary = page.locator("mat-dialog-container .summary");
    const icon = summary.locator("mat-icon");
    await expect(summary).toHaveCSS("background-color", "rgb(247, 242, 233)");
    await expect(summary).toHaveCSS("display", "flex");
    await expect(icon).toHaveCSS("width", "32px");
    await expect(icon).toHaveCSS("height", "32px");
    await expect(icon).toHaveCSS("color", "rgb(180, 83, 42)");
  });

  test("does not keep the white summary fill or lose the method icon", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`L ${testInfo.project.name} Icon`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const summary = page.locator("mat-dialog-container .summary");
    await expect(summary).toBeVisible();
    await expect(summary).not.toHaveCSS(
      "background-color",
      "rgb(255, 253, 248)",
    );
    await expect(summary.locator("mat-icon")).toHaveCount(1);
  });

  test("opened by mouse, Keep brew is focused with no fill and no ring", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`K ${testInfo.project.name} Mouse`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this brew?",
    });
    await dialogOpened(dialog);
    const keep = dialog.getByRole("button", { name: "Keep brew" });

    // the pointer is still where the menu item was
    await page.mouse.move(0, 0);
    await expect(keep).toBeFocused();
    await expect.poll(() => fillOpacity(keep)).toBe("0");
    await expect(keep).toHaveCSS("background-color", "rgb(255, 253, 248)");
    expect((await ringOf(keep)).content).toBe("none");
  });

  test("opened by keyboard, Keep brew shows its fill and the 2 px terracotta ring", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`K ${testInfo.project.name} Key`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    const menu = page.getByRole("button", { name: `Actions for ${name}` });
    await menu.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("menuitem", { name: "Delete brew" }).focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this brew?",
    });
    await dialogOpened(dialog);
    const keep = dialog.getByRole("button", { name: "Keep brew" });

    await expect(keep).toBeFocused();
    await expect.poll(() => fillOpacity(keep)).toBe("0.12");
    const ring = await ringOf(keep);
    expect(ring.content).toBe('""');
    expect(ring.width).toBe("2px");
    expect(ring.style).toBe("solid");
    expect(ring.color).toBe("rgb(180, 83, 42)");
  });

  test("hovering the focused Keep brew shows the hover fill", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName(`K ${testInfo.project.name} Hover`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();
    const dialog = page.getByRole("alertdialog", {
      name: "Delete this brew?",
    });
    await dialogOpened(dialog);
    const keep = dialog.getByRole("button", { name: "Keep brew" });

    await page.mouse.move(0, 0);
    await expect(keep).toBeFocused();
    await keep.hover();
    await expect(keep).toBeFocused();
    await expect.poll(() => fillOpacity(keep)).toBe("0.08");
  });

  test("stacks the delete dialog's actions full width on phone, Delete brew on top", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName(`A ${testInfo.project.name} Actions`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const dialog = page.locator("mat-dialog-container");
    const actions = dialog.locator(".actions");
    const keep = dialog.getByRole("button", { name: "Keep brew" });
    const del = dialog.getByRole("button", { name: "Delete brew" });
    const layout = async () => {
      const a = await actions.boundingBox();
      const k = await keep.boundingBox();
      const d = await del.boundingBox();
      return a && k && d ? { a, k, d } : null;
    };

    await expect(actions).toHaveCSS("flex-direction", "column-reverse");
    await dialogOpened(dialog);
    const l = (await layout())!;
    expect(l.d.y + l.d.height).toBeLessThanOrEqual(l.k.y);
    expect(Math.abs(l.k.width - l.a.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(l.d.width - l.a.width)).toBeLessThanOrEqual(1);
  });

  test("keeps the delete dialog's actions a right-aligned row on desktop, Keep brew then Delete brew", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName(`A ${testInfo.project.name} Actions`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const dialog = page.locator("mat-dialog-container");
    const actions = dialog.locator(".actions");
    const keep = dialog.getByRole("button", { name: "Keep brew" });
    const del = dialog.getByRole("button", { name: "Delete brew" });
    const layout = async () => {
      const a = await actions.boundingBox();
      const k = await keep.boundingBox();
      const d = await del.boundingBox();
      return a && k && d ? { a, k, d } : null;
    };

    await expect(actions).toHaveCSS("flex-direction", "row");
    await dialogOpened(dialog);
    const l = (await layout())!;
    expect(Math.abs(l.k.y - l.d.y)).toBeLessThanOrEqual(1);
    expect(l.d.x).toBeGreaterThanOrEqual(l.k.x + l.k.width);
    expect(
      Math.abs(l.d.x + l.d.width - (l.a.x + l.a.width)),
    ).toBeLessThanOrEqual(1);
    expect(l.k.x - l.a.x).toBeGreaterThan(1);
  });

  test("keeps focus on Keep brew, not on Delete brew shown on top, on phone", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName(`A ${testInfo.project.name} Actions`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const dialog = page.locator("mat-dialog-container");
    await expect(
      dialog.getByRole("button", { name: "Keep brew" }),
    ).toBeFocused();
    await expect(
      dialog.getByRole("button", { name: "Delete brew" }),
    ).not.toBeFocused();
  });

  test("returns keyboard focus to the card's Actions button after Esc and after Keep brew", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`K ${testInfo.project.name} Keep me`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    const menu = page.getByRole("button", { name: `Actions for ${name}` });
    const openDeleteByKeyboard = async () => {
      await menu.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("menuitem", { name: "Delete brew" }).focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("button", { name: "Keep brew" }),
      ).toBeFocused();
    };
    const bodyIsFocused = () =>
      page.evaluate(() => document.activeElement === document.body);

    await openDeleteByKeyboard();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("heading", { name: "Delete this brew?" }),
    ).toBeHidden();
    await expect(menu).toBeFocused();
    expect(await bodyIsFocused()).toBe(false);

    await openDeleteByKeyboard();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Delete this brew?" }),
    ).toBeHidden();
    await expect(menu).toBeFocused();
    expect(await bodyIsFocused()).toBe(false);
    await expect(
      page.locator("app-brew-card").filter({ hasText: name }),
    ).toHaveCount(1);
  });

  test("gives the delete dialog 32 px padding and the design gaps between its parts on desktop", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName(`S ${testInfo.project.name} Spacing`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const dialog = page.locator("mat-dialog-container");
    const host = dialog.locator("app-brew-delete-dialog");
    await expect(host).toHaveCSS("padding-top", "32px");
    await expect(host).toHaveCSS("padding-right", "32px");
    await expect(host).toHaveCSS("padding-bottom", "32px");
    await expect(host).toHaveCSS("padding-left", "32px");
    await expect(dialog.locator(".icon-circle")).toHaveCSS(
      "margin-bottom",
      "24px",
    );
    await expect(dialog.locator(".description")).toHaveCSS("margin-top", "8px");
    await expect(dialog.locator(".summary")).toHaveCSS("margin-top", "24px");
    await expect(dialog.locator(".actions")).toHaveCSS("margin-top", "32px");
    await expect.poll(() => titleGapsHold(dialog)).toBe(true);
  });

  test("gives the delete dialog 24 px padding and the same gaps on phone", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName(`S ${testInfo.project.name} Spacing`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const dialog = page.locator("mat-dialog-container");
    const host = dialog.locator("app-brew-delete-dialog");
    await expect(host).toHaveCSS("padding-top", "24px");
    await expect(host).toHaveCSS("padding-left", "24px");
    await expect(dialog.locator(".icon-circle")).toHaveCSS(
      "margin-bottom",
      "24px",
    );
    await expect(dialog.locator(".description")).toHaveCSS("margin-top", "8px");
    await expect(dialog.locator(".summary")).toHaveCSS("margin-top", "24px");
    await expect(dialog.locator(".actions")).toHaveCSS("margin-top", "32px");
    await expect.poll(() => titleGapsHold(dialog)).toBe(true);
  });

  test("gives the failed-delete banner 24 px above it on both projects", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`S ${testInfo.project.name} Spacing`);
    await createBrew(page, name);
    await page.route("**/api/brews/*", async (route) => {
      if (route.request().method() !== "DELETE") return route.continue();
      await route.fulfill({ status: 503 });
    });

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const dialog = page.locator("mat-dialog-container");
    await dialog.getByRole("button", { name: "Delete brew" }).click();
    await expect(dialog.getByText("Couldn’t delete this brew")).toBeVisible();
    await expect(dialog.locator(".banner-error")).toHaveCSS(
      "margin-top",
      "24px",
    );
  });

  test("removes the 16 px gap under the summary box and the 24 px desktop padding", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`S ${testInfo.project.name} Spacing`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const dialog = page.locator("mat-dialog-container");
    await expect(dialog.locator(".summary")).toHaveCSS("margin-bottom", "0px");
    if (testInfo.project.name === "desktop") {
      await expect(dialog.locator("app-brew-delete-dialog")).not.toHaveCSS(
        "padding-top",
        "24px",
      );
    }
  });

  test("names the delete dialog by its title and describes it by its text", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`A ${testInfo.project.name} Aria`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const dialog = page.getByRole("alertdialog", { name: "Delete this brew?" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleDescription(
      "It will be permanently removed from your journal. This can’t be undone.",
    );
    await expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  test("keeps the title's look with Material's title box and type undone", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`A ${testInfo.project.name} Title`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();

    const dialog = page.locator("mat-dialog-container");
    const h2 = dialog.locator("h2");
    const description = dialog.locator(".description");
    await dialogOpened(dialog);

    await expect(h2).toHaveClass(/\bmat-mdc-dialog-title\b/);
    await expect(h2).toHaveCSS("padding-top", "0px");
    await expect(h2).toHaveCSS("padding-right", "0px");
    await expect(h2).toHaveCSS("padding-bottom", "0px");
    await expect(h2).toHaveCSS("padding-left", "0px");
    await expect(h2).toHaveCSS("margin-top", "0px");
    await expect(h2).toHaveCSS("margin-bottom", "0px");
    await expect(h2).toHaveCSS("font-size", "30px");
    await expect(h2).toHaveCSS("font-weight", "600");
    await expect(h2).toHaveCSS("line-height", "34.5px");
    await expect(h2).toHaveCSS("font-family", /Cormorant Garamond/);
    expect(
      await h2.evaluate((el) => getComputedStyle(el, "::before").content),
    ).toBe("none");
    expect(await h2.evaluate((el) => getComputedStyle(el).letterSpacing)).toBe(
      await description.evaluate((el) => getComputedStyle(el).letterSpacing),
    );

    const titleBox = await h2.boundingBox();
    const textBox = await description.boundingBox();
    expect(titleBox).not.toBeNull();
    expect(textBox).not.toBeNull();
    expect(Math.abs(titleBox!.x - textBox!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(titleBox!.height - 34.5)).toBeLessThanOrEqual(1);
  });

  // a 98-character brew name (B4 allows 100), so the delete dialog is taller than a small phone
  const LONG_DELETE_NAME =
    "Sunday morning washed Ethiopian pour over with the new grinder and the very slow gooseneck";

  async function openDeleteDialogAt(
    page: Page,
    name: string,
    width: number,
    height: number,
  ): Promise<Locator> {
    await page.setViewportSize({ width, height });
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();
    const dialog = page.locator("mat-dialog-container");
    await dialogOpened(dialog);
    return dialog;
  }

  test("caps the delete dialog at 320 × 568 minus 64 px and scrolls its content to the buttons", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName(LONG_DELETE_NAME);
    await createBrew(page, name);
    const dialog = await openDeleteDialogAt(page, name, 320, 568);
    const surface = dialog.locator(".mat-mdc-dialog-surface");

    await expect
      .poll(async () => Math.abs((await boxOf(dialog)).height - 504))
      .toBeLessThanOrEqual(1);
    await expect
      .poll(async () => Math.abs((await boxOf(dialog)).y - 32))
      .toBeLessThanOrEqual(1);
    await expect
      .poll(() => surface.evaluate((el) => el.scrollHeight > el.clientHeight))
      .toBe(true);

    const title = dialog.getByText("Delete this brew?", { exact: true });
    await title.scrollIntoViewIfNeeded();
    const titleBox = await boxOf(title);
    expect(titleBox.y).toBeGreaterThanOrEqual(0);
    expect(titleBox.y + titleBox.height).toBeLessThanOrEqual(568);

    await dialog
      .getByRole("button", { name: "Delete brew" })
      .click({ timeout: 5000 });
    await expect(page.getByText("Brew deleted")).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });

  test("keeps the delete dialog at 375 × 667 minus 64 px after a failed delete, and Keep brew reachable", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName(LONG_DELETE_NAME);
    await createBrew(page, name);
    await page.route("**/api/brews/*", async (route) => {
      if (route.request().method() !== "DELETE") return route.continue();
      await route.fulfill({ status: 503 });
    });
    const dialog = await openDeleteDialogAt(page, name, 375, 667);

    await dialog.getByRole("button", { name: "Delete brew" }).click();
    await expect(dialog.getByText("Couldn’t delete this brew")).toBeVisible();
    await expect
      .poll(async () => Math.abs((await boxOf(dialog)).height - 603))
      .toBeLessThanOrEqual(1);
    await expect
      .poll(async () => Math.abs((await boxOf(dialog)).y - 32))
      .toBeLessThanOrEqual(1);

    const keep = dialog.getByRole("button", { name: "Keep brew" });
    await keep.scrollIntoViewIfNeeded();
    const keepBox = await boxOf(keep);
    const dialogBox = await boxOf(dialog);
    expect(keepBox.x).toBeGreaterThanOrEqual(dialogBox.x);
    expect(keepBox.x + keepBox.width).toBeLessThanOrEqual(
      dialogBox.x + dialogBox.width,
    );
    expect(keepBox.y).toBeGreaterThanOrEqual(dialogBox.y);
    expect(keepBox.y + keepBox.height).toBeLessThanOrEqual(
      dialogBox.y + dialogBox.height,
    );

    await keep.click({ timeout: 5000 });
    await expect(dialog).toHaveCount(0);
    await expect(
      page.locator("app-brew-card").filter({ hasText: name }),
    ).toHaveCount(1);
  });

  test("leaves a short delete dialog unstretched, unscrolled and centred on both projects", async ({
    page,
  }) => {
    const name = uniqueName("Short");
    await createBrew(page, name);
    const viewport = page.viewportSize()!;
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Delete brew" }).click();
    const dialog = page.locator("mat-dialog-container");
    await dialogOpened(dialog);
    const surface = dialog.locator(".mat-mdc-dialog-surface");

    await expect
      .poll(() => surface.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeLessThanOrEqual(1);
    const box = await boxOf(dialog);
    expect(box.height).toBeLessThan(viewport.height - 64);
    await expect
      .poll(async () => {
        const current = await boxOf(dialog);
        return Math.abs(current.y - (viewport.height - current.height) / 2);
      })
      .toBeLessThanOrEqual(1);
  });
});

test.describe("journal filter sheet on phone", () => {
  // MatBottomSheet adds mat-bottom-sheet-container-enter when it opens, then runs the 195 ms
  // _mat-bottom-sheet-enter animation with fill "forwards": once done it stays in getAnimations()
  // as "finished" for as long as the sheet is open, so wait for the class, then for no running animation
  async function sheetOpened(sheet: Locator): Promise<void> {
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveClass(/\bmat-bottom-sheet-container-enter\b/);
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
  }

  async function createFilterBrews(page: Page, p: string): Promise<void> {
    const methods: { id: number; name: string }[] = await (
      await page.request.get("/api/methods")
    ).json();
    const pourOver = methods.find((method) => method.name === "Pour Over")?.id;
    const espresso = methods.find((method) => method.name === "Espresso")?.id;
    expect(pourOver).toBeDefined();
    expect(espresso).toBeDefined();

    const brews = [
      { name: `${p} Light 4a`, methodId: pourOver, roast: "LIGHT", rating: 4 },
      { name: `${p} Light 5`, methodId: pourOver, roast: "LIGHT", rating: 5 },
      { name: `${p} Light 4b`, methodId: pourOver, roast: "LIGHT", rating: 4 },
      { name: `${p} Dark 5`, methodId: pourOver, roast: "DARK", rating: 5 },
      {
        name: `${p} Espresso 5`,
        methodId: espresso,
        roast: "LIGHT",
        rating: 5,
      },
    ];
    for (const brew of brews) {
      const response = await page.request.post("/api/brews", {
        data: {
          ...brew,
          beanName: "AA Kiambu",
          origin: "Kenya",
          brewDate: "2026-10-25",
          notes: null,
        },
      });
      expect(response.status()).toBe(201);
    }
  }

  // the sheet's Pour Over, Light and 4+ beans state, from a fresh journal
  async function setUpPourOverLightFourPlus(
    page: Page,
    p: string,
  ): Promise<void> {
    await page.locator("#q").fill(p);
    await page.getByRole("button", { name: /Filters/ }).click();
    const sheet = page.locator("mat-bottom-sheet-container");
    await sheet.locator("#s-method").click();
    await page.getByRole("option", { name: "Pour Over", exact: true }).click();
    await sheet.locator("mat-button-toggle", { hasText: "Light" }).click();
    await sheet
      .getByRole("radiogroup", { name: "Minimum rating" })
      .locator("label")
      .nth(3)
      .click();
    await sheet.locator("#s-sort").click();
    await page
      .getByRole("option", { name: "Highest rated", exact: true })
      .click();
  }

  test("filters by search, method, roast and rating from the sheet, and shows the count and badge", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const p = uniqueName("F");
    await createFilterBrews(page, p);
    await page.goto("/journal");
    await setUpPourOverLightFourPlus(page, p);
    const sheet = page.locator("mat-bottom-sheet-container");

    await expect(sheet.locator("legend .opt")).toHaveText("4+ beans");
    await expect(
      sheet.getByRole("radiogroup", { name: "Minimum rating" }),
    ).toBeVisible();
    await expect(
      sheet.getByRole("radiogroup", { name: "Rating", exact: true }),
    ).toHaveCount(0);
    await sheet.getByRole("button", { name: "Show 3 brews" }).click();

    await expect(sheet).toHaveCount(0);
    await expect(page.locator("app-brew-card")).toHaveCount(3);
    await expect(page.getByRole("button", { name: /Filters/ })).toHaveText(
      /Filters\s*4\s*$/,
    );
  });

  test("shows Any rating and drops minRating from the URL when bean 1 is tapped", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const p = uniqueName("F");
    await createFilterBrews(page, p);
    await page.goto("/journal");
    await setUpPourOverLightFourPlus(page, p);
    const sheet = page.locator("mat-bottom-sheet-container");
    await sheet.getByRole("button", { name: "Close filters" }).click();
    await expect(sheet).toHaveCount(0);

    await page.getByRole("button", { name: /Filters/ }).click();
    await sheet
      .getByRole("radiogroup", { name: "Minimum rating" })
      .locator("label")
      .nth(0)
      .click();

    await expect(sheet.locator("legend .opt")).toHaveText("Any rating");
    await expect(page).not.toHaveURL(/minRating/);
    await expect(
      sheet.getByRole("button", { name: "Show 3 brews" }),
    ).toBeVisible();
    await sheet.getByRole("button", { name: "Close filters" }).click();
    await expect(page.getByRole("button", { name: /Filters/ })).toHaveText(
      /Filters\s*3\s*$/,
    );
  });

  test("moves the minimum rating with the arrow keys and keeps it in the URL", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await page.goto("/journal");
    await page.getByRole("button", { name: /Filters/ }).click();
    const sheet = page.locator("mat-bottom-sheet-container");
    const picker = sheet.getByRole("radiogroup", { name: "Minimum rating" });
    await expect(sheet.locator("legend .opt")).toHaveText("Any rating");

    await sheet.getByRole("radio", { name: "Any rating", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(sheet.locator("legend .opt")).toHaveText("2+ beans");
    await expect(page).toHaveURL(/[?&]minRating=2(&|$)/);

    await page.keyboard.press("ArrowLeft");
    await expect(sheet.locator("legend .opt")).toHaveText("Any rating");
    await expect(page).not.toHaveURL(/minRating/);
    await page.keyboard.press("ArrowLeft");
    await expect(sheet.locator("legend .opt")).toHaveText("Any rating");
    await expect(page).not.toHaveURL(/minRating/);

    await picker.locator("label").nth(4).click();
    await expect(sheet.locator("legend .opt")).toHaveText("5 beans only");
    await sheet
      .getByRole("radio", { name: "At least 5 beans", exact: true })
      .focus();
    await page.keyboard.press("ArrowRight");
    await expect(sheet.locator("legend .opt")).toHaveText("5 beans only");
    await expect(page).toHaveURL(/[?&]minRating=5(&|$)/);
  });

  test("shows the 36×4 grab handle centred above the sheet's title", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await createBrew(page, uniqueName(`Handle ${testInfo.project.name}`));
    await page.goto("/journal");
    await page.getByRole("button", { name: /Filters/ }).click();
    const sheet = page.locator("mat-bottom-sheet-container");
    await sheetOpened(sheet);
    const handle = sheet.locator(".sheet-handle");
    const title = sheet.getByRole("heading", { name: "Filter & sort" });
    await expect(handle).toBeVisible();

    const handleBox = await handle.boundingBox();
    const sheetBox = await sheet.boundingBox();
    const titleBox = await title.boundingBox();
    expect(handleBox).not.toBeNull();
    expect(sheetBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(Math.abs(handleBox!.width - 36)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(handleBox!.height - 4)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(handleBox!.y - sheetBox!.y - 8)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(
        handleBox!.x +
          handleBox!.width / 2 -
          (sheetBox!.x + sheetBox!.width / 2),
      ),
    ).toBeLessThanOrEqual(1);
    const colors = await handle.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        background: style.backgroundColor,
        radius: style.borderTopLeftRadius,
      };
    });
    expect(colors.background).toBe("rgb(181, 165, 146)");
    expect(colors.radius).not.toBe("0px");
    expect(titleBox!.y).toBeGreaterThan(handleBox!.y + 4);
  });

  test("stacks Show brews above Clear all at full width on phone", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await createBrew(page, uniqueName(`Stack ${testInfo.project.name}`));
    await page.goto("/journal");
    await page.getByRole("button", { name: /Filters/ }).click();
    const sheet = page.locator("mat-bottom-sheet-container");
    await sheetOpened(sheet);
    const show = () => sheet.getByRole("button", { name: /^Show \d+ brews?$/ });
    const clearAll = () => sheet.getByRole("button", { name: "Clear all" });

    await expectStacked(page, [show(), clearAll()]);
    await page.setViewportSize({ width: 320, height: 844 });
    await expectStacked(page, [show(), clearAll()]);
  });

  test("pads the sheet's head, body and foot 24 px from the sheet's edges", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await createBrew(page, uniqueName(`Pad ${testInfo.project.name}`));
    await page.goto("/journal");
    await page.getByRole("button", { name: /Filters/ }).click();
    const sheet = page.locator("mat-bottom-sheet-container");
    await sheetOpened(sheet);
    const title = sheet.getByRole("heading", { name: "Filter & sort" });
    const close = sheet.getByRole("button", { name: "Close filters" });
    const methodField = sheet.locator("mat-form-field:has(#s-method)");
    const clearAll = sheet.getByRole("button", { name: "Clear all" });
    const show = sheet.getByRole("button", { name: /^Show \d+ brews?$/ });

    const padding = await sheet.evaluate((el) => {
      const style = getComputedStyle(el);
      return [
        style.paddingTop,
        style.paddingRight,
        style.paddingBottom,
        style.paddingLeft,
      ];
    });
    expect(padding).toEqual(["0px", "0px", "0px", "0px"]);

    const sheetBox = await sheet.boundingBox();
    const titleBox = await title.boundingBox();
    const closeBox = await close.boundingBox();
    const fieldBox = await methodField.boundingBox();
    const clearBox = await clearAll.boundingBox();
    const showBox = await show.boundingBox();
    expect(sheetBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(closeBox).not.toBeNull();
    expect(fieldBox).not.toBeNull();
    expect(clearBox).not.toBeNull();
    expect(showBox).not.toBeNull();
    const left = sheetBox!.x;
    const right = sheetBox!.x + sheetBox!.width;

    expect(Math.abs(titleBox!.x - left - 24)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(right - (closeBox!.x + closeBox!.width) - 16),
    ).toBeLessThanOrEqual(1);
    expect(Math.abs(fieldBox!.x - left - 24)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(right - (fieldBox!.x + fieldBox!.width) - 24),
    ).toBeLessThanOrEqual(1);
    expect(Math.abs(clearBox!.x - left - 24)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(showBox!.x + showBox!.width - (right - 24)),
    ).toBeLessThanOrEqual(1);
  });

  test("keeps the handle out of focus and the sheet without horizontal scroll", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await createBrew(page, uniqueName(`Focus ${testInfo.project.name}`));
    await page.goto("/journal");
    await page.getByRole("button", { name: /Filters/ }).click();
    const sheet = page.locator("mat-bottom-sheet-container");
    await sheetOpened(sheet);
    await expect(
      sheet.getByRole("button", { name: "Close filters" }),
    ).toBeFocused();

    await page.keyboard.press("Shift+Tab");
    expect(
      await page.evaluate(
        () =>
          document.activeElement?.classList.contains("sheet-handle") ?? false,
      ),
    ).toBe(false);
    expect(
      await sheet.evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true);

    const body = await sheet
      .locator(".sheet-body")
      .evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(body.scroll).toBeLessThanOrEqual(body.client);
    const sheetWidths = await sheet.evaluate((el) => ({
      scroll: el.scrollWidth,
      client: el.clientWidth,
    }));
    expect(sheetWidths.scroll).toBeLessThanOrEqual(sheetWidths.client);
  });

  // opens Filter & sort at the given viewport, from a journal with one brew
  async function openFilterSheetAt(
    page: Page,
    width: number,
    height: number,
    name: string,
  ): Promise<Locator> {
    await createBrew(page, name);
    await page.setViewportSize({ width, height });
    await page.goto("/journal");
    await page.getByRole("button", { name: /Filters/ }).click();
    const sheet = page.locator("mat-bottom-sheet-container");
    await sheetOpened(sheet);
    return sheet;
  }

  test("fits Filter & sort at 320 × 640 and 375 × 667 with × Close filters, Show and Clear all on screen", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    for (const [width, height] of [
      [320, 640],
      [375, 667],
    ] as const) {
      const sheet = await openFilterSheetAt(
        page,
        width,
        height,
        uniqueName(`Fit ${width}`),
      );
      const close = sheet.getByRole("button", { name: "Close filters" });
      const show = sheet.getByRole("button", { name: /^Show \d+ brews?$/ });
      const clearAll = sheet.getByRole("button", { name: "Clear all" });

      for (const button of [close, show, clearAll]) {
        await expect
          .poll(async () => {
            const box = await boxOf(button);
            return (
              box.x >= -1 &&
              box.y >= -1 &&
              box.x + box.width <= width + 1 &&
              box.y + box.height <= height + 1
            );
          })
          .toBe(true);
      }
      await expect
        .poll(async () => {
          const box = await boxOf(clearAll);
          return Math.abs(box.y + box.height - (height - 24));
        })
        .toBeLessThanOrEqual(1);
      await expect
        .poll(async () => (await boxOf(sheet)).height)
        .toBeLessThanOrEqual(0.9 * height + 1);
      await expect
        .poll(() => sheet.evaluate((el) => el.scrollHeight - el.clientHeight))
        .toBeLessThanOrEqual(1);

      await sheet.getByRole("button", { name: "Close filters" }).click();
      await expect(page.locator("mat-bottom-sheet-container")).toHaveCount(0);
    }
  });

  test("keeps the body scrolling at 320 × 568 with the handle, title, × and buttons in place", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const sheet = await openFilterSheetAt(
      page,
      320,
      568,
      uniqueName("Scroll 320"),
    );
    const body = sheet.locator(".sheet-body");
    const handle = sheet.locator(".sheet-handle");
    const title = sheet.getByRole("heading", { name: "Filter & sort" });
    const close = sheet.getByRole("button", { name: "Close filters" });
    const clearAll = sheet.getByRole("button", { name: "Clear all" });
    const foot = sheet.locator(".sheet-foot");

    await expect
      .poll(async () => Math.abs((await boxOf(sheet)).height - 511.2))
      .toBeLessThanOrEqual(1);
    await expect
      .poll(async () => Math.abs((await boxOf(handle)).height - 4))
      .toBeLessThanOrEqual(0.5);
    await expect
      .poll(() => body.evaluate((el) => el.scrollHeight > el.clientHeight))
      .toBe(true);

    const before = {
      handle: (await boxOf(handle)).y,
      title: (await boxOf(title)).y,
      close: (await boxOf(close)).y,
      clearAll: (await boxOf(clearAll)).y,
    };

    await sheet.locator("#s-sort").scrollIntoViewIfNeeded();
    const sort = await boxOf(sheet.locator("#s-sort"));
    const footTop = (await boxOf(foot)).y;
    expect(sort.y + sort.height).toBeLessThanOrEqual(footTop + 1);
    await expect
      .poll(() => body.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0);
    expect(await sheet.evaluate((el) => el.scrollTop)).toBe(0);

    expect(
      Math.abs((await boxOf(handle)).y - before.handle),
    ).toBeLessThanOrEqual(1);
    expect(Math.abs((await boxOf(title)).y - before.title)).toBeLessThanOrEqual(
      1,
    );
    expect(Math.abs((await boxOf(close)).y - before.close)).toBeLessThanOrEqual(
      1,
    );
    expect(
      Math.abs((await boxOf(clearAll)).y - before.clearAll),
    ).toBeLessThanOrEqual(1);
  });

  test("fits the Roast control at 320 px and gives its four segments equal width at 390 px", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const sheet = await openFilterSheetAt(
      page,
      320,
      640,
      uniqueName("Roast 320"),
    );
    const group = sheet.locator("mat-button-toggle-group");
    const dark = sheet.locator("mat-button-toggle", { hasText: "Dark" });

    const groupBox = await boxOf(group);
    const darkBox = await boxOf(dark);
    const scrolls = await group.evaluate((el) => ({
      scroll: el.scrollWidth,
      client: el.clientWidth,
    }));
    expect(scrolls.scroll).toBeLessThanOrEqual(scrolls.client);
    expect(darkBox.x + darkBox.width).toBeLessThanOrEqual(
      groupBox.x + groupBox.width + 1,
    );

    await page.setViewportSize({ width: 390, height: 844 });
    const toggles = await sheet.locator("mat-button-toggle").all();
    const widths: number[] = [];
    for (const toggle of toggles) widths.push((await boxOf(toggle)).width);
    expect(widths).toHaveLength(4);
    for (const width of widths) {
      expect(Math.abs(width - widths[0])).toBeLessThanOrEqual(0.5);
    }
  });

  test("gives Filter & sort the design's backdrop and shadow, named, and keeps it inside the phone screen", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const sheet = await openFilterSheetAt(
      page,
      390,
      844,
      uniqueName("Named 390"),
    );

    await expect(
      page.getByRole("dialog", { name: "Filter & sort", exact: true }),
    ).toBeVisible();
    await expectBackdrop(page);
    await expectFloatShadow(sheet);
  });

  test("fits the content at 390 × 844 without stretching the sheet to 90%", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const sheet = await openFilterSheetAt(
      page,
      390,
      844,
      uniqueName("Fit 390"),
    );
    const body = sheet.locator(".sheet-body");

    await expect
      .poll(() => body.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeLessThanOrEqual(1);
    const box = await boxOf(sheet);
    expect(box.height).toBeLessThan(759);
    await expect
      .poll(async () => {
        const box = await boxOf(sheet);
        return Math.abs(box.y + box.height - 844);
      })
      .toBeLessThanOrEqual(1);
  });

  test("leaves 4 px under every label of Filter & sort", async ({
    page,
  }, testInfo) => {
    const sheet =
      testInfo.project.name === "phone"
        ? await openFilterSheetAt(page, 390, 844, uniqueName("Gap 390"))
        : await openFilterSheetAt(page, 1024, 768, uniqueName("Gap 1024"));

    const gaps = () =>
      sheet.locator(".sheet-body > .field").evaluateAll((fields) =>
        fields.map((field) => {
          const label = field.querySelector(".field-label")!;
          const control = label.nextElementSibling!;
          return Math.round(
            control.getBoundingClientRect().top -
              label.getBoundingClientRect().bottom,
          );
        }),
      );
    await expect.poll(gaps).toEqual([4, 4, 4, 4]);
  });
});

test.describe("journal brew detail", () => {
  test("shows the detail 640 px wide with 48 px padding on desktop", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName(`D ${testInfo.project.name} Wide`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    const detail = page.locator("app-brew-detail-dialog");
    await detailOpened(page, testInfo.project.name === "phone");

    const box = await detail.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box!.width - 640)).toBeLessThanOrEqual(1);
    await expect(detail).toHaveCSS("padding-left", "48px");
    await expect(detail).toHaveCSS("padding-top", "48px");
  });

  test("keeps the detail inside the 390 px phone screen with no horizontal scroll", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName(`D ${testInfo.project.name} Pad`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    const detail = page.locator("app-brew-detail-dialog");
    await detailOpened(page, testInfo.project.name === "phone");

    const box = await detail.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(scrollWidth).toBeLessThanOrEqual(390);
  });

  test("keeps the Rating beans and the label on one line inside the Rating cell", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`D ${testInfo.project.name} Rating`);
    await createBrew(page, name, 2);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, testInfo.project.name === "phone");

    const cell = page.locator("app-brew-detail-dialog .facts > div").first();
    const beans = cell.locator("app-bean-rating");
    const label = cell.locator(".rating-text");
    await expect(label).toHaveText("2 of 5");

    const labelBox = await label.boundingBox();
    const beansBox = await beans.boundingBox();
    const cellBox = await cell.boundingBox();
    expect(labelBox).not.toBeNull();
    expect(beansBox).not.toBeNull();
    expect(cellBox).not.toBeNull();
    const l = labelBox!;
    const b = beansBox!;
    const c = cellBox!;
    expect(l.height).toBeLessThanOrEqual(20);
    const centre = l.y + l.height / 2;
    expect(centre).toBeGreaterThanOrEqual(b.y);
    expect(centre).toBeLessThanOrEqual(b.y + b.height);
    expect(l.x).toBeGreaterThan(b.x + b.width);
    expect(l.x + l.width).toBeLessThanOrEqual(c.x + c.width);
  });

  test("pads the detail 24 px on phone and 48 px on desktop", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`D ${testInfo.project.name} Pad`);
    await createBrew(page, name, 2);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, testInfo.project.name === "phone");

    const detail = page.locator("app-brew-detail-dialog");
    if (testInfo.project.name === "phone") {
      await expect(detail).toHaveCSS("padding-left", "24px");
      await expect(detail).toHaveCSS("padding-right", "24px");
      await expect(detail).toHaveCSS("padding-bottom", "24px");
    } else {
      await expect(detail).toHaveCSS("padding-top", "48px");
      await expect(detail).toHaveCSS("padding-right", "48px");
      await expect(detail).toHaveCSS("padding-bottom", "48px");
      await expect(detail).toHaveCSS("padding-left", "48px");
    }
  });

  test("shows Bean · Origin in body-md, not body-sm", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`D ${testInfo.project.name} Bean`);
    await createBrew(page, name, 2);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, testInfo.project.name === "phone");

    const detail = page.locator("app-brew-detail-dialog");
    await expect(
      detail.getByText("Santos · Brazil", { exact: true }),
    ).toBeVisible();
    await expect(
      detail.getByText("Santos · Brazil", { exact: true }),
    ).toHaveCSS("font-size", "15px");
    await expect(detail.locator(".rating-text")).toHaveCSS("font-size", "13px");
  });

  test("shows the brew name in headline-md on phone and headline-lg on desktop", async ({
    page,
  }, testInfo) => {
    const name = uniqueName(`D ${testInfo.project.name} Name`);
    await createBrew(page, name, 2);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, testInfo.project.name === "phone");

    const heading = page.locator("app-brew-detail-dialog h2.name");
    await expect(heading).toHaveText(name);
    await expect(heading).toHaveCSS(
      "font-size",
      testInfo.project.name === "phone" ? "30px" : "40px",
    );
  });

  test("stacks Edit brew above Delete at full width on phone", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName(`D ${testInfo.project.name} Act`);
    await createBrew(page, name, 2);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, true);

    const sheet = page.locator("mat-bottom-sheet-container");
    const edit = () =>
      sheet.getByRole("button", { name: "Edit brew", exact: true });
    const del = () =>
      sheet.getByRole("button", { name: "Delete", exact: true });
    await expectStacked(page, [edit(), del()]);
    await page.setViewportSize({ width: 320, height: 844 });
    await expectStacked(page, [edit(), del()]);
  });

  test("gives the phone detail sheet the design's backdrop and shadow, named by the brew", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName(`D ${testInfo.project.name} Sheet`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, true);

    await expectBackdrop(page);
    await expectFloatShadow(page.locator("mat-bottom-sheet-container"));
    await expect(page.getByRole("dialog", { name, exact: true })).toBeVisible();
  });

  test("keeps Delete left and Edit brew right at their own widths on desktop", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName(`D ${testInfo.project.name} Act`);
    await createBrew(page, name, 2);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, testInfo.project.name === "phone");

    const detail = page.locator("app-brew-detail-dialog");
    const actions = await detail.locator(".actions").boundingBox();
    const del = await detail
      .getByRole("button", { name: "Delete", exact: true })
      .boundingBox();
    const edit = await detail
      .getByRole("button", { name: "Edit brew", exact: true })
      .boundingBox();
    expect(actions).not.toBeNull();
    expect(del).not.toBeNull();
    expect(edit).not.toBeNull();
    const a = actions!;
    const d = del!;
    const e = edit!;
    expect(Math.abs(d.y - e.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(d.x - a.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(e.x + e.width - (a.x + a.width))).toBeLessThanOrEqual(1);
    expect(e.x - (d.x + d.width)).toBeGreaterThan(100);
  });

  test("caps the desktop detail at 64 px less than the viewport and scrolls its content", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName(`D ${testInfo.project.name} Tall`);
    const notes = "Bright citrus, honeyed body and a long cocoa finish. "
      .repeat(36)
      .trim();
    await createBrew(page, name, 5, notes);

    await page.setViewportSize({ width: 1440, height: 700 });
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    const dialog = page.locator("mat-dialog-container");
    const host = dialog.locator("app-brew-detail-dialog");
    const surface = dialog.locator(".mat-mdc-dialog-surface");
    const edit = dialog.getByRole("button", { name: "Edit brew" });
    const del = dialog.getByRole("button", { name: "Delete", exact: true });
    await dialogOpened(dialog);

    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        return (
          box !== null &&
          box.height <= 637 &&
          Math.abs(box.y - 32) <= 1 &&
          Math.abs(box.y - (700 - box.height) / 2) <= 1 &&
          Math.abs(box.width - 640) <= 1
        );
      })
      .toBe(true);
    await expect(host).toHaveCSS("padding-top", "48px");
    await expect(host).toHaveCSS("padding-left", "48px");
    expect(
      await surface.evaluate((el) => el.scrollHeight > el.clientHeight),
    ).toBe(true);
    expect(await surface.evaluate((el) => el.scrollTop)).toBe(0);

    await edit.scrollIntoViewIfNeeded();
    expect(await surface.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(edit).toBeInViewport();
    await expect(del).toBeInViewport();
    await edit.click({ timeout: 5000 });
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Save changes" }),
    ).toBeVisible();
  });

  test("caps the phone detail sheet at 90% so Delete stays reachable", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName(`D ${testInfo.project.name} Tall`);
    const notes = "Bright citrus, honeyed body and a long cocoa finish. "
      .repeat(36)
      .trim();
    await createBrew(page, name, 5, notes);

    await page.setViewportSize({ width: 390, height: 640 });
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    const dialog = page.locator("mat-bottom-sheet-container");
    const host = dialog.locator("app-brew-detail-dialog");
    const del = dialog.getByRole("button", { name: "Delete", exact: true });
    await detailOpened(page, true);

    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        return (
          box !== null &&
          box.height <= 577 &&
          Math.abs(box.y + box.height - 640) <= 1
        );
      })
      .toBe(true);
    await expect(host).toHaveCSS("padding-top", "8px");
    expect(
      await dialog.evaluate((el) => el.scrollHeight > el.clientHeight),
    ).toBe(true);

    await del.scrollIntoViewIfNeeded();
    await del.click({ timeout: 5000 });
    await expect(
      page.getByRole("alertdialog", { name: "Delete this brew?" }),
    ).toBeVisible();
  });

  test("does not cap, scroll or move a desktop detail that fits the viewport", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName(`D ${testInfo.project.name} Short`);
    await createBrew(page, name);

    await page.setViewportSize({ width: 1440, height: 1600 });
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    const dialog = page.locator("mat-dialog-container");
    const surface = dialog.locator(".mat-mdc-dialog-surface");
    await dialogOpened(dialog);

    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        return (
          box !== null &&
          box.height < 1536 &&
          Math.abs(box.y - (1600 - box.height) / 2) <= 1 &&
          Math.abs(box.width - 640) <= 1
        );
      })
      .toBe(true);
    expect(
      await surface.evaluate((el) => el.scrollHeight > el.clientHeight),
    ).toBe(false);
  });
  test("gives the phone detail 8 px on top and 24 px elsewhere, with its handle row above the kicker", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName(`D ${testInfo.project.name} Handle`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    const detail = page.locator("app-brew-detail-dialog");
    const handle = detail.locator(".sheet-handle");
    const kicker = detail.locator(".kicker");
    await detailOpened(page, true);

    await expect(detail).toHaveCSS("padding-top", "8px");
    await expect(detail).toHaveCSS("padding-right", "24px");
    await expect(detail).toHaveCSS("padding-bottom", "24px");
    await expect(detail).toHaveCSS("padding-left", "24px");
    const box = await detail.boundingBox();
    const handleBox = await handle.boundingBox();
    const kickerBox = await kicker.boundingBox();
    expect(Math.abs(handleBox!.width - 36)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(handleBox!.height - 4)).toBeLessThanOrEqual(0.5);
    expect(
      Math.abs(handleBox!.x + handleBox!.width / 2 - (box!.x + box!.width / 2)),
    ).toBeLessThanOrEqual(1);
    expect(Math.abs(handleBox!.y - box!.y - 16)).toBeLessThanOrEqual(1);
    expect(Math.abs(kickerBox!.y - box!.y - 36)).toBeLessThanOrEqual(1);
  });

  test("keeps the desktop detail without a handle row and with 48 px padding on every side", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName(`D ${testInfo.project.name} Handle`);
    await createBrew(page, name);

    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    const detail = page.locator("app-brew-detail-dialog");
    await detailOpened(page, false);

    await expect(detail.locator(".handle-host")).toBeHidden();
    await expect(detail).toHaveCSS("padding-top", "48px");
    await expect(detail).toHaveCSS("padding-right", "48px");
    await expect(detail).toHaveCSS("padding-bottom", "48px");
    await expect(detail).toHaveCSS("padding-left", "48px");
  });

  // the × of the detail
  async function detailClose(page: Page): Promise<Locator> {
    return page
      .locator("app-brew-detail-dialog")
      .getByRole("button", { name: "Close", exact: true });
  }

  async function closeRingDisplay(close: Locator): Promise<string> {
    return close.evaluate(
      (el) =>
        getComputedStyle(el.querySelector(".mat-focus-indicator")!, "::before")
          .display,
    );
  }

  test("opened by mouse, the detail's × is focused with no fill and no ring", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName("D desktop Mouse");
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, false);

    const close = await detailClose(page);
    await expect(close).toBeFocused();
    await expect.poll(() => fillOpacity(close)).toBe("0");
    await expect(close).toHaveCSS("outline-style", "none");
    await expect.poll(() => closeRingDisplay(close)).toBe("none");
  });

  test("opened by keyboard, the detail's × shows only the 2 px terracotta ring", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName("D desktop Keyboard");
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).focus();
    await page.keyboard.press("Enter");
    await detailOpened(page, false);

    const close = await detailClose(page);
    await expect(close).toBeFocused();
    await expect(close).toHaveCSS("outline-style", "solid");
    await expect(close).toHaveCSS("outline-width", "2px");
    await expect(close).toHaveCSS("outline-color", "rgb(180, 83, 42)");
    await expect(close).toHaveCSS("outline-offset", "2px");
    await expect.poll(() => fillOpacity(close)).toBe("0");
    await expect.poll(() => closeRingDisplay(close)).toBe("none");
  });

  test("hovering the detail's × shows the hover fill", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const name = uniqueName("D desktop Hover");
    await createBrew(page, name);
    await page.goto(`/journal?q=${encodeURIComponent(name)}`);
    await page.getByRole("button", { name, exact: true }).click();
    await detailOpened(page, false);

    const close = await detailClose(page);
    await close.hover();
    await expect.poll(() => fillOpacity(close)).toBe("0.08");
  });
});

test.describe("journal URL", () => {
  test("keeps the search, filters, sort and page in the URL across reload and Back, and scrolls the grid top below the header", async ({
    page,
  }, testInfo) => {
    const p = uniqueName(`URL ${testInfo.project.name}`);
    const methods: { id: number; name: string }[] = await (
      await page.request.get("/api/methods")
    ).json();
    const pourOverId = methods.find(
      (method) => method.name === "Pour Over",
    )?.id;
    expect(pourOverId).toBeDefined();
    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");

    const ids: number[] = [];
    try {
      for (let n = 1; n <= 14; n++) {
        const response = await page.request.post("/api/brews", {
          data: {
            name: `${p} ${String(n).padStart(2, "0")}`,
            beanName: "AA Kiambu",
            origin: "Kenya",
            methodId: pourOverId,
            roast: "LIGHT",
            rating: 4,
            brewDate: today,
            notes: null,
          },
        });
        expect(response.status()).toBe(201);
        ids.push((await response.json()).id);
      }

      await page.goto(
        `/journal?q=${encodeURIComponent(p)}&roast=LIGHT&minRating=4&sort=HIGHEST&page=2`,
      );
      const cards = page.locator("app-brew-card");
      await expect(cards).toHaveCount(2);
      await expect(page.getByText("Showing 13–14 of 14")).toBeVisible();
      await expect(page.locator(".grid-top")).toHaveCSS(
        "scroll-margin-top",
        testInfo.project.name === "phone" ? "73px" : "81px",
      );

      await page.reload();
      await expect(cards).toHaveCount(2);
      await expect(page.getByText("Showing 13–14 of 14")).toBeVisible();

      await page.getByRole("button", { name: "Previous page" }).click();
      await expect(page.getByText("Showing 1–12 of 14")).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(/page=2$/);
      await expect(cards).toHaveCount(2);
      await expect(page.getByText("Showing 13–14 of 14")).toBeVisible();
    } finally {
      for (const id of ids) {
        const response = await page.request.delete(`/api/brews/${id}`);
        expect(response.status()).toBe(204);
      }
    }
  });

  // the grid top's distance from the top of the viewport, once it has stopped moving for 250 ms
  async function gridTopAtRest(page: Page): Promise<number | null> {
    const top = () =>
      page
        .locator(".grid-top")
        .evaluate((el) => Math.round(el.getBoundingClientRect().top));
    const before = await top();
    await page.waitForTimeout(250);
    return (await top()) === before ? before : null;
  }

  // every list request answers 400 ms late, so the skeletons stay on the page while it scrolls
  async function slowList(page: Page): Promise<void> {
    await page.route(/\/api\/brews\?/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.continue();
    });
  }

  // 25 brews named "<p> 01" … "<p> 25" in a new method, so a search for <p> has two pages
  async function createPagingBrews(page: Page, p: string) {
    return createMethodWithBrews(
      page,
      uniqueName("Paging"),
      Array.from({ length: 25 }, (_, index) => ({
        name: `${p} ${String(index + 1).padStart(2, "0")}`,
        beanName: "AA Kiambu",
        origin: "Kenya",
        brewDate: "2026-10-25",
      })),
    );
  }

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test(`paging puts the grid top 16 px below the header, reduced motion: ${reducedMotion}`, async ({
      page,
    }, testInfo) => {
      await page.emulateMedia({ reducedMotion });
      const p = uniqueName(`Paging ${testInfo.project.name}`);
      const method = await createPagingBrews(page, p);
      const gridTop = testInfo.project.name === "phone" ? 73 : 81;
      try {
        await page.goto(`/journal?q=${encodeURIComponent(p)}`);
        await expect(page.locator("app-brew-card")).toHaveCount(12);
        await slowList(page);

        await page.getByRole("button", { name: "Next page" }).click();
        await expect(page.getByText("Showing 13–24 of 25")).toBeVisible();
        await expect(
          page.locator("app-brew-card").first().locator(".stretched-link"),
        ).toBeFocused();
        await expect(page).toHaveURL(/page=2$/);
        await expect.poll(() => gridTopAtRest(page)).toBe(gridTop);

        await page.getByRole("button", { name: "Previous page" }).click();
        await expect(page.getByText("Showing 1–12 of 25")).toBeVisible();
        await expect(
          page.locator("app-brew-card").first().locator(".stretched-link"),
        ).toBeFocused();
        await expect.poll(() => gridTopAtRest(page)).toBe(gridTop);
      } finally {
        await removeWithBrews(page, method);
      }
    });
  }

  test("typing in Search keeps the scroll place", async ({
    page,
  }, testInfo) => {
    const p = uniqueName(`Paging ${testInfo.project.name}`);
    const method = await createPagingBrews(page, p);
    try {
      await page.goto(`/journal?q=${encodeURIComponent(p.slice(0, -1))}`);
      await expect(page.locator("app-brew-card")).toHaveCount(12);
      await slowList(page);
      await page.evaluate(() => window.scrollTo(0, 120));

      await page.locator("#q").fill(p);
      await expect
        .poll(() => new URL(page.url()).searchParams.get("q"))
        .toBe(p);
      await expect(page.locator("app-brew-card")).toHaveCount(12);
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThanOrEqual(100);
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeLessThanOrEqual(140);
    } finally {
      await removeWithBrews(page, method);
    }
  });
});
