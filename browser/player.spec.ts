// Shapes of one's own on a canvas, without a drawing, and a running page whose words come later.
import { build } from "esbuild";
import { expect, type Page, test } from "playwright/test";
import type { Harness } from "../demo/letters/main";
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
        import { button, drawing, each, field, fill, link, screen, text, toggle } from "@fitzzero/quickdraw-ui/draw";
        import { bones } from "@fitzzero/quickdraw-ui/skin";
        import { play } from "@fitzzero/quickdraw-ui/web";

        const Controls = drawing({
          Controls: screen({ Copy: button, Path: link, Mute: toggle, Draft: field, Dish: text.many }),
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
                Dish: { ...each(["Soup"], (name) => name), says: isNamed ? "What to eat" : undefined },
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
      - list "Dish":
        - listitem: Soup
  `;
  await expect(root).toMatchAriaSnapshot(bare);
  await page.getByRole("button", { name: "Copy" }).click();
  await expect(root).toMatchAriaSnapshot(`
    - main:
      - button "Copied"
      - link "Home"
      - switch "Muted" [checked]
      - textbox "Write here"
      - list "What to eat":
        - listitem: Soup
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

/** As Firefox does now and then on a busy machine: the first canvas that asks for WebGL2 never gets it. */
const refuseFirst = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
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

test("play tries again on a fresh canvas when the browser refuses WebGL2 at first", async ({
  page,
}) => {
  await refuseFirst(page);
  await page.goto("/team/index.html");
  await expect(page.getByText("Cleo", { exact: true })).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
});

test("and so does the page whose letters other tests compare", async ({ page }) => {
  await refuseFirst(page);
  for (const how of ["", "&pictures"]) {
    await page.goto(`/letters/index.html?quiet&page=latin&z=1${how}`);
    await page.waitForFunction(() => {
      const { __letters: letters } = window as unknown as { readonly __letters?: Harness };
      return (letters?.state.readyAt ?? 0) > 0;
    });
  }
});

test("a page that the browser takes over before the engine is ready keeps its colors", async ({
  page,
}) => {
  // As on a phone that takes its time for the first program. Not every browser here can say so.
  await page.addInitScript(() => {
    const { prototype } = WebGL2RenderingContext;
    const { getExtension, getProgramParameter } = prototype;
    prototype.getExtension = function extension(this: unknown, name: string): unknown {
      const isAsked = name === "KHR_parallel_shader_compile";
      return isAsked ? {} : Reflect.apply(getExtension, this, [name]);
    } as typeof getExtension;
    prototype.getProgramParameter = function parameter(program, name): unknown {
      const isReady = document.documentElement.hasAttribute("data-ready");
      return name === 0x91b1 ? isReady : Reflect.apply(getProgramParameter, this, [program, name]);
    };
  });
  await page.goto("/team/index.html");
  const words = page.getByText("Cleo", { exact: true });
  const canvas = page.locator("canvas");
  await expect(words).toBeVisible();
  await expect(canvas).toHaveCount(1);
  const setPlain = (isPlain: boolean): Promise<void> =>
    page.evaluate(async (to) => {
      const { playing } = window as unknown as {
        readonly playing: { readonly setPlain: (isPlain: boolean) => void };
      };
      playing.setPlain(to);
      for (let k = 0; k < 3; k++) {
        await new Promise<number>((next) => {
          requestAnimationFrame(next);
        });
      }
    }, isPlain);
  await setPlain(true);
  await page.evaluate(() => document.documentElement.setAttribute("data-ready", ""));
  await setPlain(true);
  await expect(canvas).toBeHidden();
  await expect(words).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  // It was ready by then, or this would say nothing.
  await setPlain(false);
  await expect(canvas).toBeVisible();
  await expect(words).toHaveCSS("color", "rgba(0, 0, 0, 0)");
});
