// What the page of the garden does, whatever it looks like. Its state is plain data, and `show` says what the
// boxes of the drawing hold for it. There's no page and no element in here, and nothing about a look.
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import YourChats from "../../drawings/your-chats";

export interface Chat {
  readonly id: number;
  readonly name: string;
  readonly members: number;
  /** The day of the last message. */
  readonly last: string;
}
export interface State {
  readonly chats: readonly Chat[];
  /** The name for a new chat, or null while nobody asks for one. */
  readonly name: string | null;
  /** What Ben can open at the lower edge of the sidebar. */
  readonly isMenu: boolean;
  /** A phone has the sidebar in a drawer. */
  readonly isNarrow: boolean;
  readonly isDrawer: boolean;
  /** What has just happened, until somebody closes it. */
  readonly said: string | null;
}
type Desk = Fill<typeof YourChats, "Your chats">;
type Main = Fill<typeof YourChats, "Your chats.Page.Main">;
type Sidebar = Fill<typeof YourChats, "Your chats.Sidebar">;

/** Short enough for one line on a phone, with larger words and in any font. How high a chat is, the drawing says. */
const NAMES = [
  "Weekend",
  "Book club",
  "Harbour picnic",
  "Lost and found 🧦",
  "Ada and the bakery",
  "雨の音",
  "Chess on Thursdays",
  "Moving on the 14th",
  "صباح الخير",
  "Snake league",
  "Garden",
  "Who has my drill?",
];
const chatOf = (id: number): Chat => {
  const [name = "", again] = [NAMES[id % NAMES.length], Math.floor(id / NAMES.length)];
  return {
    id,
    name: again > 0 ? `${name} ${again + 1}` : name,
    members: 2 + ((id * 5) % 9),
    last: `Dec ${26 - (id % 24)}`,
  };
};

const say =
  (set: Setter<State>, said: string): (() => void) =>
  () =>
    set(() => ({ said, isDrawer: false, isMenu: false }));

const ChatRow = (chat: Chat, set: Setter<State>): Fill<typeof YourChats, "Chat"> => ({
  "Chat title": chat.name,
  About: `${chat.members} ${chat.members === 1 ? "member" : "members"} · ${chat.last}`,
  onPress: say(set, `“${chat.name}” would open here.`),
});
const RecentRow = ({ id, name }: Chat): Fill<typeof YourChats, "Recent chat"> => ({
  to: `#chat-${id}`,
  says: name,
});

const mainOf = ({ chats, said }: State, set: Setter<State>): Main => {
  const ask = (): void => set(() => ({ name: "", isMenu: false }));
  return {
    "New Chat": ask,
    "First one": ask,
    List: chats.length === 0 ? "empty" : "filled",
    Chat: each(chats, ChatRow, set),
    Toast:
      said === null ? null : { "What happened": said, Close: () => set(() => ({ said: null })) },
  };
};
const sidebarOf = ({ chats, isMenu }: State, set: Setter<State>): Sidebar => ({
  // The logo stands beside its name, so it says nothing itself. Ben has no picture yet, so one sees a letter.
  ...{ Logo: { src: "/garden/logo.svg", says: "" }, Face: { src: null, says: "Ben" } },
  ...{ Home: "#home", Chats: "#chats", Game: "#game", "High Scores": "#scores" },
  "Recent chat": each(chats.slice(0, 3), RecentRow),
  // Its boxes show who it is. For whoever can't see them, it says what it's for.
  User: { onPress: () => set((now) => ({ isMenu: !now.isMenu })), says: "Your account" },
  ...{ "My name": "Ben", "My email": "ben@example.com" },
  "User menu": isMenu
    ? {
        ...{ Profile: "#profile", Account: "#account" },
        "Sign Out": say(set, "Ben would be signed out now."),
        onClose: () => set(() => ({ isMenu: false })),
      }
    : null,
});
const dialogOf = ({ name }: State, set: Setter<State>): Desk["Name the chat"] => {
  const close = (): void => set(() => ({ name: null }));
  const create = (): void =>
    set((now) => {
      const chat = { id: 1 + Math.max(-1, ...now.chats.map(({ id }) => id)), members: 1 };
      const made = { ...chat, name: (now.name ?? "").trim(), last: "just now" };
      return { chats: [made, ...now.chats], name: null, said: null };
    });
  const isEmpty = name?.trim() === "";
  return name === null
    ? null
    : {
        "Chat Title": {
          value: name,
          onType: (text) => set(() => ({ name: text })),
          onEnter: () => (isEmpty ? undefined : create()),
        },
        ...{ Cancel: close, Create: isEmpty ? null : create, onClose: close },
      };
};

const GITHUB = "https://github.com/fitzzero/quickdraw-ui";
type Follow = NonNullable<Screen<State>["follow"]>;
/** How it begins, with so many chats. */
export const startWith = (count: number): State => ({
  chats: Array.from({ length: count }, (_, id) => chatOf(id)),
  ...{ name: null, isMenu: false, isNarrow: false, isDrawer: false, said: null },
});
/** The page with so many chats. `follow` is where the size of the window comes in. */
export const chatsWith = (count: number, follow: Follow): Screen<State> => ({
  start: () => startWith(count),
  follow,
  show: (now, set) => {
    const [main, dialog] = [mainOf(now, set), dialogOf(now, set)];
    if (!now.isNarrow) {
      return fill(YourChats, "Your chats", {
        ...sidebarOf(now, set),
        ...main,
        GitHub: GITHUB,
        "Name the chat": dialog,
      });
    }
    return fill(YourChats, "Your chats phone", {
      Menu: () => set(() => ({ isDrawer: true })),
      GitHub: GITHUB,
      Main: main,
      Sidebar: now.isDrawer
        ? { ...sidebarOf(now, set), onClose: () => set(() => ({ isDrawer: false })) }
        : null,
      "Name the chat": dialog,
    });
  },
});
