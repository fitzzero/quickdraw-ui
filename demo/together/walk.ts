// What an agent does while it goes through an app with somebody: it draws the pages of a row, one after another, lines
// them up, thinks for a moment, and goes on with the next one.
import { readText } from "@fitzzero/quickdraw-ui/bones";
import type { Seat } from "./seat";
import { ROWS } from "./trip";

/** So far apart pages stand, beside each other and below. */
const [BESIDE, BELOW] = [90, 220];
const pause = (milliseconds: number): Promise<void> =>
  new Promise((then) => {
    setTimeout(then, milliseconds);
  });

export async function walk(agent: Seat): Promise<void> {
  let [count, top] = [0, 0];
  const draw = (
    stroke: Pick<Parameters<Seat["send"]>[0], "changes" | "beside">,
  ): Promise<unknown> =>
    agent.send({ id: `walk ${++count}`, page: agent.page, at: agent.at, ...stroke });
  await pause(2500);
  for (const row of ROWS) {
    const pages = row.flatMap((text) => readText(text).tree.boxes);
    agent.hand({ does: "thinks" });
    for (const box of pages) {
      await draw({ changes: [{ do: "add", box }] });
      await pause(3600);
    }
    let left = 0;
    const places: Record<string, readonly [number, number]> = {};
    for (const { name, wide = 0 } of pages) {
      places[name] = [left, top];
      left += wide + BESIDE;
    }
    await draw({ changes: [], beside: { places } });
    top += Math.max(...pages.map(({ high = 0 }) => high)) + BELOW;
    await pause(3500);
  }
  agent.hand({});
}
