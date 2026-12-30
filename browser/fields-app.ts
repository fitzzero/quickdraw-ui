// The app for fields-picture.spec.ts: fields and switches with their texts, all of them fine or all with something wrong, in the bones
// and in every look of the garden.
import {
  button,
  column,
  drawing,
  field,
  fill,
  type Filled,
  row,
  screen,
  text,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";
import { bones, inDark, inLight, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Join: screen({
    "Mail label": text("E-mail address").for("Mail"),
    Mail: field("you@example.com").takes("email"),
    "Mail mistake": text("That's no address.").for("Mail").onlyIn("wrong"),
    "Name label": text("Your name").for("Name"),
    // Where two share the rest, a field stands in a box of its own.
    Row: row({ Name: field.rest.takes("name"), Hint: text("As on the boat").for("Name").rest }),
    "Name mistake": text("We need a name.").for("Name").onlyIn("wrong"),
    Card: column({
      Notes: field("Anything else?").lines(3),
      "Notes mistake": text("That's too long.").for("Notes").onlyIn("wrong"),
    }),
    Closed: field("Nobody can write here"),
    Rules: toggle("I've read the rules"),
    "Rules mistake": text("You have to.").for("Rules").onlyIn("wrong"),
    Storms: toggle("Tell me about storms"),
    "Storms mistake": text("Not right now.").for("Storms").onlyIn("wrong"),
    Send: button("Join"),
  }),
});
export interface State {
  readonly isWrong: boolean;
  /** Something stands in the fields. */
  readonly isFull: boolean;
}
export interface App {
  readonly show: (state: State) => void;
  readonly setPlain: (isPlain: boolean) => void;
  /** One of the garden, or "bones". */
  readonly wear: (look: string, light: "light" | "dark") => Promise<void>;
}
const nothing = (): void => undefined;
const pageFor = ({ isWrong: wrong, isFull }: State): Filled => {
  const typed = (value: string) => ({ value: isFull ? value : "", onType: nothing, wrong });
  return fill(Page, "Join", {
    ...{ Mail: typed("ada@example"), Name: typed("Ada Byron"), Notes: typed("Two\nlines") },
    Closed: { ...typed("Later"), onType: null },
    Rules: { on: false, onToggle: nothing, wrong },
    Storms: { on: true, onToggle: nothing, wrong },
    Send: nothing,
  });
};
const root = document.getElementById("app") as HTMLElement;
const playing = play(root, pageFor({ isWrong: false, isFull: false }), {
  skin: withoutNames(inLight(bones)),
});
const lookOf = async (look: string): Promise<Skin> =>
  look === "bones"
    ? withoutNames(bones)
    : ((await import(`../garden/${look}.ts`)) as { default: Skin }).default;
/**
 * Without the dots on the ground of a look. garden-picture.spec.ts looks at those, and here one of them can end right at the round
 * corner of a field, where each browser blurs it in its own way.
 */
function withoutDots({ paper, ...skin }: Skin): Skin {
  const { behind, ...others } = paper;
  const { dots: _dots, ...ground } = behind ?? { fill: 0 };
  return { ...skin, paper: { ...others, ...(behind && { behind: ground }) } };
}
const app: App = {
  show: (state) => playing.show(pageFor(state)),
  setPlain: (isPlain) => playing.setPlain(isPlain),
  wear: async (look, light) => {
    const skin = await lookOf(look);
    playing.wear(withoutDots(light === "dark" ? inDark(skin) : inLight(skin)));
  },
};
Object.assign(window, { app });
