import { test, expect, type Page } from "@playwright/test";
import { uniqueName } from "./support";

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

  test("spans the phone toolbar and hides its caption visually", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await openJournalWithBrew(page, testInfo.project.name);

    const toolbar = page.locator("app-journal-toolbar .toolbar");
    const field = toolbar.locator("mat-form-field", {
      has: page.locator("#q-m"),
    });
    const filters = toolbar.locator("button", { hasText: "Filters" });
    const caption = toolbar.locator('label[for="q-m"]');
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

    await expect(caption).toBeHidden();
    await expect(page.locator("#q-m")).toHaveAccessibleName(
      "Search brew names",
    );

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

  test("hides the Sort select on phone, and keeps the search", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await openJournalWithBrew(page, testInfo.project.name);

    await expect(page.locator("#f-sort")).toBeHidden();
    await expect(page.locator("#f-sort-label")).toBeHidden();
    await expect(page.locator("#q-m")).toBeVisible();
    await expect(page.locator("#q")).toHaveCount(0);
  });

  test("shows the Sort select from 768 px wide, and hides it below", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await openJournalWithBrew(page, testInfo.project.name);

    await page.setViewportSize({ width: 767, height: 900 });
    await expect(page.locator("#f-sort")).toBeHidden();

    await page.setViewportSize({ width: 768, height: 900 });
    await expect(page.locator("#f-sort")).toBeVisible();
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

test.describe("journal filter sheet on phone", () => {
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
    await page.locator("#q-m").fill(p);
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
});
