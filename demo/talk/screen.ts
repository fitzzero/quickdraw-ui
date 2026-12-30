// What the page of a chat does: one writes, others write, and older messages come in above. Nothing in here says where
// the list is scrolled to, or how a message gets from one list to the other.
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { marked } from "@fitzzero/quickdraw-ui/marks";
import Drawing from "./drawing";

export interface Message {
  readonly id: number;
  /** Who has written it. One's own has nobody. */
  readonly who?: string;
  /** As somebody has typed it, such as "**Low tide** is at 13:20". */
  readonly says: string;
}
export interface State {
  /** The newest one comes last. */
  readonly messages: readonly Message[];
  /** What one has sent, as long as the server doesn't have it. */
  readonly coming: readonly Message[];
  /** So many older ones can still come. */
  readonly older: number;
  readonly draft: string;
  /** The server looks for older ones right now. */
  readonly isAsking?: boolean;
}

const PEOPLE = "Ada Ben Cleo Dan Ella".split(" ");
const SAYS = [
  "Who brings the lemonade?",
  "I do.",
  "**Low tide is at 13:20,** so the little ones can look for crabs right after lunch. That's from [the tide table](https://en.wikipedia.org/wiki/Tide_table).",
  "Good idea!",
  "Somebody left a perfectly fine umbrella in the reading room again. It's green, and it has a wooden duck for a handle. If it's yours, it hangs beside the door now.",
  "Mine is blue.",
  "雨がやんだら、屋根の上の「猫」が戻る。",
  "صباح الخير، سأحضر القهوة",
  "Two of us come by boat, and the others take the path along the wall. The gate opens with `2468`.",
];
/** The message with this number. It can be below zero, because there is always an older one. */
export function messageOf(id: number): Message {
  const at = Math.abs(id * 7 + (id % 5));
  const says = SAYS[at % SAYS.length] ?? "";
  // Every fourth one is one's own.
  return id % 4 === 0 ? { id, says } : { id, who: PEOPLE[at % PEOPLE.length] ?? "", says };
}
const messagesOf = (from: number, count: number): readonly Message[] =>
  Array.from({ length: count }, (_, at) => messageOf(from + at));

/** So many older ones come at once. */
const MANY = 50;
export const withOlder = ({ messages, older }: State): Partial<State> => {
  const count = Math.min(MANY, older);
  const first = messages[0]?.id ?? 0;
  return { messages: [...messagesOf(first - count, count), ...messages], older: older - count };
};
/** The id of the next one, whoever writes it. */
const nextId = ({ messages, coming }: State): number =>
  Math.max(0, ...[...messages, ...coming].map(({ id }) => id)) + 1;
/** The server has this one, and all that one has sent before. Each keeps its id, so it's still the same row on the page. */
export const withAnswer = ({ messages, coming }: State, upTo: number): Partial<State> => ({
  messages: [...messages, ...coming.filter(({ id }) => id <= upTo)],
  coming: coming.filter(({ id }) => id > upTo),
});

type Follow = NonNullable<Screen<State>["follow"]>;
/** Every so many milliseconds, somebody writes something. In an app, that comes from a server. */
export const othersWrite =
  (every: number): Follow =>
  (set) => {
    const timer = setInterval(() => {
      set((now) => {
        const next = messageOf(nextId(now));
        return { messages: [...now.messages, { ...next, who: next.who ?? "Ben" }] };
      });
    }, every);
    return () => clearInterval(timer);
  };

const MessageRow = ({ who, says }: Message): Fill<typeof Drawing, "Message"> => ({
  is: who === undefined ? "mine" : "theirs",
  Who: who ?? "",
  Says: marked(says),
  Own: marked(says),
});
/** The older ones. As long as the server looks for them, nobody can ask again. */
const askWith = (set: Setter<State>, after: number) => (): void => {
  if (after === 0) {
    set(withOlder);
    return;
  }
  set(() => ({ isAsking: true }));
  setTimeout(() => set((now) => ({ ...withOlder(now), isAsking: false })), after);
};
/**
 * The page with so many messages. `follow` is where those of others come in. Its server takes `after` milliseconds to keep
 * one's own, and `forOlder` to find older ones.
 */
export const talkWith = (
  count: number,
  follow?: Follow,
  after = 700,
  forOlder = 0,
): Screen<State> => ({
  start: () => ({ messages: messagesOf(1, count), coming: [], older: 120, draft: "" }),
  ...(follow && { follow }),
  show: (state, set: Setter<State>) => {
    const { messages, coming, older, draft } = state;
    // One's own message is there at once, and the server says later that it has it. So the field is free for the next one.
    const send = (): void => {
      const message = { id: nextId(state), says: draft };
      set((now) => ({ coming: [...now.coming, message], draft: "" }));
      setTimeout(() => set((now) => withAnswer(now, message.id)), after);
    };
    // Nobody sends only spaces.
    const isEmpty = draft.trim() === "";
    return fill(Drawing, "Talk", {
      Topic: "Harbour picnic",
      Messages: [
        ...(older > 0 ? ["more" as const] : []),
        ...(messages.length + coming.length === 0 ? ["empty" as const] : []),
      ],
      Older: state.isAsking ? null : askWith(set, forOlder),
      Message: each(messages, MessageRow),
      Coming: each(coming, ({ says }) => ({ Own: marked(says) })),
      Draft: {
        value: draft,
        onType: (words) => set(() => ({ draft: words })),
        onEnter: isEmpty ? () => set(() => ({ draft: "" })) : send,
      },
      Send: isEmpty ? null : send,
    });
  },
});
