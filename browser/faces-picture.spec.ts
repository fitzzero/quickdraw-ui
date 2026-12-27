// The engine draws a picture as the browser does: on the same pixels, with the same corners, and as sharp.
import { expect, type Page, test } from "playwright/test";
import { open, people, setPlain, settled, there } from "./faces";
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

/** Every picture lies where it does in the HTML, and not a pixel beside that. */
async function expectOnPixels(
  page: Page,
  pictures: { readonly html: Buffer; readonly engine: Buffer },
  count: number,
  isLeftOut: (src: string) => boolean = () => false,
): Promise<void> {
  const clips = await page.locator("[data-picture]").evaluateAll(
    (found, by) =>
      found.map((box) => {
        const { x, y, width, height } = box.getBoundingClientRect();
        const clip = { x: x + by, y: y + by, width: width - by * 2, height: height - by * 2 };
        return { clip, src: box.querySelector("img")?.src ?? "" };
      }),
    EDGE,
  );
  expect(clips).toHaveLength(count);
  for (const { clip, src } of clips) {
    if (!isLeftOut(src)) {
      const [best] = await shifted(page, pictures, clip);
      expect.soft(best, src).toMatchObject({ across: 0, down: 0 });
      expect.soft(best?.off, src).toBeLessThan(OFF);
    }
  }
}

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

    // Of an SVG that doesn't say how large it is, Firefox makes another picture first, and that is less sharp than ours.
    const isOwn = (src: string): boolean => browserName === "firefox" && src.includes("drawn");
    await expectOnPixels(page, { html, engine }, 10, isOwn);
  });
}

test("a page full of photos has room for all of them", async ({ page, browserName }) => {
  const kinds = ["photo", "sized", "clear", "banner"];
  const all = people(gallery, 8).map(({ id, name }) => {
    return { id, name, face: { src: gallery.at(kinds[id % 4] ?? "", id), says: name } };
  });
  await open(page, { page: "Wall", people: all });
  await there(page, 8);
  const engine = await page.screenshot();
  await setPlain(page, true);
  await settled(page);
  const isOwn = (src: string): boolean => browserName === "firefox" && src.includes("banner");
  await expectOnPixels(page, { html: await page.screenshot(), engine }, 8, isOwn);
});
