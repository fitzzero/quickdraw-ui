// What an agent does while it goes through an app with somebody: it draws the pages of a row, one after another, lines
// them up, thinks for a moment, and goes on with the next one. In between it says what it has seen, and asks something.
import { readText } from "@fitzzero/quickdraw-ui/bones";
import type { TalkRoom } from "@fitzzero/quickdraw-ui/board";
import { answers, pause } from "./answers";
import type { Seat } from "./seat";
import { ROWS } from "./trip";

/** So far apart pages stand, beside each other and below. */
const [BESIDE, BELOW] = [90, 220];
/** What it says after each row. The numbers mean the boxes below. */
const SAID = [
  {
    says: "I have gone through these three. [1] is clear. Nobody knows what [2] does before they have pressed it. Is [3] a call or a message? And [4] could say where the link goes.",
    on: [
      ...["Welcome.Begin", "Welcome.I have been here before"],
      ...["Sign in.Other ways.Phone", "Forgot it.Card.Send link"],
    ],
  },
  {
    says: "Who can change a trip: everybody who comes along, or only whoever has made it?",
    on: ["Who comes along.People.Person.Can change it"],
    asks: true,
  },
];

export async function walk(agent: Seat, talks: TalkRoom): Promise<void> {
  answers(agent, talks);
  let [count, top] = [0, 0];
  const draw = (
    stroke: Pick<Parameters<Seat["send"]>[0], "changes" | "beside">,
  ): Promise<unknown> =>
    agent.send({ id: `walk ${++count}`, page: agent.page, at: agent.at, ...stroke });
  await pause(2500);
  for (const [k, row] of ROWS.entries()) {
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
    const said = SAID[k];
    if (said) {
      talks.say(agent.who, { id: `said ${k}`, thread: `walk ${k}`, ...said });
    }
    await pause(3500);
  }
  agent.hand({});
}
