// What things that lean cost, in counts, because those are the same on every machine.
import { expect, test } from "playwright/test";
import { costs, countIn, layoutsOf, NOTHING, PICTURE, rests } from "./counts";
import { nothingFor } from "./waits";

test.beforeEach(({ page }) => countIn(page));

test("where things lean toward the mouse, its moves are one picture for each frame, and no layout", async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 760, height: 600 });
  await page.goto("/things/index.html?shipped");
  await expect(page.locator("canvas")).toBeVisible();
  const row = page.locator("[data-press]").first();
  const { x = 0, y = 0 } = (await row.boundingBox()) ?? {};
  // Beside all of them, nothing runs.
  await page.mouse.move(x + 200, y - 30);
  await rests(page);
  await costs(page, () => page.mouse.move(x + 260, y - 40, { steps: 10 }), NOTHING);
  await page.mouse.move(x + 300, y + 40);
  await rests(page);
  // It's up, and the mouse rests on it.
  await expect(row).toHaveAttribute("style", /matrix3d/);
  await costs(page, () => nothingFor(page, 500), NOTHING);
  const layouts = await layoutsOf(page, browserName);
  const before = await layouts();
  await costs(page, () => page.mouse.move(x + 310, y + 42), PICTURE);
  // A fast mouse says it many times between two pictures. Nobody asks where the page is before there is one.
  const asked = await page.evaluate(
    ([left, top]) => {
      const root = document.getElementById("app") as HTMLElement;
      const [ask, target] = [
        root.getBoundingClientRect.bind(root),
        root.querySelector("[data-press]"),
      ];
      const counted = { count: 0 };
      Object.assign(window, { counted });
      root.getBoundingClientRect = () => {
        counted.count++;
        return ask();
      };
      for (let by = 0; by < 100; by++) {
        const at = { clientX: left + 200 + by, clientY: top + 20, pointerType: "mouse" };
        target?.dispatchEvent(new PointerEvent("pointermove", { ...at, bubbles: true }));
      }
      return counted.count;
    },
    [x, y] as const,
  );
  expect(asked).toBe(0);
  await rests(page);
  const counted = (): Promise<number> =>
    page.evaluate(() => (window as unknown as { counted: { count: number } }).counted.count);
  expect(await counted()).toBe(1);
  // An element that leans takes no other room than before.
  expect(await layouts()).toBe(before);
});

test("once a press has gone in or come up, nothing runs", async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 600 });
  await page.goto("/things/index.html?shipped&count=3");
  await expect(page.locator("canvas")).toBeVisible();
  const { x = 0, y = 0 } = (await page.getByRole("button", { name: "New" }).boundingBox()) ?? {};
  await page.mouse.move(x + 20, y + 20);
  await rests(page);
  await page.mouse.down();
  await rests(page);
  await costs(page, () => nothingFor(page, 300), NOTHING);
  // Whoever wants less motion gets both in one picture each.
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.mouse.move(x + 200, y + 200);
  await page.mouse.move(x + 20, y + 20);
  await rests(page);
  const [row] = [page.locator("[data-press]").first()];
  const { x: left = 0, y: top = 0 } = (await row.boundingBox()) ?? {};
  await page.mouse.move(left + 300, top + 30);
  await rests(page);
  await costs(page, () => page.mouse.move(left + 320, top + 33), NOTHING);
});
