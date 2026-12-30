// Random changes to what code gives to a page with a table, while that is open: rows come, go and change places, words get longer, and
// a list in a row gets other columns. After each of them the page has to be what a new one would be, our own layout has to put
// everything where the browser does, and whoever reads a row still sees it at its place.
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { Dice } from "#board/robot";
import { begin } from "#web/begin";
import { Player } from "#web/play";
import { randomTable } from "../same/random";
import { crookedIn, wrongIn } from "./crooked";
import { lookInto, pushed } from "./reader";
import { Room } from "./room";
import { Given } from "./values";

const WINDOWS = [
  [390, 844],
  [900, 600],
  [320, 500],
  [1500, 700],
] as const;
const NUMBER = /\d+(?:\.\d+)?/g;
/** Two lines of HTML say the same. A browser counts in 64ths of a pixel, and nobody sees one of those. */
function isAlike(one: string, other = ""): boolean {
  const [first, second] = [one, other].map((line) => (line.match(NUMBER) ?? []).map(Number));
  return (
    one === other ||
    (one.replaceAll(NUMBER, "") === other.replaceAll(NUMBER, "") &&
      (first ?? []).every((size, k) => Math.abs(size - (second?.[k] ?? 0)) < 0.1))
  );
}

export interface Refilled {
  readonly wrong: readonly string[];
  readonly steps: number;
  /** So many times somebody has read something while the page changed. */
  readonly read: number;
}
/** The browser has shown the page once, and has said how large it is. */
const picture = (): Promise<void> =>
  new Promise((then) => {
    requestAnimationFrame(() => requestAnimationFrame(() => then()));
  });
export async function refill(seed: number, steps: number): Promise<Refilled> {
  const size = WINDOWS[seed % WINDOWS.length] ?? WINDOWS[0];
  const [dice, open, fresh] = [new Dice(seed), new Room(...size), new Room(...size)];
  const given = new Given(randomTable(seed), dice, seed % 3 === 0);
  const options = { skin: bones, isPlain: true };
  const player = new Player(open.page, begin(given.filled()), options);
  const wrong: string[] = [];
  let read = 0;
  await picture();
  for (let k = 0; k < steps && wrong.length === 0; k++) {
    // Now and then, all rows are still the same ones, and somebody reads them.
    const isReading = dice.next() < 0.6;
    const now = isReading ? lookInto(open.page, dice) : undefined;
    given.change(isReading ? (now?.isAcross ? "columns" : "rows") : undefined);
    const filled = given.filled();
    player.show(begin(filled), {}, false);
    const { twin } = player;
    if (twin.isLong) {
      // Which of its rows somebody sees now for the first time, a page finds out before its next picture.
      await picture();
    }
    const found = now && pushed(now);
    read += now ? 1 : 0;
    wrong.push(...(found ? [found] : []), ...wrongIn(twin, size), ...crookedIn(twin));
    if (!twin.isLong) {
      const other = play(fresh.page, filled, options);
      // The style sheets for words that stand out come with the first of those, and then they stay.
      const [is, should] = [open.html, fresh.html];
      other.close();
      fresh.empty();
      const at = should.findIndex((line, number) => !isAlike(line, is[number]));
      if (at !== -1 || is.length !== should.length) {
        wrong.push(`${is[at]} instead of ${should[at]}`);
      }
    }
    wrong.splice(
      0,
      wrong.length,
      ...wrong.slice(0, 3).map((one) => `seed ${seed}, step ${k}: ${one}`),
    );
  }
  player.close();
  open.leave();
  fresh.leave();
  return { wrong, steps, read };
}
