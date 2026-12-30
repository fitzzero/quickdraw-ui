// A page with things on it as a build writes it ahead. The browser draws it, and no script runs there yet. All the same, its
// things have a side, and what somebody presses goes in.
import { expect, type Locator, type Page, test } from "playwright/test";
import { button, drawing, fill, link, screen } from "@fitzzero/quickdraw-ui/draw";
import { asLook } from "@fitzzero/quickdraw-ui/flesh";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { dress } from "@fitzzero/quickdraw-ui/solid";
import { write } from "@fitzzero/quickdraw-ui/twin";

const Home = drawing({
  Home: screen({ About: link("About"), Save: button("Save") }),
});
/** Its press takes long enough to be looked at. */
const THING = {
  ...{ fill: 0x336699ff, edge: 0x99ccffff, line: 1, round: 8, high: 40, thick: 6 },
  ...{ hover: { rises: 3, ms: 5000 }, press: { rises: -4, ms: 5000 }, off: { rises: -3 } },
} as const;
const skin = dress(Home, {
  ...{ ...asLook(bones), name: "Written", behind: { fill: 0xffffffff } },
  kinds: { screen: { pad: 40, gap: 40 }, button: THING, link: THING },
});

async function open(page: Page, isOff = false): Promise<void> {
  const { head, body } = write(
    fill(Home, "Home", { About: "#about", Save: isOff ? null : () => undefined }),
    skin,
  );
  await page.setContent(
    `<!doctype html>${head}<div class="qd" style="width:400px;height:300px">${body}</div>`,
  );
  await page.addStyleTag({ content: "body{margin:0}" });
}
interface Step {
  /** Where its face ends below. */
  readonly face: number;
  /** And where its side does. */
  readonly side: number;
}
/** Where it is in five steps on its way. It goes on from its end. */
const stepsOf = (one: Locator): Promise<readonly Step[]> =>
  one.evaluate((element) => {
    const all = element.getAnimations();
    return [0, 0.25, 0.5, 0.75, 1].map((much) => {
      for (const each of all) {
        each.pause();
        each.currentTime = Number(each.effect?.getComputedTiming().duration) * much;
      }
      const { boxShadow } = getComputedStyle(element);
      const hard = [...boxShadow.matchAll(/ 0px ([\d.]+)px 0px 0px/g)].map(([, down]) =>
        Number(down),
      );
      const { bottom } = element.getBoundingClientRect();
      return { face: bottom, side: bottom + Math.max(...hard) };
    });
  });
const middleOf = async (one: Locator): Promise<readonly [x: number, y: number]> => {
  const { x = 0, y = 0, width = 0, height = 0 } = (await one.boundingBox()) ?? {};
  return [x + width / 2, y + height / 2];
};

test("what somebody presses goes in, and its side ends where it did all the way", async ({
  page,
}) => {
  await open(page);
  const save = page.getByRole("button", { name: "Save" });
  const [x, y] = await middleOf(save);
  await page.mouse.move(x, y);
  const [{ face, side } = { face: 0, side: 0 }] = await stepsOf(save);
  expect(side - face).toBe(6);
  await page.mouse.down();
  const down = await stepsOf(save);
  await page.mouse.up();
  const up = await stepsOf(save);
  for (const way of [down, [...up].reverse()]) {
    const faces = way.map((step) => step.face - face);
    expect([faces[0], faces.at(-1)]).toEqual([0, 4]);
    expect(faces[2]).toBeGreaterThan(faces[1] ?? 0);
    for (const step of way) {
      expect(step.side).toBeCloseTo(side, 1);
    }
  }
});

test("whoever wants less motion sees it go in at once, with its side", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const save = page.getByRole("button", { name: "Save" });
  const [there] = await stepsOf(save);
  await page.mouse.move(...(await middleOf(save)));
  await page.mouse.down();
  // Nothing has moved it on to there: only its colors glide.
  const [now] = await stepsOf(save);
  expect((now?.face ?? 0) - (there?.face ?? 0)).toBe(4);
  expect(now?.side).toBeCloseTo(there?.side ?? 0, 1);
});

test("what nobody can use lies lower, comes up as soon as one can, and is flat on paper", async ({
  page,
}) => {
  await open(page);
  const save = page.getByRole("button", { name: "Save" });
  const [{ face, side } = { face: 0, side: 0 }] = await stepsOf(save);
  await open(page, true);
  // So it is from the beginning, and nothing glides there.
  const [low] = await stepsOf(save);
  expect(await save.evaluate((one) => one.getAnimations().length)).toBe(0);
  expect((low?.face ?? 0) - face).toBe(3);
  expect(low?.side).toBeCloseTo(side, 1);
  await page.emulateMedia({ media: "print" });
  const [printed] = await stepsOf(save);
  expect(printed).toEqual({ face, side: face });
  await page.emulateMedia({ media: "screen" });
  await stepsOf(save);
  // Its side ends where it always does, all the way up.
  await save.evaluate((one: HTMLButtonElement) => (one.disabled = false));
  const up = await stepsOf(save);
  const faces = up.map((step) => Math.round((step.face - face) * 100) / 100);
  expect([faces[0], faces.at(-1)]).toEqual([3, 0]);
  expect(faces[2]).toBeLessThan(faces[1] ?? 0);
  for (const step of up) {
    expect(step.side).toBeCloseTo(side, 1);
  }
});

test("on paper, nothing has a side", async ({ page }) => {
  await open(page);
  const save = page.getByRole("button", { name: "Save" });
  const [there] = await stepsOf(save);
  expect((there?.side ?? 0) - (there?.face ?? 0)).toBe(6);
  await page.emulateMedia({ media: "print" });
  const [now] = await stepsOf(save);
  expect((now?.side ?? 0) - (now?.face ?? 0)).toBe(0);
});

test("a press at its upper edge is one as well, though its face goes away below the mouse", async ({
  page,
}) => {
  await open(page);
  const about = page.getByRole("link", { name: "About" });
  const { x = 0, y = 0 } = (await about.boundingBox()) ?? {};
  const press = async (down: number): Promise<string> => {
    await page.evaluate(() => {
      location.hash = "";
    });
    await page.mouse.move(x + 60, y + down);
    await page.mouse.down();
    await stepsOf(about);
    await page.mouse.up();
    await stepsOf(about);
    return page.evaluate(() => location.hash);
  };
  for (const down of [1, 3, 20, 39]) {
    expect(await press(down), `${down} pixels below its edge`).toBe("#about");
  }
  // Only while somebody presses it.
  expect(await press(-2)).toBe("");
});
