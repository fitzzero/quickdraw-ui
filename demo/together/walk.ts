// What an agent does while it goes through an app with somebody: it adds the pages of a row, lines them up, thinks
// for a moment, and goes on with the next one.
import type { Seat } from "./seat";

const ROWS = [
  ["Welcome", "Sign in", "Forgot it", "New here"],
  ["Trips", "One trip", "Who comes along"],
  ["Pack", "Weather", "Shop", "Done"],
];
const [WIDE, HIGH, BESIDE, BELOW] = [390, 844, 90, 220];
const pause = (milliseconds: number): Promise<void> =>
  new Promise((then) => {
    setTimeout(then, milliseconds);
  });

export async function walk(agent: Seat): Promise<void> {
  let count = 0;
  const draw = (
    stroke: Pick<Parameters<Seat["send"]>[0], "changes" | "beside">,
  ): Promise<unknown> =>
    agent.send({ id: `walk ${++count}`, page: agent.page, at: agent.at, ...stroke });
  await pause(2500);
  for (const [k, row] of ROWS.entries()) {
    agent.hand({ does: "thinks" });
    for (const name of row) {
      const inside = [
        { name: "Head", high: 56 },
        { name: "Main", rest: true },
      ] as const;
      const box = { name, kind: "screen", wide: WIDE, high: HIGH, inside } as const;
      await draw({ changes: [{ do: "add", box }] });
      await pause(900);
    }
    const places = row.map(
      (name, at) => [name, [at * (WIDE + BESIDE), k * (HIGH + BELOW)]] as const,
    );
    await draw({ changes: [], beside: { places: Object.fromEntries(places) } });
    await pause(3500);
  }
  agent.hand({});
}
