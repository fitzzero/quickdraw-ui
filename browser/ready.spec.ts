// The parts to take, each one alive on its page. (parts.spec.ts is about the parts of a board.)
import { expect, type Page, test } from "playwright/test";
import type { Hatch } from "../demo/garden/hatch";
import { type Moment, type Part, PARTS } from "../demo/parts/parts";
import { gather, LOOKS, QUICK, type Size, SIZES, type Wrong, wrongNow } from "./looks";

test.use(QUICK);

const SERVERS = { slow: "&after=1000000", down: "&no&after=0" } as const;
/** Opens a part, and does what somebody does there until this moment. */
async function openAt(page: Page, { name }: Part, moment: Moment, more = ""): Promise<void> {
  const { presses, types, server } = moment;
  await page.goto(`/parts/index.html?part=${name}${server ? SERVERS[server] : "&after=0"}${more}`);
  await page.waitForFunction(() => "setPlain" in window);
  const app = page.locator("#app");
  for (const says of presses) {
    const by = { name: says, exact: true };
    const all = [
      app.getByRole("button", by),
      app.getByRole("link", by),
      app.getByRole("switch", by),
    ];
    await all.reduce((one, other) => one.or(other)).click();
  }
  if (types !== undefined) {
    await page.keyboard.type(types);
    await page.keyboard.press("Enter");
  }
}
const momentsOf = ({ moments }: Part, on: Size): readonly Moment[] => [
  { presses: [] },
  ...moments.filter((moment) => (moment.on ?? on) === on),
];
const sayOf = ({ presses, types, server }: Moment): string =>
  [
    ...presses,
    ...(types === undefined ? [] : [`“${types}”`]),
    ...(server ? [`a server that is ${server}`] : []),
  ].join(", ") || "at the beginning";

for (const part of PARTS) {
  for (const on of ["desk", "phone"] as const) {
    test(`“${part.title}” can be read, hit and used in every look on a ${on}`, async ({
      page,
      browserName,
    }) => {
      await page.setViewportSize(SIZES[on]);
      const found: Wrong[] = [];
      for (const moment of momentsOf(part, on)) {
        await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
        await openAt(page, part, moment, "&plain");
        await page.addStyleTag({ content: "*,::before,::after{transition:none!important}" });
        await page.mouse.move(1, 1);
        for (const look of LOOKS) {
          const says = `${look}: ${on}, ${sayOf(moment)}`;
          const dress = (larger: number): Promise<void> =>
            page.evaluate(
              async ([file, by]) => {
                await (window as unknown as Hatch).dress(file, by);
                for (let frame = 0; frame < 2; frame++) {
                  await new Promise(requestAnimationFrame);
                }
              },
              [look, larger] as const,
            );
          await dress(2);
          found.push(...(await wrongNow(page, { light: "light", text: 2, where: says })));
          await dress(1);
          if (browserName === "chromium") {
            found.push(...(await wrongNow(page, { light: "light", where: says })));
            if (await page.evaluate(() => (window as unknown as Hatch).hasNight())) {
              await page.emulateMedia({ colorScheme: "dark" });
              found.push(...(await wrongNow(page, { light: "dark", where: says })));
              await page.emulateMedia({ colorScheme: "light" });
            }
          }
        }
      }
      expect(gather(found)).toEqual([]);
    });
  }
}
