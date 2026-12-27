// What the page of a chat does: one writes, others write, and older messages come in above. Nothing in here says where
// the list is scrolled to.
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

export interface Message {
  readonly id: number;
  /** Who has written it. One's own has nobody. */
  readonly who?: string;
  readonly says: string;
}
export interface State {
  /** The newest one comes last. */
  readonly messages: readonly Message[];
  /** So many older ones can still come. */
  readonly older: number;
  readonly draft: string;
  /** The server hasn't said yet that it has one's own message. */
  readonly isSending?: boolean;
}

const PEOPLE = "Ada Ben Cleo Dan Ella".split(" ");
const SAYS = [
  "Who brings the lemonade?",
  "I do.",
  "Low tide is at 13:20, so the little ones can look for crabs right after lunch.",
  "Good idea!",
  "Somebody left a perfectly fine umbrella in the reading room again. It's green, and it has a wooden duck for a handle. If it's yours, it hangs beside the door now.",
  "Mine is blue.",
  "雨がやんだら、屋根の上の「猫」が戻る。",
  "صباح الخير، سأحضر القهوة",
  "Two of us come by boat, and the others take the path along the wall.",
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
const MANY = 20;
export const withOlder = ({ messages, older }: State): Partial<State> => {
  const count = Math.min(MANY, older);
  const first = messages[0]?.id ?? 0;
  return { messages: [...messagesOf(first - count, count), ...messages], older: older - count };
};
/** One more at the end. Nobody sends only spaces. */
export function withNew({ messages }: State, says: string, who?: string): Partial<State> {
  const id = (messages.at(-1)?.id ?? 0) + 1;
  return says.trim() === "" ? {} : { messages: [...messages, { id, says, ...(who && { who }) }] };
}

type Follow = NonNullable<Screen<State>["follow"]>;
/** Every so many milliseconds, somebody writes something. In an app, that comes from a server. */
export const othersWrite =
  (every: number): Follow =>
  (set) => {
    const timer = setInterval(() => {
      set((now) => {
        const { says, who = "Ben" } = messageOf((now.messages.at(-1)?.id ?? 0) + 1);
        return withNew(now, says, who);
      });
    }, every);
    return () => clearInterval(timer);
  };

const MessageRow = ({ who, says }: Message): Fill<typeof Drawing, "Message"> => ({
  is: who === undefined ? "mine" : "theirs",
  Who: who ?? "",
  Says: says,
  Own: says,
});
/** The page with so many messages. `follow` is where those of others come in. Its server takes so long to keep one's own. */
export const talkWith = (count: number, follow?: Follow, after = 0): Screen<State> => ({
  start: () => ({ messages: messagesOf(1, count), older: 60, draft: "" }),
  ...(follow && { follow }),
  show: ({ messages, older, draft, isSending = false }, set: Setter<State>) => {
    const keep = (): void =>
      set((now) => ({ ...withNew(now, now.draft), draft: "", isSending: false }));
    const send = (): void => {
      if (after > 0) {
        set(() => ({ isSending: true }));
        setTimeout(keep, after);
      } else {
        keep();
      }
    };
    return fill(Drawing, "Talk", {
      Topic: "Harbour picnic",
      Messages: [
        ...(older > 0 ? ["more" as const] : []),
        ...(messages.length === 0 ? ["empty" as const] : []),
      ],
      Older: () => set(withOlder),
      Message: each(messages, MessageRow),
      Draft: {
        value: draft,
        onType: isSending ? null : (words) => set(() => ({ draft: words })),
        onEnter: send,
      },
      Send: isSending || draft.trim() === "" ? null : send,
    });
  },
});
