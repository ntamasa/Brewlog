import { expect, test, type Route } from "@playwright/test";
import {
  createMethodWithBrews,
  ensureLongNameMethod,
  expectBackdrop,
  expectFloatShadow,
  expectOneLine,
  LONG_NAME,
  openMethodsDialog,
  methodsContainer,
  openRenameStep,
  uniqueName,
  waitForSheetSettled,
} from "./support";

test.describe("brew methods", () => {
  test("adds a method from the journal and refuses the same name again", async ({
    page,
  }) => {
    const name = uniqueName("Chemex");
    try {
      await page.goto("/journal");
      await expect(
        page.getByRole("heading", { name: "Your brews" }),
      ).toBeVisible();

      await page.getByRole("button", { name: "Manage methods" }).click();
      const dialog = methodsContainer(page);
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
    } finally {
      const listed = await page.request.get("/api/methods");
      expect(listed.status()).toBe(200);
      const methods = (await listed.json()) as { id: number; name: string }[];
      for (const method of methods.filter((m) => m.name === name)) {
        const removed = await page.request.post(
          `/api/methods/${method.id}/delete`,
          { data: { reassignments: [] } },
        );
        expect(removed.status()).toBe(200);
      }
    }
  });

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

  test("phone: the methods handle sits 8 px below the sheet's top, 12 px above the title", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const { dialog, title } = await openMethodsDialog(page);
    const handle = dialog.locator(".sheet-handle");

    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        const handleBox = await handle.boundingBox();
        const titleBox = await title.boundingBox();
        if (!box || !handleBox || !titleBox) return false;
        return (
          Math.abs(handleBox.width - 36) <= 0.5 &&
          Math.abs(handleBox.height - 4) <= 0.5 &&
          Math.abs(
            handleBox.x + handleBox.width / 2 - (box.x + box.width / 2),
          ) <= 1 &&
          Math.abs(handleBox.y - box.y - 8) <= 1 &&
          Math.abs(titleBox.y - box.y - 24) <= 1 &&
          Math.abs(titleBox.y - (handleBox.y + handleBox.height) - 12) <= 1
        );
      })
      .toBe(true);
  });

  test("phone: the methods over the form have the handle 8 px below their top and the title 24 px", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await page.goto("/journal");
    await page.locator('button.mat-mdc-fab[aria-label="Add brew"]').click();
    await waitForSheetSettled(page);
    await page.getByRole("combobox", { name: "Brew method" }).click();
    await page.getByRole("option", { name: "Manage methods…" }).click();

    const over = page.locator(".brewlog-sheet-dialog mat-dialog-container");
    const title = over.getByRole("heading", { name: "Brew methods" });
    await expect(title).toBeVisible();
    await expect
      .poll(async () => {
        const box = await over.boundingBox();
        const handleBox = await over.locator(".sheet-handle").boundingBox();
        const titleBox = await title.boundingBox();
        if (!box || !handleBox || !titleBox) return false;
        return (
          Math.abs(handleBox.y - box.y - 8) <= 1 &&
          Math.abs(titleBox.y - box.y - 24) <= 1
        );
      })
      .toBe(true);

    await over.getByRole("button", { name: "Done", exact: true }).click();
    await page
      .locator("mat-bottom-sheet-container")
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
  });

  test("phone: a rename step starts 24 px below the sheet's top, under the handle", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const m = uniqueName("Handle step");
    await createMethodWithBrews(page, m, [
      {
        name: uniqueName("Handle step brew"),
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-11-01",
      },
    ]);
    const { dialog, step } = await openRenameStep(page, m, m + " V2");

    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        const handleBox = await dialog.locator(".sheet-handle").boundingBox();
        const stepBox = await step.boundingBox();
        if (!box || !handleBox || !stepBox) return false;
        return (
          Math.abs(handleBox.y - box.y - 8) <= 1 &&
          Math.abs(stepBox.y - box.y - 24) <= 1
        );
      })
      .toBe(true);
  });

  test("desktop: the methods dialog has no handle and its title 32 px below the top", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const { dialog, title } = await openMethodsDialog(page);

    await expect(dialog.locator(".handle-host")).toBeHidden();
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        const titleBox = await title.boundingBox();
        if (!box || !titleBox) return false;
        return Math.abs(titleBox.y - box.y - 32) <= 1;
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

  test("phone: the methods sheet has 4 px top corners and the body's typography", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const { dialog, host, title } = await openMethodsDialog(page);
    const other = dialog.locator("li.m-row", { hasText: "Other" });

    await expect(dialog).toHaveCSS("border-top-left-radius", "4px");
    await expect(dialog).toHaveCSS("border-top-right-radius", "4px");
    await expect(dialog).toHaveCSS("border-bottom-left-radius", "0px");
    await expect(dialog).toHaveCSS("border-bottom-right-radius", "0px");
    await expect(title).toHaveCSS("letter-spacing", "normal");
    await expect(host.locator(".lede")).toHaveCSS("letter-spacing", "normal");
    await expect(other.locator(".name strong")).toHaveCSS(
      "letter-spacing",
      "normal",
    );
    await expect(other.locator(".name strong")).toHaveCSS("font-size", "15px");
    await expect(other.locator(".name span")).toHaveCSS(
      "letter-spacing",
      "normal",
    );
    await expect(other.locator(".name span")).toHaveCSS("font-size", "13px");
    await expect(other.locator(".name span")).toHaveCSS(
      "line-height",
      "20.8px",
    );
    await expect(host.locator(".hint")).toHaveCSS("letter-spacing", "normal");
    await expect(host.locator(".hint")).toHaveCSS("font-size", "13px");
    await expect(host.locator(".hint")).toHaveCSS("line-height", "20.8px");
  });

  test("phone: the rename step has the body's typography", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const m = uniqueName("Sheet type");
    const { id, brewIds } = await createMethodWithBrews(page, m, [
      {
        name: uniqueName("Sheet type brew"),
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-11-01",
      },
    ]);
    try {
      const { step } = await openRenameStep(page, m, m + " 2");

      await expect(step.locator("h2")).toHaveCSS("letter-spacing", "normal");
      await expect(step.locator("li").first()).toHaveCSS("font-size", "15px");
      await expect(step.locator("li").first()).toHaveCSS(
        "letter-spacing",
        "normal",
      );
    } finally {
      for (const brewId of brewIds) {
        const deleted = await page.request.delete(`/api/brews/${brewId}`);
        expect(deleted.status()).toBe(204);
      }
      const removed = await page.request.post(`/api/methods/${id}/delete`, {
        data: { reassignments: [] },
      });
      expect(removed.status()).toBe(200);
    }
  });

  test("the load error banner has the banner-error look, with 13 px text", async ({
    page,
  }) => {
    await page.route("**/api/methods", (route) => {
      if (route.request().method() !== "GET") return route.continue();
      return route.fulfill({ status: 503, body: "" });
    });
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Manage methods" }).click();

    const banner = methodsContainer(page).locator(".banner-error");
    await expect(banner).toBeVisible();
    await expect(banner).toHaveCSS("font-size", "13px");
    await expect(banner).toHaveCSS("letter-spacing", "normal");
    await expect(banner.locator("strong")).toHaveCSS("font-size", "14px");
    await expect(banner).toHaveCSS("color", "rgb(163, 48, 42)");
    await expect(banner).toHaveCSS("background-color", "rgb(247, 227, 223)");
    await expect(banner).toHaveCSS("border-top-left-radius", "2px");
    await expect(banner).toHaveCSS("border-bottom-right-radius", "2px");
    await expect(banner).toHaveCSS("border-left-width", "2px");
    await expect(banner).toHaveCSS("border-left-color", "rgb(163, 48, 42)");
    await expect(banner).toHaveCSS("border-top-width", "0px");
    await expect(banner.locator("strong")).toHaveCSS(
      "color",
      "rgb(163, 48, 42)",
    );
    const tryAgain = banner.getByRole("button", { name: "Try again" });
    await expect(tryAgain).toHaveCSS("color", "rgb(250, 246, 238)");
    await expect(tryAgain).toHaveCSS("background-color", "rgb(43, 29, 22)");
    // the gap above "Try again" is the banner's 16 px, once the dialog or sheet has finished opening
    const gap = () =>
      tryAgain.evaluate(
        (el) =>
          el.getBoundingClientRect().top -
          el.parentElement!.getBoundingClientRect().top,
      );
    await expect
      .poll(async () => Math.abs((await gap()) - 16))
      .toBeLessThanOrEqual(0.5);
  });

  test("desktop: the methods dialog keeps its four 4 px corners and its typography", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const { dialog, host } = await openMethodsDialog(page);
    const other = dialog.locator("li.m-row", { hasText: "Other" });
    const surface = dialog.locator(".mat-mdc-dialog-surface");

    await expect(surface).toHaveCSS("border-top-left-radius", "4px");
    await expect(surface).toHaveCSS("border-top-right-radius", "4px");
    await expect(surface).toHaveCSS("border-bottom-left-radius", "4px");
    await expect(surface).toHaveCSS("border-bottom-right-radius", "4px");
    await expect(other.locator(".name strong")).toHaveCSS("font-size", "15px");
    await expect(other.locator(".name strong")).toHaveCSS(
      "letter-spacing",
      "normal",
    );
    await expect(host.locator(".hint")).toHaveCSS("line-height", "20.8px");
  });

  test("phone: Done spans the methods sheet and × sits in its corner", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const { dialog, title } = await openMethodsDialog(page);
    const done = dialog.getByRole("button", { name: "Done" });
    const close = dialog.getByRole("button", { name: "Close", exact: true });

    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        const titleBox = await title.boundingBox();
        const closeBox = await close.boundingBox();
        const doneBox = await done.boundingBox();
        if (!box || !titleBox || !closeBox || !doneBox) return null;
        return {
          closeSize: [Math.round(closeBox.width), Math.round(closeBox.height)],
          closeRightGap: Math.round(
            box.x + box.width - (closeBox.x + closeBox.width),
          ),
          closeAboveTitle: Math.round(titleBox.y - closeBox.y),
          doneWidth: Math.round(doneBox.width),
          doneRightGap: Math.round(
            box.x + box.width - (doneBox.x + doneBox.width),
          ),
        };
      })
      .toEqual({
        closeSize: [44, 44],
        closeRightGap: 14,
        closeAboveTitle: 10,
        doneWidth: 342,
        doneRightGap: 24,
      });
  });

  test("phone: Done spans the sheet when the methods fail to load", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await page.route("**/api/methods", (route) => {
      if (route.request().method() !== "GET") return route.continue();
      return route.fulfill({ status: 503, body: "" });
    });
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Manage methods" }).click();
    const dialog = methodsContainer(page);
    await expect(dialog.locator(".banner-error")).toBeVisible();
    await waitForSheetSettled(page);
    const title = dialog.getByRole("heading", { name: "Brew methods" });
    const done = dialog.getByRole("button", { name: "Done" });
    const close = dialog.getByRole("button", { name: "Close", exact: true });

    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        const titleBox = await title.boundingBox();
        const closeBox = await close.boundingBox();
        const doneBox = await done.boundingBox();
        if (!box || !titleBox || !closeBox || !doneBox) return null;
        return {
          closeSize: [Math.round(closeBox.width), Math.round(closeBox.height)],
          closeRightGap: Math.round(
            box.x + box.width - (closeBox.x + closeBox.width),
          ),
          closeAboveTitle: Math.round(titleBox.y - closeBox.y),
          doneWidth: Math.round(doneBox.width),
          doneRightGap: Math.round(
            box.x + box.width - (doneBox.x + doneBox.width),
          ),
        };
      })
      .toEqual({
        closeSize: [44, 44],
        closeRightGap: 14,
        closeAboveTitle: 10,
        doneWidth: 342,
        doneRightGap: 24,
      });
  });

  test("desktop: Done and × keep their place in the methods dialog", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const { dialog, title } = await openMethodsDialog(page);
    const done = dialog.getByRole("button", { name: "Done" });
    const close = dialog.getByRole("button", { name: "Close", exact: true });

    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        const titleBox = await title.boundingBox();
        const closeBox = await close.boundingBox();
        const doneBox = await done.boundingBox();
        if (!box || !titleBox || !closeBox || !doneBox) return null;
        return {
          closeSize: [Math.round(closeBox.width), Math.round(closeBox.height)],
          closeRightGap: Math.round(
            box.x + box.width - (closeBox.x + closeBox.width),
          ),
          closeAboveTitle: Math.round(titleBox.y - closeBox.y),
          doneWidth: Math.round(doneBox.width),
          doneRightGap: Math.round(
            box.x + box.width - (doneBox.x + doneBox.width),
          ),
        };
      })
      .toEqual({
        closeSize: [44, 44],
        closeRightGap: 22,
        closeAboveTitle: 10,
        doneWidth: 84,
        doneRightGap: 32,
      });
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

  test("desktop: the add row's error message spans the add row on one line", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const { dialog } = await openMethodsDialog(page);
    const row = dialog.locator("form.add-row");
    const input = dialog.locator("#new-m");
    const add = dialog.getByRole("button", { name: "Add", exact: true });
    const error = row.locator("mat-error");

    await add.click();
    await expect(error).toHaveText("Enter a method name");
    const oneLine = (await error.boundingBox())!.height;

    const checkRow = async (message: string) => {
      await expect(error).toHaveText(message);
      await expect
        .poll(async () => {
          const rowBox = await row.boundingBox();
          const errorBox = await error.boundingBox();
          const addBox = await add.boundingBox();
          if (!rowBox || !errorBox || !addBox) return false;
          return (
            Math.abs(errorBox.x - rowBox.x) <= 1 &&
            Math.abs(errorBox.width - rowBox.width) <= 1 &&
            Math.abs(errorBox.height - oneLine) <= 1 &&
            errorBox.y >= addBox.y + addBox.height
          );
        })
        .toBe(true);
    };

    await checkRow("Enter a method name");

    await input.fill("a".repeat(51));
    await add.click();
    await checkRow("Method name can be at most 50 characters");

    await input.fill("pour over");
    await add.click();
    await checkRow("“Pour Over” already exists. Method names must be unique.");
  });

  test("desktop: the save error message spans the add row on one line and keeps the input", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.route("**/api/methods", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 500 })
        : route.continue(),
    );
    const { dialog } = await openMethodsDialog(page);
    const row = dialog.locator("form.add-row");
    const input = dialog.locator("#new-m");
    const add = dialog.getByRole("button", { name: "Add", exact: true });
    const error = row.locator("mat-error");

    await add.click();
    await expect(error).toHaveText("Enter a method name");
    const oneLine = (await error.boundingBox())!.height;

    await input.fill("Chemex");
    await add.click();
    await expect(error).toHaveText("Couldn’t save the method. Try again.");
    await expect(input).toHaveValue("Chemex");
    await expect
      .poll(async () => {
        const rowBox = await row.boundingBox();
        const errorBox = await error.boundingBox();
        if (!rowBox || !errorBox) return false;
        return (
          Math.abs(errorBox.x - rowBox.x) <= 1 &&
          Math.abs(errorBox.width - rowBox.width) <= 1 &&
          Math.abs(errorBox.height - oneLine) <= 1
        );
      })
      .toBe(true);
  });

  test("phone: the add row's error message stays inside the add row", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const { dialog } = await openMethodsDialog(page);
    const row = dialog.locator("form.add-row");
    const input = dialog.locator("#new-m");
    const add = dialog.getByRole("button", { name: "Add", exact: true });
    const error = row.locator("mat-error");

    await input.fill("pour over");
    await add.click();
    await expect(error).toHaveText(
      "“Pour Over” already exists. Method names must be unique.",
    );
    await expect
      .poll(async () => {
        const rowBox = await row.boundingBox();
        const errorBox = await error.boundingBox();
        if (!rowBox || !errorBox) return false;
        return (
          Math.abs(errorBox.x - rowBox.x) <= 1 &&
          Math.abs(errorBox.width - rowBox.width) <= 1 &&
          errorBox.x + errorBox.width <= rowBox.x + rowBox.width + 1
        );
      })
      .toBe(true);
  });

  test("the add row's error keeps its field styling and sits above the list", async ({
    page,
  }) => {
    const { dialog } = await openMethodsDialog(page);
    const row = dialog.locator("form.add-row");
    const input = dialog.locator("#new-m");
    const add = dialog.getByRole("button", { name: "Add", exact: true });
    const error = row.locator("mat-error");

    await expect(error).toHaveCount(0);

    await input.fill("pour over");
    await add.click();
    await expect(error).toHaveText(
      "“Pour Over” already exists. Method names must be unique.",
    );

    await expect(input).toHaveAttribute("aria-invalid", "true");
    const errorId = await error.getAttribute("id");
    expect(errorId).not.toBeNull();
    expect(await input.getAttribute("aria-describedby")).toContain(errorId!);
    await expect(
      row.locator(
        '.mat-mdc-form-field-subscript-wrapper[aria-live="polite"] mat-error',
      ),
    ).toHaveCount(1);
    await expect(error).toHaveCSS("color", "rgb(163, 48, 42)");
    await expect(error).toHaveCSS("font-size", "13px");
    await expect(error.locator('mat-icon[svgicon="alert"]')).toHaveCount(1);
    await expect(row.locator(".mat-mdc-text-field-wrapper")).toHaveCSS(
      "background-color",
      "rgb(247, 227, 223)",
    );
    await expect
      .poll(async () => {
        const errorBox = await error.boundingBox();
        const listBox = await dialog.locator("ul.m-list").boundingBox();
        if (!errorBox || !listBox) return false;
        return errorBox.y + errorBox.height <= listBox.y;
      })
      .toBe(true);
  });

  test("opens one dialog for a double Enter on Manage methods", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop",
      "the header's Manage methods is desktop only",
    );
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Manage methods" }).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(page.locator("li.m-row", { hasText: "Other" })).toBeVisible();
    await expect(page.locator("app-methods-dialog")).toHaveCount(1);
    await expect(
      page
        .locator("mat-dialog-container")
        .getByRole("button", { name: "Close", exact: true }),
    ).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.locator("mat-dialog-container")).toHaveCount(0);
  });

  test("desktop: opened by mouse, the dialog's close button is focused with no fill and no ring", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const { dialog } = await openMethodsDialog(page);
    const close = dialog.getByRole("button", { name: "Close" });

    await expect(close).toBeFocused();
    await expect
      .poll(() =>
        close.evaluate(
          (el) =>
            getComputedStyle(
              el.querySelector(".mat-mdc-button-persistent-ripple")!,
              "::before",
            ).opacity,
        ),
      )
      .toBe("0");
    await expect(close).toHaveCSS("outline-style", "none");
    await expect
      .poll(() =>
        close.evaluate(
          (el) =>
            getComputedStyle(
              el.querySelector(".mat-focus-indicator")!,
              "::before",
            ).display,
        ),
      )
      .toBe("none");
  });

  test("desktop: opened by keyboard, the close button shows only the 2 px terracotta ring", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.goto("/journal");
    await expect(
      page.getByRole("heading", { name: "Your brews" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Manage methods" }).focus();
    await page.keyboard.press("Enter");
    const dialog = methodsContainer(page);
    await expect(
      dialog.locator("li.m-row", { hasText: "Other" }),
    ).toBeVisible();
    const close = dialog.getByRole("button", { name: "Close" });

    await expect(close).toBeFocused();
    await expect(close).toHaveCSS("outline-style", "solid");
    await expect(close).toHaveCSS("outline-width", "2px");
    await expect(close).toHaveCSS("outline-color", "rgb(180, 83, 42)");
    await expect(close).toHaveCSS("outline-offset", "2px");
    await expect
      .poll(() =>
        close.evaluate(
          (el) =>
            getComputedStyle(
              el.querySelector(".mat-mdc-button-persistent-ripple")!,
              "::before",
            ).opacity,
        ),
      )
      .toBe("0");
    await expect
      .poll(() =>
        close.evaluate(
          (el) =>
            getComputedStyle(
              el.querySelector(".mat-focus-indicator")!,
              "::before",
            ).display,
        ),
      )
      .toBe("none");
  });

  test("desktop: hovering the focused close button keeps the hover fill only", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const { dialog } = await openMethodsDialog(page);
    const close = dialog.getByRole("button", { name: "Close" });

    await close.hover();
    await expect
      .poll(() =>
        close.evaluate(
          (el) =>
            getComputedStyle(
              el.querySelector(".mat-mdc-button-persistent-ripple")!,
              "::before",
            ).opacity,
        ),
      )
      .toBe("0.08");

    await page.mouse.move(0, 0);
    await expect
      .poll(() =>
        close.evaluate(
          (el) =>
            getComputedStyle(
              el.querySelector(".mat-mdc-button-persistent-ripple")!,
              "::before",
            ).opacity,
        ),
      )
      .toBe("0");
    await expect(close).toBeFocused();
  });

  test("desktop: once focus leaves the close button it shows nothing", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const { dialog } = await openMethodsDialog(page);
    const close = dialog.getByRole("button", { name: "Close" });

    await expect(close).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).not.toBeFocused();
    await expect(close).toHaveCSS("outline-style", "none");
    await expect
      .poll(() =>
        close.evaluate(
          (el) =>
            getComputedStyle(
              el.querySelector(".mat-mdc-button-persistent-ripple")!,
              "::before",
            ).opacity,
        ),
      )
      .toBe("0");
  });

  test("desktop: on a 700 px viewport the dialog is capped at 64 px less and its content scrolls to Done", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const created = await page.request.post("/api/methods", {
      data: { name: uniqueName("Siphon") },
    });
    expect(created.status()).toBe(201);
    const siphonId = ((await created.json()) as { id: number }).id;
    try {
      await page.setViewportSize({ width: 1280, height: 700 });
      const { dialog, scroller } = await openMethodsDialog(page);
      const host = dialog.locator("app-methods-dialog");
      const surface = scroller;
      const done = dialog.getByRole("button", { name: "Done" });

      await expect
        .poll(async () => {
          const box = await dialog.boundingBox();
          if (!box) return false;
          return (
            box.height <= 637 &&
            Math.abs(box.y - 32) <= 1 &&
            Math.abs(box.y - (700 - box.height) / 2) <= 1
          );
        })
        .toBe(true);
      await expect
        .poll(
          async () =>
            Math.abs(((await dialog.boundingBox())?.width ?? 0) - 560) <= 1,
        )
        .toBe(true);
      await expect(host).toHaveCSS("padding-top", "32px");
      await expect(host).toHaveCSS("padding-left", "32px");
      expect(
        await surface.evaluate((el) => el.scrollHeight > el.clientHeight),
      ).toBe(true);
      expect(await surface.evaluate((el) => el.scrollTop)).toBe(0);

      await done.scrollIntoViewIfNeeded();
      expect(await surface.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      await expect(done).toBeInViewport();
      await done.click({ timeout: 5000 });
      await expect(dialog).toHaveCount(0);
    } finally {
      const removed = await page.request.post(
        `/api/methods/${siphonId}/delete`,
        { data: { reassignments: [] } },
      );
      expect(removed.status()).toBe(200);
    }
  });

  test("the inline delete panel is a full-bleed band with Keep and Delete method, each half its width on phone", async ({
    page,
  }, testInfo) => {
    const name = uniqueName("Kalita panel");
    const created = await page.request.post("/api/methods", {
      data: { name },
    });
    expect(created.status()).toBe(201);
    const id = ((await created.json()) as { id: number }).id;
    try {
      const phone = testInfo.project.name === "phone";
      const { dialog, scroller } = await openMethodsDialog(page);
      await dialog
        .getByRole("button", { name: "Delete " + name, exact: true })
        .click();
      const panel = dialog.locator("li.delete-confirm");
      const list = dialog.locator("ul.m-list");
      const keep = panel.getByRole("button", { name: "Keep", exact: true });
      const del = panel.getByRole("button", {
        name: "Delete method",
        exact: true,
      });
      const surface = scroller;
      const near = (a: number, b: number) => Math.abs(a - b) <= 1;

      async function band(): Promise<boolean> {
        const [p, l, k, d] = await Promise.all([
          panel.boundingBox(),
          list.boundingBox(),
          keep.boundingBox(),
          del.boundingBox(),
        ]);
        if (!p || !l || !k || !d) return false;
        const edge = phone ? 24 : 16;
        const sameLine = near(k.y, d.y);
        const gapOk = near(k.x + k.width + 8, d.x);
        const bandOk =
          near(p.x, l.x - edge) &&
          near(p.width, l.width + 2 * edge) &&
          near(d.x + d.width, p.x + p.width - edge) &&
          sameLine &&
          gapOk;
        if (!phone) return bandOk;
        return bandOk && near(k.x, p.x + edge) && near(k.width, d.width);
      }

      await expect.poll(band).toBe(true);
      await expect(panel).toHaveCSS("border-bottom-width", "1px");

      const [k, d] = await Promise.all([keep.boundingBox(), del.boundingBox()]);
      if (!phone) {
        expect(k!.width + 20).toBeLessThan(d!.width);
      }
      expect(
        await surface.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
    } finally {
      const removed = await page.request.post(`/api/methods/${id}/delete`, {
        data: { reassignments: [] },
      });
      expect(removed.status()).toBe(200);
    }
  });

  test("phone: at 320 px the inline delete panel keeps Keep and Delete method side by side, each on one line", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const name = uniqueName("Kalita 320");
    const created = await page.request.post("/api/methods", {
      data: { name },
    });
    expect(created.status()).toBe(201);
    const id = ((await created.json()) as { id: number }).id;
    try {
      await page.setViewportSize({ width: 320, height: 844 });
      const { dialog, scroller } = await openMethodsDialog(page);
      await dialog
        .getByRole("button", { name: "Delete " + name, exact: true })
        .click();
      const panel = dialog.locator("li.delete-confirm");
      const keep = panel.getByRole("button", { name: "Keep", exact: true });
      const del = panel.getByRole("button", {
        name: "Delete method",
        exact: true,
      });
      const near = (a: number, b: number) => Math.abs(a - b) <= 1;

      await expect
        .poll(async () => {
          const [p, k, d] = await Promise.all([
            panel.boundingBox(),
            keep.boundingBox(),
            del.boundingBox(),
          ]);
          if (!p || !k || !d) return false;
          return (
            near(k.y, d.y) &&
            near(k.height, 44) &&
            near(d.height, 44) &&
            near(k.x, p.x + 24) &&
            near(d.x, k.x + k.width + 8) &&
            near(d.x + d.width, p.x + p.width - 24)
          );
        })
        .toBe(true);
      await expectOneLine(keep.locator(".mdc-button__label"));
      await expectOneLine(del.locator(".mdc-button__label"));
      expect(
        await scroller.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBe(0);
    } finally {
      const removed = await page.request.post(`/api/methods/${id}/delete`, {
        data: { reassignments: [] },
      });
      expect(removed.status()).toBe(200);
    }
  });

  test("deleting a method with brews lists them in a step view, then moves them to the chosen methods", async ({
    page,
  }) => {
    const name = uniqueName("Siphon");
    const brewNames = [uniqueName("Siphon first"), uniqueName("Siphon second")];
    await createMethodWithBrews(page, name, [
      {
        name: brewNames[0],
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-10-28",
      },
      {
        name: brewNames[1],
        beanName: "Kochere",
        origin: "Ethiopia",
        brewDate: "2026-11-01",
      },
    ]);

    const { dialog, host } = await openMethodsDialog(page);
    await dialog
      .getByRole("button", { name: `Delete ${name}`, exact: true })
      .click();
    const step = host.locator("app-delete-step");
    await expect(step.locator(".rb-row")).toHaveCount(2);
    await step
      .getByRole("combobox", { name: `Move “${brewNames[1]}” to` })
      .click();
    await page.getByRole("option", { name: "AeroPress", exact: true }).click();
    await step
      .getByRole("button", { name: "Delete method", exact: true })
      .click();

    await expect(
      page.getByText(`“${name}” deleted · 2 brews reassigned`),
    ).toBeVisible();
    await expect(host.locator("li.m-row", { hasText: name })).toHaveCount(0);

    const search = page.getByPlaceholder("Search brew names");
    await search.fill(brewNames[0]);
    await expect(
      page
        .locator("app-brew-card")
        .filter({ hasText: brewNames[0] })
        .filter({ hasText: "Other" }),
    ).toBeVisible();
    await search.fill(brewNames[1]);
    await expect(
      page
        .locator("app-brew-card")
        .filter({ hasText: brewNames[1] })
        .filter({ hasText: "AeroPress" }),
    ).toBeVisible();
  });

  test("after Keep the trash takes focus, after an inline delete the title takes focus without a ring", async ({
    page,
  }) => {
    const name = uniqueName("Kalita focus");
    const created = await page.request.post("/api/methods", {
      data: { name },
    });
    expect(created.status()).toBe(201);
    const id = ((await created.json()) as { id: number }).id;
    try {
      const { dialog } = await openMethodsDialog(page);
      const closeX = dialog.getByRole("button", { name: "Close", exact: true });
      const trashBtn = dialog.getByRole("button", {
        name: "Delete " + name,
        exact: true,
      });
      const title = dialog.locator(".dialog-head h2");
      const panel = dialog.locator("li.delete-confirm");

      await expect(closeX).toBeFocused();

      await trashBtn.focus();
      await page.keyboard.press("Enter");
      await panel.getByRole("button", { name: "Keep", exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(trashBtn).toBeFocused();
      await expect(panel).toHaveCount(0);

      await page.keyboard.press("Enter");
      await panel
        .getByRole("button", { name: "Delete method", exact: true })
        .focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText(`“${name}” deleted`)).toBeVisible();
      await expect(trashBtn).toHaveCount(0);
      await expect(title).toBeFocused();
      expect(await title.evaluate((el) => el.matches(":focus-visible"))).toBe(
        true,
      );
      await expect(title).toHaveCSS("outline-style", "none");
    } finally {
      const listed = await page.request.get("/api/methods");
      const methods = (await listed.json()) as { id: number }[];
      if (methods.some((method) => method.id === id)) {
        const removed = await page.request.post(`/api/methods/${id}/delete`, {
          data: { reassignments: [] },
        });
        expect(removed.status()).toBe(200);
      }
    }
  });

  test("phone: on a 640 px viewport the sheet is capped at 90% and Done stays reachable", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await page.setViewportSize({ width: 390, height: 640 });
    const { dialog } = await openMethodsDialog(page);
    const host = dialog.locator("app-methods-dialog");
    const done = dialog.getByRole("button", { name: "Done" });

    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        if (!box) return false;
        return box.height <= 577 && Math.abs(box.y + box.height - 640) <= 1;
      })
      .toBe(true);
    await expect(host).toHaveCSS("padding-top", "24px");
    await done.scrollIntoViewIfNeeded();
    await done.click({ timeout: 5000 });
    await expect(dialog).toHaveCount(0);
  });

  test("desktop: a dialog that fits the viewport is not capped, scrolled or moved", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    await page.setViewportSize({ width: 1440, height: 1600 });
    // the dialog sees only the 7 seeded methods, whatever earlier runs added
    await page.route("**/api/methods", async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const response = await route.fetch();
      const methods: { predefined: boolean }[] = await response.json();
      await route.fulfill({
        response,
        json: methods.filter((m) => m.predefined),
      });
    });
    const { dialog, scroller } = await openMethodsDialog(page);
    const surface = scroller;

    expect(
      await surface.evaluate((el) => el.scrollHeight > el.clientHeight),
    ).toBe(false);
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        if (!box) return false;
        return (
          box.height < 1536 &&
          Math.abs(box.y - (1600 - box.height) / 2) <= 1 &&
          Math.abs(box.width - 560) <= 1
        );
      })
      .toBe(true);
  });

  test("desktop: the rename row keeps Cancel and Save in place when a name error appears", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const puts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "PUT" && request.url().includes("/api/methods/"))
        puts.push(request.url());
    });
    const { dialog } = await openMethodsDialog(page);
    await dialog.getByRole("button", { name: "Rename Pour Over" }).click();
    const row = dialog.locator("li.m-row.editing");
    const icon = row.locator("app-method-icon");
    const input = row.locator("#rename");
    const box = row.locator(".mat-mdc-text-field-wrapper");
    const field = row.locator("mat-form-field");
    const cancel = row.getByRole("button", { name: "Cancel" });
    const save = row.getByRole("button", { name: "Save" });
    const error = row.locator("mat-error");

    let before: { cancel: number; save: number } | undefined;
    await expect
      .poll(async () => {
        const rowBox = await row.boundingBox();
        const boxBox = await box.boundingBox();
        const cancelBox = await cancel.boundingBox();
        const saveBox = await save.boundingBox();
        const iconBox = await icon.boundingBox();
        if (!rowBox || !boxBox || !cancelBox || !saveBox || !iconBox)
          return false;
        const aligned =
          Math.abs(boxBox.y - cancelBox.y) <= 1 &&
          Math.abs(boxBox.y - saveBox.y) <= 1 &&
          Math.abs(iconBox.y - boxBox.y - 2) <= 1;
        if (aligned)
          before = {
            cancel: cancelBox.y - rowBox.y,
            save: saveBox.y - rowBox.y,
          };
        return aligned;
      })
      .toBe(true);

    for (const [value, message] of [
      ["espresso", "“Espresso” already exists. Method names must be unique."],
      ["", "Enter a method name"],
      ["a".repeat(51), "Method name can be at most 50 characters"],
    ] as const) {
      await input.fill(value);
      await save.click();
      await expect(error).toHaveText(message);
      await expect(field).toHaveClass(/mat-form-field-invalid/);
      await expect
        .poll(async () => {
          const rowBox = await row.boundingBox();
          const boxBox = await box.boundingBox();
          const cancelBox = await cancel.boundingBox();
          const saveBox = await save.boundingBox();
          const iconBox = await icon.boundingBox();
          const errorBox = await error.boundingBox();
          if (
            !rowBox ||
            !boxBox ||
            !cancelBox ||
            !saveBox ||
            !iconBox ||
            !errorBox
          )
            return false;
          return (
            Math.abs(cancelBox.y - rowBox.y - before!.cancel) <= 1 &&
            Math.abs(saveBox.y - rowBox.y - before!.save) <= 1 &&
            Math.abs(boxBox.y - cancelBox.y) <= 1 &&
            Math.abs(boxBox.y - saveBox.y) <= 1 &&
            Math.abs(iconBox.y - boxBox.y - 2) <= 1 &&
            errorBox.y >= boxBox.y + boxBox.height - 1 &&
            errorBox.x >= boxBox.x - 1 &&
            errorBox.x + errorBox.width <= boxBox.x + boxBox.width + 1
          );
        })
        .toBe(true);
    }

    expect(puts).toEqual([]);
  });

  test("phone: the rename row puts the input full width and the buttons below it", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    const puts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "PUT" && request.url().includes("/api/methods/"))
        puts.push(request.url());
    });
    const { dialog } = await openMethodsDialog(page);
    await dialog.getByRole("button", { name: "Rename Pour Over" }).click();
    const row = dialog.locator("li.m-row.editing");
    const icon = row.locator("app-method-icon");
    const input = row.locator("#rename");
    const box = row.locator(".mat-mdc-text-field-wrapper");
    const field = row.locator("mat-form-field");
    const cancel = row.getByRole("button", { name: "Cancel" });
    const save = row.getByRole("button", { name: "Save" });
    const error = row.locator("mat-error");

    await expect(icon).toBeHidden();
    await expect
      .poll(async () => {
        const rowBox = await row.boundingBox();
        const boxBox = await box.boundingBox();
        const cancelBox = await cancel.boundingBox();
        const saveBox = await save.boundingBox();
        if (!rowBox || !boxBox || !cancelBox || !saveBox) return false;
        const content = rowBox.width - 48;
        const half = (content - 16) / 2;
        return (
          Math.abs(boxBox.x - rowBox.x - 24) <= 1 &&
          Math.abs(boxBox.width - content) <= 1 &&
          cancelBox.y >= boxBox.y + boxBox.height - 1 &&
          saveBox.y >= boxBox.y + boxBox.height - 1 &&
          Math.abs(cancelBox.y - saveBox.y) <= 1 &&
          cancelBox.x < saveBox.x &&
          Math.abs(cancelBox.width - half) <= 1 &&
          Math.abs(saveBox.width - half) <= 1 &&
          Math.abs(cancelBox.x - boxBox.x) <= 1 &&
          Math.abs(saveBox.x + saveBox.width - (boxBox.x + boxBox.width)) <= 1
        );
      })
      .toBe(true);

    await input.fill("espresso");
    await save.click();
    await expect(error).toHaveText(
      "“Espresso” already exists. Method names must be unique.",
    );
    await expect(field).toHaveClass(/mat-form-field-invalid/);
    await expect
      .poll(async () => {
        const rowBox = await row.boundingBox();
        const boxBox = await box.boundingBox();
        const cancelBox = await cancel.boundingBox();
        const saveBox = await save.boundingBox();
        const errorBox = await error.boundingBox();
        if (!rowBox || !boxBox || !cancelBox || !saveBox || !errorBox)
          return false;
        const content = rowBox.width - 48;
        const half = (content - 16) / 2;
        return (
          Math.abs(boxBox.width - content) <= 1 &&
          errorBox.y >= boxBox.y + boxBox.height - 1 &&
          cancelBox.y >= errorBox.y + errorBox.height - 1 &&
          saveBox.y >= errorBox.y + errorBox.height - 1 &&
          Math.abs(cancelBox.y - saveBox.y) <= 1 &&
          cancelBox.x < saveBox.x &&
          Math.abs(cancelBox.width - half) <= 1 &&
          Math.abs(saveBox.width - half) <= 1
        );
      })
      .toBe(true);

    await page.setViewportSize({ width: 320, height: 700 });
    await expect
      .poll(async () => {
        const rowBox = await row.boundingBox();
        const boxBox = await box.boundingBox();
        const cancelBox = await cancel.boundingBox();
        const saveBox = await save.boundingBox();
        if (!rowBox || !boxBox || !cancelBox || !saveBox) return false;
        const content = rowBox.width - 48;
        const half = (content - 16) / 2;
        return (
          Math.abs(boxBox.width - content) <= 1 &&
          Math.abs(cancelBox.width - half) <= 1 &&
          Math.abs(saveBox.width - half) <= 1
        );
      })
      .toBe(true);

    expect(puts).toEqual([]);
  });

  test("a long method name is cut with an ellipsis and keeps the row's buttons in place", async ({
    page,
  }) => {
    const longId = await ensureLongNameMethod(page);
    try {
      const { dialog, scroller } = await openMethodsDialog(page);
      const surface = scroller;
      const longRow = dialog.locator("li.m-row", { hasText: LONG_NAME });
      const espressoRow = dialog.locator("li.m-row").filter({
        has: page.getByRole("button", { name: "Rename Espresso", exact: true }),
      });
      const longName = longRow.locator(".name strong");
      const longCount = longRow.locator(".name span");
      const longIcon = longRow.locator("app-method-icon");
      const longPencil = dialog.getByRole("button", {
        name: "Rename " + LONG_NAME,
        exact: true,
      });
      const espressoName = espressoRow.locator(".name strong");
      const espressoIcon = espressoRow.locator("app-method-icon");
      const espressoPencil = dialog.getByRole("button", {
        name: "Rename Espresso",
        exact: true,
      });
      const longTrash = dialog.getByRole("button", {
        name: "Delete " + LONG_NAME,
        exact: true,
      });
      const espressoTrash = dialog.getByRole("button", {
        name: "Delete Espresso",
        exact: true,
      });

      await longRow.scrollIntoViewIfNeeded();
      await expect(longName).toHaveText(LONG_NAME);
      await expect(longName).toHaveAttribute("title", LONG_NAME);
      await expect(longName).toHaveCSS("white-space", "nowrap");
      await expect(longName).toHaveCSS("text-overflow", "ellipsis");
      expect(
        await longName.evaluate((el) => el.scrollWidth > el.clientWidth),
      ).toBe(true);
      await expect(espressoName).toHaveAttribute("title", "Espresso");

      await expect(longCount).toHaveText("0 brews · added by you");
      expect(
        await longCount.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects().length;
        }),
      ).toBe(1);

      await expect
        .poll(async () => {
          const nameBox = await longName.boundingBox();
          const pencilBox = await longPencil.boundingBox();
          const iconBox = await longIcon.boundingBox();
          const espressoIconBox = await espressoIcon.boundingBox();
          const espressoPencilBox = await espressoPencil.boundingBox();
          const trashBox = await longTrash.boundingBox();
          const espressoTrashBox = await espressoTrash.boundingBox();
          if (
            !nameBox ||
            !pencilBox ||
            !iconBox ||
            !espressoIconBox ||
            !espressoPencilBox ||
            !trashBox ||
            !espressoTrashBox
          )
            return false;
          return (
            nameBox.x + nameBox.width <= pencilBox.x &&
            Math.abs(iconBox.x - espressoIconBox.x) <= 1 &&
            Math.abs(pencilBox.x - espressoPencilBox.x) <= 1 &&
            Math.abs(trashBox.x - espressoTrashBox.x) <= 1
          );
        })
        .toBe(true);

      expect(
        await surface.evaluate((el) => el.scrollWidth === el.clientWidth),
      ).toBe(true);
    } finally {
      const removed = await page.request.post(`/api/methods/${longId}/delete`, {
        data: { reassignments: [] },
      });
      expect(removed.status()).toBe(200);
    }
  });

  test("renaming a method with brews lists them in a step view, then renames all of them", async ({
    page,
  }) => {
    const created = await page.request.post("/api/methods", {
      data: { name: uniqueName("Kalita") },
    });
    expect(created.status()).toBe(201);
    const method = (await created.json()) as { id: number; name: string };
    const brews = [
      {
        name: uniqueName("Kalita first"),
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-10-28",
      },
      {
        name: uniqueName("Kalita second"),
        beanName: "Kochere",
        origin: "Ethiopia",
        brewDate: "2026-11-01",
      },
    ];
    const brewNames = brews.map((brew) => brew.name);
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
    }
    const renamed = `${method.name} V2`;

    const { dialog, host } = await openMethodsDialog(page);
    await dialog.getByRole("button", { name: `Rename ${method.name}` }).click();
    await dialog.locator("#rename").fill(renamed);
    await dialog.locator("#rename").press("Enter");

    const step = host.locator("app-rename-step");
    await expect(
      step.getByText("2 brews use this method and will show the new name:"),
    ).toBeVisible();
    await expect(step.locator(".rb-row")).toHaveCount(2);
    await expect(step.locator(".rb-row .rb-info strong")).toHaveText([
      brewNames[1],
      brewNames[0],
    ]);
    await expect(step.locator(".rb-row .rb-info span")).toHaveText([
      "Kochere · Ethiopia · 1 Nov 2026",
      "Santos · Brazil · 28 Oct 2026",
    ]);
    await step.getByRole("button", { name: "Rename for all 2 brews" }).click();
    await expect(page.getByText(`Renamed to “${renamed}”`)).toBeVisible();
    await expect(host.locator("li.m-row", { hasText: renamed })).toBeVisible();

    await dialog.getByRole("button", { name: "Done", exact: true }).click();
    await expect(dialog).toBeHidden();

    const search = page.getByPlaceholder("Search brew names");
    for (const name of brewNames) {
      await search.fill(name);
      await expect(
        page
          .locator("app-brew-card")
          .filter({ hasText: name })
          .filter({ hasText: renamed }),
      ).toBeVisible();
    }
  });

  test("the rename step's actions sit side by side on desktop and stack with the primary on top on phone", async ({
    page,
  }, testInfo) => {
    const m = uniqueName("Chemex step");
    await createMethodWithBrews(page, m, [
      {
        name: uniqueName("Chemex brew"),
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-11-01",
      },
    ]);
    const { step } = await openRenameStep(page, m, `${m} V2`);
    const actions = step.locator(".dialog-actions");
    const cancel = step.getByRole("button", { name: "Cancel", exact: true });
    const primary = step.getByRole("button", { name: "Rename for 1 brew" });

    if (testInfo.project.name === "phone") {
      await expect
        .poll(async () => {
          const a = await actions.boundingBox();
          const c = await cancel.boundingBox();
          const p = await primary.boundingBox();
          if (!a || !c || !p) return false;
          return (
            p.y + p.height <= c.y &&
            Math.abs(p.x - a.x) <= 1 &&
            Math.abs(c.x - a.x) <= 1 &&
            Math.abs(p.width - a.width) <= 1 &&
            Math.abs(c.width - a.width) <= 1
          );
        })
        .toBe(true);
    } else {
      await expect
        .poll(async () => {
          const a = await actions.boundingBox();
          const c = await cancel.boundingBox();
          const p = await primary.boundingBox();
          if (!a || !c || !p) return false;
          return (
            Math.abs(c.y - p.y) <= 1 &&
            c.x + c.width <= p.x &&
            Math.abs(p.x + p.width - (a.x + a.width)) <= 1
          );
        })
        .toBe(true);
    }
  });

  test("the rename step's title takes focus without a focus ring", async ({
    page,
  }) => {
    const m = uniqueName("Chemex title");
    await createMethodWithBrews(page, m, [
      {
        name: uniqueName("Chemex title brew"),
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-11-01",
      },
    ]);
    const { step } = await openRenameStep(page, m, `${m} V2`);
    const title = step.locator("h2");

    await expect(title).toBeFocused();
    expect(await title.evaluate((el) => el.matches(":focus-visible"))).toBe(
      true,
    );
    await expect(title).toHaveCSS("outline-style", "none");
  });

  test("the rename step's error banner has the banner-error look", async ({
    page,
  }) => {
    const m = uniqueName("Origami");
    const { id } = await createMethodWithBrews(page, m, [
      {
        name: uniqueName("Origami brew"),
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-11-01",
      },
    ]);
    await page.route(`**/api/methods/${id}`, async (route) => {
      if (route.request().method() === "PUT") {
        await route.fulfill({ status: 503, body: "" });
      } else {
        await route.continue();
      }
    });
    const { step } = await openRenameStep(page, m, `${m} V2`);
    const banner = step.locator(".banner-error");
    await expect(banner).toHaveCount(0);

    await step.getByRole("button", { name: "Rename for 1 brew" }).click();

    await expect(banner).toBeVisible();
    await expect(banner).toHaveCSS("color", "rgb(163, 48, 42)");
    await expect(banner).toHaveCSS("background-color", "rgb(247, 227, 223)");
    await expect(banner).toHaveCSS("font-size", "13px");
    await expect(banner).toHaveCSS("border-top-left-radius", "2px");
    await expect(banner).toHaveCSS("border-bottom-right-radius", "2px");
    await expect(banner).toHaveCSS("border-left-width", "2px");
    await expect(banner).toHaveCSS("border-left-style", "solid");
    await expect(banner).toHaveCSS("border-left-color", "rgb(163, 48, 42)");
    await expect(banner).toHaveCSS("border-top-width", "0px");
    await expect(banner).toHaveCSS("margin-top", "16px");
    await expect(banner.locator("strong")).toHaveCSS("display", "block");
    await expect(banner.locator("strong")).toHaveText(
      "Couldn’t save the method",
    );
    const icon = await banner.locator("mat-icon").boundingBox();
    expect(icon?.width).toBe(16);
    expect(icon?.height).toBe(16);
  });

  test("Esc after a click on the rename step's text goes back to the rename row and keeps the dialog open", async ({
    page,
  }) => {
    const m = uniqueName("Clever");
    await createMethodWithBrews(page, m, [
      {
        name: uniqueName("Clever brew"),
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-11-01",
      },
    ]);
    const { dialog, host, step } = await openRenameStep(page, m, `${m} V2`);

    await step.locator(".lede").click();
    await expect(dialog).toBeFocused();
    await page.keyboard.press("Escape");

    await expect(step).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(host.locator("#rename")).toBeFocused();
    await expect(host.locator("#rename")).toHaveValue(`${m} V2`);
  });

  test("Esc on the rename step's title goes back to the rename row and keeps the dialog open", async ({
    page,
  }) => {
    const m = uniqueName("Clever");
    await createMethodWithBrews(page, m, [
      {
        name: uniqueName("Clever brew"),
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-11-01",
      },
    ]);
    const { dialog, host, step, scroller } = await openRenameStep(
      page,
      m,
      `${m} V2`,
    );

    await expect(step.locator("h2")).toBeFocused();
    await page.keyboard.press("Escape");

    await expect(step).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(host.locator("#rename")).toBeFocused();
    await expect(host.locator("#rename")).toHaveValue(`${m} V2`);
  });

  test("long names wrap in the method step views", async ({
    page,
  }, testInfo) => {
    const phone = testInfo.project.name === "phone";
    await ensureLongNameMethod(page);
    const run = Date.now().toString(36);
    const oldName = ("LongStep" + run).padEnd(50, "x");
    const newName = ("LongNew" + run).padEnd(50, "x");
    const brewName = ("LongStep" + run).padEnd(100, "x");
    const { id: methodId, brewIds } = await createMethodWithBrews(
      page,
      oldName,
      [
        {
          name: brewName,
          beanName: "Kiambu AA",
          origin: "Kenya",
          brewDate: "2026-11-01",
        },
      ],
    );
    try {
      const { dialog, host, step, scroller } = await openRenameStep(
        page,
        oldName,
        newName,
      );
      const title = step.locator("h2");
      const close = step.getByRole("button", { name: "Close" });
      const row = step.locator(".rb-row").first();
      const name = row.locator(".rb-info strong");
      const line = row.locator(".rb-info span");
      const list = step.locator(".rb-list");
      const surface = scroller;

      await expect(title).toHaveText(`Rename “${oldName}” to “${newName}”?`);
      await expect(name).toHaveText(brewName);
      await expect(line).toHaveText("Kiambu AA · Kenya · 1 Nov 2026");

      await expect
        .poll(async () => {
          const titleBox = await title.boundingBox();
          const closeBox = await close.boundingBox();
          const nameBox = await name.boundingBox();
          if (!titleBox || !closeBox || !nameBox) return false;
          const titleLineHeight = await title.evaluate((el) =>
            parseFloat(getComputedStyle(el).lineHeight),
          );
          const nameLineHeight = await name.evaluate((el) =>
            parseFloat(getComputedStyle(el).lineHeight),
          );
          return (
            titleBox.height >= 2 * titleLineHeight &&
            titleBox.x + titleBox.width <= closeBox.x &&
            nameBox.height >= 2 * nameLineHeight
          );
        })
        .toBe(true);

      for (const locator of [title, name, line]) {
        expect(
          await locator.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
      }
      expect(
        await list.evaluate((el) => el.scrollWidth === el.clientWidth),
      ).toBe(true);
      expect(
        await surface.evaluate((el) => el.scrollWidth === el.clientWidth),
      ).toBe(true);

      await step.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(step).toHaveCount(0);

      // the same method in the delete step (R61): its brew moved to the long method name
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await dialog
        .getByRole("button", { name: `Delete ${oldName}`, exact: true })
        .click();
      const deleteStep = host.locator("app-delete-step");
      await expect(deleteStep).toBeVisible();
      const deleteTitle = deleteStep.locator("h2");
      const deleteClose = deleteStep.getByRole("button", { name: "Close" });
      const deleteRow = deleteStep.locator(".rb-row").first();
      const deleteName = deleteRow.locator(".rb-info strong");
      const deleteLine = deleteRow.locator(".rb-info span");
      const pick = deleteRow.locator(".rb-pick");
      const summary = deleteStep.locator(".summary");
      await deleteStep
        .getByRole("combobox", { name: `Move “${brewName}” to` })
        .click();
      await page.getByRole("option", { name: LONG_NAME, exact: true }).click();

      await expect(deleteTitle).toHaveText(`Delete “${oldName}”?`);
      await expect(deleteName).toHaveText(brewName);
      await expect(deleteLine).toHaveText("Kiambu AA · Kenya · 1 Nov 2026");
      await expect(summary).toHaveText(`1 to ${LONG_NAME}`);

      await expect
        .poll(async () => {
          const titleBox = await deleteTitle.boundingBox();
          const closeBox = await deleteClose.boundingBox();
          const nameBox = await deleteName.boundingBox();
          if (!titleBox || !closeBox || !nameBox) return false;
          const titleLineHeight = await deleteTitle.evaluate((el) =>
            parseFloat(getComputedStyle(el).lineHeight),
          );
          const nameLineHeight = await deleteName.evaluate((el) =>
            parseFloat(getComputedStyle(el).lineHeight),
          );
          return (
            titleBox.height >= 2 * titleLineHeight &&
            titleBox.x + titleBox.width <= closeBox.x &&
            nameBox.height >= 2 * nameLineHeight
          );
        })
        .toBe(true);

      for (const locator of [deleteTitle, deleteName, deleteLine, summary]) {
        expect(
          await locator.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
      }
      if (phone) {
        const infoBox = await deleteRow.locator(".rb-info").boundingBox();
        const pickBox = await pick.boundingBox();
        const rowBox = await deleteRow.boundingBox();
        expect(pickBox!.y).toBeGreaterThanOrEqual(infoBox!.y + infoBox!.height);
        expect(Math.abs(pickBox!.width - rowBox!.width)).toBeLessThanOrEqual(1);
      } else {
        const pickBox = await pick.boundingBox();
        expect(Math.abs(pickBox!.width - 210)).toBeLessThanOrEqual(1);
      }
      expect(
        await deleteStep
          .locator(".rb-list")
          .evaluate((el) => el.scrollWidth === el.clientWidth),
      ).toBe(true);
      expect(
        await surface.evaluate((el) => el.scrollWidth === el.clientWidth),
      ).toBe(true);

      await deleteStep
        .getByRole("button", { name: "Keep method", exact: true })
        .click();
      await expect(deleteStep).toHaveCount(0);
    } finally {
      const deleted = await page.request.delete(`/api/brews/${brewIds[0]}`);
      expect(deleted.status()).toBe(204);
      const removed = await page.request.post(
        `/api/methods/${methodId}/delete`,
        { data: { reassignments: [] } },
      );
      expect(removed.status()).toBe(200);
    }
  });

  test("the delete step's actions stack with Delete method on top on phone, and its title takes focus without a ring", async ({
    page,
  }, testInfo) => {
    const phone = testInfo.project.name === "phone";
    const m = uniqueName("Siphon step");
    const { id, brewIds } = await createMethodWithBrews(page, m, [
      {
        name: uniqueName("Siphon step brew"),
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-11-01",
      },
    ]);
    try {
      const { dialog, host } = await openMethodsDialog(page);
      await expect(
        dialog.getByRole("button", { name: "Close", exact: true }),
      ).toBeFocused();
      await dialog
        .getByRole("button", { name: `Delete ${m}`, exact: true })
        .focus();
      await page.keyboard.press("Enter");
      const step = host.locator("app-delete-step");
      await expect(step).toBeVisible();
      const title = step.locator("h2");
      const keep = step.getByRole("button", {
        name: "Keep method",
        exact: true,
      });
      const remove = step.getByRole("button", {
        name: "Delete method",
        exact: true,
      });

      if (phone) {
        await waitForSheetSettled(page);
        await expect(title).toBeFocused();
        expect(await title.evaluate((el) => el.matches(":focus-visible"))).toBe(
          true,
        );
        await expect(title).toHaveCSS("outline-style", "none");
        const removeBox = await remove.boundingBox();
        const keepBox = await keep.boundingBox();
        const actionsBox = await step.locator(".dialog-actions").boundingBox();
        expect(removeBox!.y + removeBox!.height).toBeLessThanOrEqual(
          keepBox!.y,
        );
        expect(
          Math.abs(removeBox!.width - actionsBox!.width),
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(keepBox!.width - actionsBox!.width),
        ).toBeLessThanOrEqual(1);
      } else {
        const keepBox = await keep.boundingBox();
        const removeBox = await remove.boundingBox();
        expect(Math.abs(keepBox!.y - removeBox!.y)).toBeLessThanOrEqual(1);
        expect(keepBox!.x).toBeLessThan(removeBox!.x);
      }
    } finally {
      for (const brewId of brewIds) {
        const deleted = await page.request.delete(`/api/brews/${brewId}`);
        expect(deleted.status()).toBe(204);
      }
      const removed = await page.request.post(`/api/methods/${id}/delete`, {
        data: { reassignments: [] },
      });
      expect(removed.status()).toBe(200);
    }
  });

  test("the delete step's error banner has the banner-error look", async ({
    page,
  }) => {
    const m = uniqueName("Vacuum step");
    const { id, brewIds } = await createMethodWithBrews(page, m, [
      {
        name: uniqueName("Vacuum step brew"),
        beanName: "Santos",
        origin: "Brazil",
        brewDate: "2026-11-01",
      },
    ]);
    const failDelete = async (route: Route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({ status: 503, body: "" });
      } else {
        await route.continue();
      }
    };
    try {
      await page.route(`**/api/methods/${id}/delete`, failDelete);
      const { dialog, host } = await openMethodsDialog(page);
      await dialog
        .getByRole("button", { name: `Delete ${m}`, exact: true })
        .click();
      const step = host.locator("app-delete-step");
      await expect(step).toBeVisible();
      const banner = step.locator(".banner-error");
      await expect(banner).toHaveCount(0);

      await step
        .getByRole("button", { name: "Delete method", exact: true })
        .click();

      await expect(banner).toBeVisible();
      await expect(banner).toHaveCSS("color", "rgb(163, 48, 42)");
      await expect(banner).toHaveCSS("background-color", "rgb(247, 227, 223)");
      await expect(banner).toHaveCSS("font-size", "13px");
      await expect(banner).toHaveCSS("border-top-left-radius", "2px");
      await expect(banner).toHaveCSS("border-bottom-right-radius", "2px");
      await expect(banner).toHaveCSS("border-left-width", "2px");
      await expect(banner).toHaveCSS("border-left-style", "solid");
      await expect(banner).toHaveCSS("border-left-color", "rgb(163, 48, 42)");
      await expect(banner).toHaveCSS("border-top-width", "0px");
      await expect(banner).toHaveCSS("margin-top", "16px");
      await expect(banner.locator("strong")).toHaveCSS("display", "block");
      await expect(banner.locator("strong")).toHaveText(
        "Couldn’t delete the method",
      );
      const icon = await banner.locator("mat-icon").boundingBox();
      expect(icon?.width).toBe(16);
      expect(icon?.height).toBe(16);

      await page.unroute(`**/api/methods/${id}/delete`, failDelete);
      await step
        .getByRole("button", { name: "Keep method", exact: true })
        .click();
      await expect(step).toHaveCount(0);
    } finally {
      for (const brewId of brewIds) {
        const deleted = await page.request.delete(`/api/brews/${brewId}`);
        expect(deleted.status()).toBe(204);
      }
      const removed = await page.request.post(`/api/methods/${id}/delete`, {
        data: { reassignments: [] },
      });
      expect(removed.status()).toBe(200);
    }
  });

  test("desktop: the methods dialog has the design's backdrop and shadow", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop");
    const { dialog } = await openMethodsDialog(page);

    await expectBackdrop(page);
    await expectFloatShadow(dialog.locator(".mat-mdc-dialog-surface"));
  });

  test("phone: the methods over the form have the design's shadow", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone");
    await page.goto("/journal");
    await page.locator('button.mat-mdc-fab[aria-label="Add brew"]').click();
    await waitForSheetSettled(page);
    await page.getByRole("combobox", { name: "Brew method" }).click();
    await page.getByRole("option", { name: "Manage methods…" }).click();

    const over = page.locator(".brewlog-sheet-dialog mat-dialog-container");
    await expect(
      over.getByRole("heading", { name: "Brew methods" }),
    ).toBeVisible();
    await expectFloatShadow(over.locator(".mat-mdc-dialog-surface"));

    await over.getByRole("button", { name: "Done", exact: true }).click();
    await page
      .locator("mat-bottom-sheet-container")
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
  });
});
