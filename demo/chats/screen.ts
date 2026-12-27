// What the chat page does. Its state is plain data, and `show` says what the boxes of the drawing hold
// for it. There's no page and no element in here, so the same file can run on iOS.
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

export interface Chat {
  readonly id: number;
  readonly name: string;
  readonly isOnline: boolean;
}
export interface State {
  readonly chats: readonly Chat[];
  readonly draft: string;
  /** What the dialog's field says, or null while there is no dialog. */
  readonly topic: string | null;
}

const FIRST =
  "Ada Ben Cleo Dan Ella Finn Gia Hugo Iris Jon Kira Leo Mona Nils Olga Paul Quinn Rosa Sami Tilda";
const ABOUT = [
  "",
  " and the bakery",
  " · Book club",
  " · Harbour picnic on Sunday",
  ", Uma, Viktor and Wanda",
  " · 雨の音",
  " · صباح الخير",
  " · Lost and found 🧦",
];
/** Chats with so many people. After the first twenty, a number tells them apart. */
export const people = (count: number): readonly Chat[] =>
  Array.from({ length: count }, (_, id) => {
    const names = FIRST.split(" ");
    const name = `${names[id % names.length]}${ABOUT[(id * 7) % ABOUT.length]}`;
    return { id, name: id < names.length ? name : `${name} ${id}`, isOnline: id % 3 === 0 };
  });

/** So many letters of a message fit into a row of the list. */
const MOST = 60;
/** The list with one more at the top, unless somebody only typed spaces. Its name is how the message begins. */
function withNew(chats: readonly Chat[], words: string): readonly Chat[] {
  const [first = ""] = words.trim().split("\n");
  const name = first.length > MOST ? `${first.slice(0, MOST).trimEnd()}…` : first;
  const id = 1 + Math.max(-1, ...chats.map((chat) => chat.id));
  return name === "" ? chats : [{ id, name, isOnline: true }, ...chats];
}
function toTop(chats: readonly Chat[], id: number): readonly Chat[] {
  const isIt = (chat: Chat): boolean => chat.id === id;
  return [...chats.filter(isIt), ...chats.filter((chat) => !isIt(chat))];
}

const ChatRow = (chat: Chat, set: Setter<State>): Fill<typeof Drawing, "Chat"> => ({
  is: chat.isOnline ? "online" : null,
  Name: chat.name,
  onPress: () => set(({ chats }) => ({ chats: toTop(chats, chat.id) })),
});

type Follow = NonNullable<Screen<State>["follow"]>;
/**
 * Every so many milliseconds, somebody comes online or goes. In an app, this comes from a server.
 */
export const comeAndGo =
  (every: number): Follow =>
  (set) => {
    const timer = setInterval(() => {
      const who = Math.floor(Math.random() * 8);
      set(({ chats }) => ({
        chats: chats.map((chat, at) => (at === who ? { ...chat, isOnline: !chat.isOnline } : chat)),
      }));
    }, every);
    return () => clearInterval(timer);
  };

/** The page with so many chats. `follow` is where live data comes in, and it says how to stop that. */
export const chatsWith = (count: number, follow?: Follow): Screen<State> => ({
  start: () => ({ chats: people(count), draft: "", topic: null }),
  ...(follow && { follow }),
  show: ({ chats, draft, topic }, set) => {
    const create = (): void =>
      set((now) => ({ chats: withNew(now.chats, now.topic ?? ""), topic: null }));
    const isEmpty = topic?.trim() === "";
    return fill(Drawing, "Chats", {
      New: () => set(() => ({ topic: "" })),
      List: chats.length === 0 ? "empty" : null,
      Chat: each(chats, ChatRow, set),
      Draft: {
        value: draft,
        onType: (words) => set(() => ({ draft: words })),
        onEnter: () => set((now) => ({ chats: withNew(now.chats, now.draft), draft: "" })),
      },
      Ask:
        topic === null
          ? null
          : {
              Topic: {
                value: topic,
                onType: (words) => set(() => ({ topic: words })),
                onEnter: () => (isEmpty ? undefined : create()),
              },
              Create: isEmpty ? null : create,
              onClose: () => set(() => ({ topic: null })),
            },
    });
  },
});
