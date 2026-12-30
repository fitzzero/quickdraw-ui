// All parts to take, in the order in which one finds them on the page, in the lab and in docs/parts.md. Each has a folder of that
// name with its two files.
import type { Drawing } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";

/** What somebody does to see a part otherwise. The tests do it in every look, and nothing may be wrong then. */
export interface Moment {
  /** What they press, one after the other, by the names that one hears. */
  readonly presses: readonly string[];
  /** What they type after that, with Enter behind it. */
  readonly types?: string;
  /** Only there. All others are on a desk and on a phone. */
  readonly on?: "desk" | "phone";
  /** The server takes its time, or it says no the first time. */
  readonly server?: "slow" | "down";
}
export interface Part {
  /** Its folder, and what the address says. */
  readonly name: string;
  /** Its heading in docs/parts.md, and its line in the list. */
  readonly title: string;
  /** The boxes that are the part itself, by their addresses. All else in the drawing is the example around it. */
  readonly takes: readonly string[];
  readonly moments: readonly Moment[];
}

export const PARTS: readonly Part[] = [
  {
    ...{ name: "list", title: "A list from a server", takes: ["People.List"] },
    moments: [
      { presses: [], server: "slow" },
      { presses: ["Remove Ada Moss", "Remove Ben Hale", "Remove Cleo Finn"] },
      { presses: [], server: "down" },
    ],
  },
  {
    ...{ name: "question", title: "A question", takes: ["Lists.Question"] },
    moments: [
      { presses: ["Delete Groceries"] },
      { presses: ["Delete Groceries", "Delete it"], server: "slow" },
      { presses: ["Delete Groceries", "Delete it"], server: "down" },
    ],
  },
  {
    ...{ name: "dialog", title: "Something new", takes: ["Lists.New one"] },
    moments: [{ presses: ["New list"] }, { presses: ["New list"], types: "Books" }],
  },
  {
    ...{ name: "menu", title: "A menu", takes: ["Letters.Menu"] },
    moments: [{ presses: ["More for Ada Moss"] }, { presses: ["More for Ben Hale"] }],
  },
  {
    ...{ name: "frame", title: "The frame of an app", takes: ["Ships", "Ships phone"] },
    moments: [
      { presses: ["Cargo", "My account"], on: "desk" },
      { presses: ["Open menu"], on: "phone" },
      { presses: ["Open menu", "My account"], on: "phone" },
    ],
  },
  {
    ...{ name: "settings", title: "Settings", takes: ["Settings"] },
    moments: [{ presses: ["Quiet at night", "Sign out"] }],
  },
  {
    ...{ name: "signs", title: "Buttons with a sign" },
    takes: ["Photos.Bar.Find", "Photos.Bar.News", "Photos.Add a photo"],
    moments: [{ presses: ["News, 3 new", "Add a photo"] }],
  },
  {
    ...{ name: "head", title: "The head of a page" },
    takes: ["Trip.Back", "Trip.Head", "Trip.Message"],
    moments: [{ presses: ["Show it"] }],
  },
  {
    ...{ name: "nothing", title: "Nothing here", takes: ["Nothing.Main"] },
    moments: [{ presses: ["Home"] }, { presses: ["Home", "Sign in"] }],
  },
];

export interface Files {
  readonly drawing: Drawing;
  /** Each has a state of its own, and nobody else has to know what is in it. */
  readonly app: Screen<object>;
}
/** What stands in the folder of a part. Nobody loads one that they don't look at. */
export async function filesOf({ name }: Pick<Part, "name">): Promise<Files> {
  const [{ default: drawing }, { app }] = (await Promise.all([
    import(`./${name}/drawing.ts`),
    import(`./${name}/app.ts`),
  ])) as [{ readonly default: Drawing }, Pick<Files, "app">];
  return { drawing, app };
}
