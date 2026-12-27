// The engine draws a picture as the browser does: on the same pixels, with the same corners, and as sharp.
import { expect, test } from "playwright/test";
import { open, setPlain, there } from "./faces";
import { Gallery } from "./gallery";
import { expectSame, shifted } from "./pictures";

const gallery = new Gallery();
test.beforeAll(() => gallery.open());
test.afterAll(() => gallery.close());
test.use({ viewport: { width: 390, height: 700 } });

/** How far a color may be off on average, because each of them makes a picture smaller in its own way. */
const OFF = 2.5;
/** The edge lies over the picture, and Firefox rounds that one in its own way. */
const EDGE = 3;

for (const look of ["round", "lines"] as const) {
  test(`a picture lies on the pixels where the browser has it: ${look}`, async ({
    page,
    browserName,
  }, info) => {
    const says = "Ada";
    const pictures = {
      Logo: { src: gallery.at("sized"), says },
      Me: { src: gallery.at("photo"), says },
      Wide: { src: gallery.at("photo"), says },
      Tall: { src: gallery.at("banner"), says },
      Whole: { src: gallery.at("clear"), says, fit: "whole" as const },
    };
    const kinds = ["photo", "photo", "sized", "clear", "drawn"];
    const faces = kinds.map((kind, id) => ({
      id,
      name: kind,
      face: { src: gallery.at(kind), says },
    }));
    // The last one has none, so it shows its letter.
    const alone = { id: 5, name: "Gia", face: { src: null, says: "Gia" } };
    await open(page, { pictures, people: [...faces, alone] }, { look });
    await there(page, 10);
    const engine = await page.screenshot();
    await setPlain(page, true);
    await expect(page.locator("canvas")).toBeHidden();
    const html = await page.screenshot();
    await expectSame(page, info, { html, engine });

    const clips = await page.locator("[data-picture]").evaluateAll(
      (found, by) =>
        found.map((box) => {
          const { x, y, width, height } = box.getBoundingClientRect();
          const clip = { x: x + by, y: y + by, width: width - by * 2, height: height - by * 2 };
          return { clip, src: box.querySelector("img")?.src ?? "" };
        }),
      EDGE,
    );
    expect(clips).toHaveLength(10);
    for (const { clip, src } of clips) {
      // Of an SVG that doesn't say how large it is, Firefox makes another picture first, and that is less sharp than ours.
      if (!(browserName === "firefox" && src.includes("drawn"))) {
        const [best] = await shifted(page, { html, engine }, clip);
        expect.soft(best, src).toMatchObject({ across: 0, down: 0 });
        expect.soft(best?.off, src).toBeLessThan(OFF);
      }
    }
  });
}
