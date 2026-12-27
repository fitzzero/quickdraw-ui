// Shapes of one's own on a canvas, without a drawing, and a running page whose words come later.
import { build } from "esbuild";
import { expect, test } from "playwright/test";
import { colorsAt } from "./pictures";

test("draws a box with round corners, and the page shines through around it", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 300 });
  await page.goto("/box/index.html");
  const picture = await page.screenshot();
  // In its middle, in its corner, which is too round to reach that far, and beside it.
  const [middle, corner, beside] = await colorsAt(page, picture, [
    [200, 150],
    [41, 51],
    [10, 10],
  ]);
  expect(middle).toBe("#9775fa");
  expect(beside).not.toBe(middle);
  expect(corner).toBe(beside);
});

test("a screen reader hears the new words when a nameless control gets some, and its name again without them", async ({
  page,
}) => {
  const { outputFiles } = await build({
    bundle: true,
    format: "iife",
    target: "es2022",
    write: false,
    stdin: {
      resolveDir: process.cwd(),
      loader: "ts",
      contents: `
        import { button, drawing, field, fill, link, screen, toggle } from "@fitzzero/quickdraw-ui/draw";
        import { bones } from "@fitzzero/quickdraw-ui/skin";
        import { play } from "@fitzzero/quickdraw-ui/web";

        const Controls = drawing({
          Controls: screen({ Copy: button, Path: link, Mute: toggle, Draft: field }),
        });
        const nothing = (): void => undefined;
        play(
          document.getElementById("app") as HTMLElement,
          {
            start: () => ({ isNamed: false }),
            show: ({ isNamed }, set) =>
              fill(Controls, "Controls", {
                Copy: {
                  onPress: () => set((now) => ({ isNamed: !now.isNamed })),
                  says: isNamed ? "Copied" : "",
                },
                Path: { to: "#here", says: isNamed ? "Home" : "" },
                Mute: { on: true, onToggle: nothing, says: isNamed ? "Muted" : "" },
                Draft: { value: "", onType: nothing, says: isNamed ? "Write here" : "" },
              }),
          },
          { skin: bones },
        );
      `,
    },
  });
  await page.goto("/tried/index.html?empty");
  await page.setContent('<div id="app" style="width:390px;height:400px"></div>');
  await page.addScriptTag({ content: outputFiles[0]?.text ?? "" });
  const root = page.locator("#app");
  const bare = `
    - main:
      - button "Copy"
      - link "Path"
      - switch "Mute" [checked]
      - textbox "Draft"
  `;
  await expect(root).toMatchAriaSnapshot(bare);
  await page.getByRole("button", { name: "Copy" }).click();
  await expect(root).toMatchAriaSnapshot(`
    - main:
      - button "Copied"
      - link "Home"
      - switch "Muted" [checked]
      - textbox "Write here"
  `);
  for (const locator of [
    page.getByRole("button", { name: "Copied" }),
    page.getByRole("link", { name: "Home" }),
    page.getByRole("switch", { name: "Muted" }),
  ]) {
    await expect(locator).not.toHaveAttribute("aria-label");
  }
  await expect(page.getByRole("textbox", { name: "Write here" })).toHaveAttribute(
    "aria-label",
    "Write here",
  );
  await page.getByRole("button", { name: "Copied" }).click();
  await expect(root).toMatchAriaSnapshot(bare);
});

test("play tries again on a fresh canvas when the browser refuses WebGL2 at first", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    const refused = new WeakSet<HTMLCanvasElement>();
    let first = true;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...how: unknown[]
    ) {
      if (type === "webgl2" && (first || refused.has(this))) {
        first = false;
        refused.add(this);
        return null;
      }
      return Reflect.apply(getContext, this, [type, ...how]);
    } as typeof getContext;
  });
  await page.goto("/team/index.html");
  await expect(page.getByText("Cleo", { exact: true })).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
});
