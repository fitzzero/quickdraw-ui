// What an agent does in the threads of a board: when somebody says something in one of its own, it thinks for a moment,
// looks at what they point at, and answers.
import type { TalkRoom, Thread } from "@fitzzero/quickdraw-ui/board";
import type { Seat } from "./seat";

export const pause = (milliseconds: number): Promise<void> =>
  new Promise((then) => {
    setTimeout(then, milliseconds);
  });

export function answers(agent: Seat, talks: TalkRoom): void {
  const heard = new Set<string>();
  agent.talk.threads((threads) => {
    for (const thread of threads) {
      const { last, with: its } = thread;
      const isMine = its?.id === agent.who.id && last?.by.isAgent !== true;
      if (last && isMine && !heard.has(last.id)) {
        heard.add(last.id);
        void answer(agent, talks, thread, last.pins);
      }
    }
  });
}
async function answer(
  agent: Seat,
  talks: TalkRoom,
  { id: thread, pins, count }: Thread,
  pointed: readonly number[],
): Promise<void> {
  agent.hand({ does: "thinks" });
  await pause(2200);
  const box = pins.find(({ n }) => n === pointed[0])?.on;
  if (box !== undefined) {
    agent.hand({ does: "looks", box });
    await pause(1500);
  }
  const named = pointed.map((n) => `[${n}]`).join(" and ");
  const says = named === "" ? "Good, I go on with that." : `I see what you mean at ${named}.`;
  talks.say(agent.who, { id: `answer ${thread} ${count}`, thread, says });
  agent.hand({ does: "waits" });
}
