// The parts to take, in all looks that their page has, by day and by night: one can read them, hit them and use them, whatever
// somebody has done there. And whoever can't see them finds nothing in the way.
import { expect, type Page, test } from "playwright/test";
import type { Hatch } from "../demo/garden/hatch";
import { LOOKS, type Moment, type Part, PARTS } from "../demo/parts/parts";
import { bringAxe, wrongOn } from "./axe";
import { gather, QUICK, type Size, SIZES, type Wrong, wrongNow } from "./looks";
import { expectNothingWrong } from "./ready";
import { stretch } from "./waits";

test.use(QUICK);

const SERVERS = { slow: "&after=1000000", down: "&after=0&no" } as const;
/** Opens a part as the browser draws it, and does what somebody does there until this moment. */
async function openAt(page: Page, { name }: Part, moment: Moment): Promise<void> {
  const { sees, presses = [], types, server } = moment;
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto(`/parts/index.html?part=${name}${server ? SERVERS[server] : "&after=0"}&plain`);
  await page.waitForFunction(() => "setPlain" in window);
  await page.addStyleTag({ content: "*,::before,::after{transition:none!important}" });
  const app = page.locator("#app");
  for (const says of presses) {
    const by = { name: says, exact: true };
    const [button, link] = [app.getByRole("button", by), app.getByRole("link", by)];
    await button.or(link).or(app.getByRole("switch", by)).or(app.getByRole("tab", by)).click();
  }
  if (types !== undefined) {
    await page.keyboard.type(types);
    await page.keyboard.press("Enter");
  }
  const [words, sign] = [
    app.getByText(sees, { exact: true }),
    app.getByLabel(sees, { exact: true }),
  ];
  await expect(words.or(sign).filter({ visible: true }).first()).toBeVisible();
  // Nothing is below the mouse there.
  await page.mouse.move(1, 1);
}
const momentsOn = ({ moments }: Part, size: Size): readonly Moment[] =>
  moments.filter(({ on = size }) => on === size);
const both = PARTS.flatMap((part) => (["desk", "phone"] as const).map((on) => ({ part, on })));

/** Puts on a look, with words that are so much larger. */
const dress = (page: Page, look: string, larger: number): Promise<void> =>
  page.evaluate(
    async ([file, by]) => {
      await (window as unknown as Hatch).dress(file, by);
      for (let frame = 0; frame < 2; frame++) {
        await new Promise(requestAnimationFrame);
      }
    },
    [look, larger] as const,
  );
/** Everything that is wrong with a look right now. */
async function wrongIn(
  page: Page,
  look: string,
  where: string,
  hasColors: boolean,
): Promise<readonly Wrong[]> {
  await dress(page, look, 2);
  const large = await wrongNow(page, { light: "light", text: 2, where });
  await dress(page, look, 1);
  const day = await wrongNow(page, { light: "light", where, hasColors });
  const hasNight =
    hasColors && (await page.evaluate(() => (window as unknown as Hatch).hasNight()));
  if (!hasNight) {
    return [...large, ...day];
  }
  await page.emulateMedia({ colorScheme: "dark" });
  const night = await wrongNow(page, { light: "dark", where });
  await page.emulateMedia({ colorScheme: "light" });
  return [...large, ...day, ...night];
}
for (const { part, on } of both) {
  test(`“${part.title}” can be read, hit and used in every look on a ${on}`, async ({
    page,
    browserName,
  }) => {
    expectNothingWrong(page);
    if (browserName === "chromium") {
      await page.context().grantPermissions(["clipboard-write"]);
    }
    await stretch(page, 3000, 30_000);
    await page.setViewportSize(SIZES[on]);
    const found: Wrong[] = [];
    for (const moment of momentsOn(part, on)) {
      await openAt(page, part, moment);
      for (const look of LOOKS) {
        const where = `${look}: ${on}, “${moment.sees}”`;
        found.push(...(await wrongIn(page, look, where, browserName === "chromium")));
      }
    }
    expect(gather(found)).toEqual([]);
  });
}

/** What stands beside the part is no second main part of the page, and no element can change its tag. The lab does the same. */
const BESIDE = 'aria-allowed-role: <main class="b0" role="group">';
/** When two lines stand below each other, axe takes them for one long word. So `unsaid` looks for that itself. */
const GLUED = /^label-content-name-mismatch: .+<\/span><span/;
/** What one sees in something that has another name, and that isn't in that name. Nobody could press it by voice. */
const unsaid = (page: Page): Promise<readonly string[]> =>
  page.locator("#app :is(a,button)[aria-label]").evaluateAll((all) =>
    all.flatMap((one) => {
      const name = one.ariaLabel ?? "";
      const words = [one, ...one.querySelectorAll("*")]
        .filter((box) => box.childElementCount === 0 && box.checkVisibility())
        .map((box) => box.textContent.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
        .filter((says) => /[\p{L}\p{N}]/u.test(says));
      return words.filter((says) => !name.includes(says)).map((says) => `${name}: ${says}`);
    }),
  );
test.describe("in the bones", () => {
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== "chromium", "The HTML is the same everywhere");
  });
  for (const { part, on } of both) {
    test(`“${part.title}” is in nobody's way on a ${on}`, async ({ page, browserName }) => {
      if (browserName === "chromium") {
        await page.context().grantPermissions(["clipboard-write"]);
      }
      await stretch(page, 3000, 30_000);
      await page.setViewportSize(SIZES[on]);
      for (const moment of momentsOn(part, on)) {
        await openAt(page, part, moment);
        await bringAxe(page);
        const wrong = (await wrongOn(page)).filter((one) => one !== BESIDE && !GLUED.test(one));
        expect([...wrong, ...(await unsaid(page))], moment.sees).toEqual([]);
      }
    });
  }
});
