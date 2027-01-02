// All parts to take, in the order in which one finds them on the page, in the lab and in docs/parts.md. Each has a folder of that
// name with its two files.
import type { Drawing } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import { MORE_PARTS } from "./more-parts";

/** One can look at each part in all of these. They're files in garden/. */
export const LOOKS = ["bones", "office", "quickdraw", "night"] as const;
export type LookName = (typeof LOOKS)[number];

/** What somebody can see of a part. The tests look at it in every look, and nothing may be wrong with it. */
export interface Moment {
  /** One only sees this then, or hears it. */
  readonly sees: string;
  /** What they have pressed before that, one after the other, by the names that one hears. */
  readonly presses?: readonly string[];
  /** What they have typed after that, with Enter behind it. */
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
      { sees: "Ada Moss" },
      { sees: "One moment, please.", server: "slow" },
      {
        sees: "Nobody is here yet.",
        presses: ["Remove Ada Moss", "Remove Ben Hale", "Remove Cleo Finn"],
      },
      { sees: "They couldn't come.", server: "down" },
    ],
  },
  {
    ...{ name: "question", title: "A question", takes: ["Lists.Question"] },
    moments: [
      { sees: "Groceries" },
      { sees: "Nobody can bring it back.", presses: ["Delete Groceries"] },
      { sees: "One moment…", presses: ["Delete Groceries", "Delete it"], server: "slow" },
      {
        ...{ sees: "That didn't work. Try again.", server: "down" },
        presses: ["Delete Groceries", "Delete it"],
      },
    ],
  },
  {
    ...{ name: "dialog", title: "Something new", takes: ["Lists.New one"] },
    moments: [
      { sees: "Groceries" },
      { sees: "A new list", presses: ["New list"] },
      { sees: "There is one with that name already.", presses: ["New list"], types: "Books" },
    ],
  },
  {
    ...{ name: "menu", title: "A menu", takes: ["Letters.Menu"] },
    moments: [
      { sees: "Ada Moss" },
      // The first one has a button in its menu that is off.
      { sees: "Keep it on top", presses: ["More for Ada Moss"] },
      { sees: "Keep it on top", presses: ["More for Ben Hale"] },
    ],
  },
  {
    ...{ name: "frame", title: "The frame of an app", takes: ["Ships", "Ships phone"] },
    moments: [
      { sees: "Here is the page “Ships”." },
      { sees: "Sign out", presses: ["Cargo", "Ada Moss, my account"], on: "desk" },
      { sees: "Harbour", presses: ["Open menu"], on: "phone" },
      { sees: "Sign out", presses: ["Open menu", "Ada Moss, my account"], on: "phone" },
    ],
  },
  {
    ...{ name: "settings", title: "Settings", takes: ["Settings"] },
    moments: [
      { sees: "Signed in on 2 other devices" },
      { sees: "Signed in here only", presses: ["Quiet at night", "Sign out there"] },
    ],
  },
  {
    ...{ name: "signs", title: "Buttons with a sign" },
    takes: ["Photos.Bar.Find", "Photos.Bar.News", "Photos.Add a photo"],
    moments: [{ sees: "3" }, { sees: "New", presses: ["News, 3 new", "Add a photo"] }],
  },
  {
    ...{ name: "head", title: "The head of a page" },
    takes: ["Trip.Back", "Trip.Head", "Trip.Message"],
    moments: [
      { sees: "Ben has added two people." },
      { sees: "Three days, 7 people", presses: ["Show it"] },
    ],
  },
  {
    ...{ name: "nothing", title: "Nothing here", takes: ["Nothing.Main"] },
    moments: [
      { sees: "There is no such page" },
      { sees: "Sign in to see this", presses: ["Home"] },
      { sees: "This isn't open to you", presses: ["Home", "Sign in"] },
    ],
  },
  {
    ...{ name: "tabs", title: "Tabs", takes: ["Settings.Ways", "Settings.Pane"] },
    moments: [
      { sees: "Your name" },
      { sees: "5 people share this place.", presses: ["Team"] },
      { sees: "Free for up to ten people.", presses: ["Plan"] },
    ],
  },
  {
    ...{ name: "fold", title: "Something that folds", takes: ["Order.More", "Order.Breakdown"] },
    moments: [
      { sees: "Two nights at the north pier, $48." },
      { sees: "Harbour fee", presses: ["How the price is made"] },
    ],
  },
  {
    ...{ name: "questions", title: "Questions and answers", takes: ["Help.List"] },
    moments: [
      { sees: "What does it cost?" },
      { sees: "Nothing for up to ten people.", presses: ["What does it cost?"] },
      {
        sees: "Yes, as a file at any time.",
        presses: ["What does it cost?", "Can we take our lists with us?"],
      },
    ],
  },
  {
    ...{ name: "note", title: "A note", takes: ["Lists.Note"] },
    moments: [
      { sees: "Groceries" },
      { sees: "Saved", presses: ["Save"] },
      { sees: "“Groceries” removed", presses: ["Save", "Remove Groceries"] },
    ],
  },
  {
    ...{ name: "copy", title: "Copy", takes: ["Invite.Share.Copy"] },
    moments: [{ sees: "Copy the link" }, { sees: "Copied", presses: ["Copy the link"] }],
  },
  ...MORE_PARTS,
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
