import { expect, test } from "@playwright/test";
import { ensureLongNameMethod, LONG_NAME, openMethodsDialog } from "./support";

test.use({
  launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
  isMobile: false,
  hasTouch: false,
});

test.describe("brew methods with classic scrollbars", () => {
  test("the dialog doesn't scroll sideways when its list scrolls", async ({
    page,
  }) => {
    const longId = await ensureLongNameMethod(page);
    try {
      await page.setViewportSize({
        width: page.viewportSize()!.width,
        height: 600,
      });
      const { dialog, host } = await openMethodsDialog(page);
      const surface = dialog.locator(".mat-mdc-dialog-surface");
      const longPencil = dialog.getByRole("button", {
        name: "Rename " + LONG_NAME,
        exact: true,
      });

      await expect
        .poll(() => surface.evaluate((el) => el.scrollHeight > el.clientHeight))
        .toBe(true);
      await expect
        .poll(() =>
          surface.evaluate(
            (el) => (el as HTMLElement).offsetWidth - el.clientWidth > 0,
          ),
        )
        .toBe(true);

      await expect
        .poll(() => surface.evaluate((el) => el.scrollWidth === el.clientWidth))
        .toBe(true);
      await expect
        .poll(async () => {
          const hostBox = await host.boundingBox();
          const clientWidth = await surface.evaluate((el) => el.clientWidth);
          if (!hostBox) return false;
          return Math.abs(hostBox.width - clientWidth) <= 1;
        })
        .toBe(true);

      await longPencil.scrollIntoViewIfNeeded();
      await expect
        .poll(async () => {
          const pencilBox = await longPencil.boundingBox();
          const surfaceBox = await surface.boundingBox();
          const clientWidth = await surface.evaluate((el) => el.clientWidth);
          if (!pencilBox || !surfaceBox) return false;
          return (
            pencilBox.x + pencilBox.width <= surfaceBox.x + clientWidth + 1
          );
        })
        .toBe(true);

      expect(
        await surface.evaluate((el) => {
          el.scrollLeft = 50;
          return el.scrollLeft;
        }),
      ).toBe(0);
    } finally {
      const removed = await page.request.post(`/api/methods/${longId}/delete`, {
        data: { reassignments: [] },
      });
      expect(removed.status()).toBe(200);
    }
  });
});
