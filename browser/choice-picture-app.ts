// The app for choice-picture.spec.ts: choices in every state and size, in the bones and in every look of the garden. A field stands
// beside them, because a look that says nothing about a choice shows it like one.
import {
  choice,
  column,
  drawing,
  field,
  fill,
  type Filled,
  row,
  screen,
  text,
} from "@fitzzero/quickdraw-ui/draw";
import { bones, inDark, inLight, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { play } from "@fitzzero/quickdraw-ui/web";
import { openChoiceSample } from "#engine/options";

const Page = drawing({
  Order: screen({
    "Size label": text("Shirt size").for("Size"),
    Size: choice("Choose a size"),
    "Size mistake": text("None of these is left.").for("Size").onlyIn("wrong"),
    // Where it shares the rest with others, all of them get as much.
    Row: row({ Country: choice("Country").rest, City: field("City").rest }),
    Card: column({
      Role: choice("Role").wide(140),
      // It's cut off where the sign begins.
      Long: choice("One of the many harbours all around the lake").wide(200),
      High: choice("High").high(72),
    }),
    Closed: choice("Nobody can choose here"),
    Never: choice("Never").disabled,
    "Name label": text("Your name").for("Name"),
    Name: field("Ada Byron"),
    "Guests label": text("Guests").for("Guests"),
    Guests: choice("Names").takes("search").several,
    "Who label": text("Who comes along?").for("Who"),
    Who: choice("A name").takes("search"),
    "Who mistake": text("Pick somebody.").for("Who").onlyIn("wrong"),
  }),
});
export interface State {
  readonly isWrong: boolean;
  /** Something is chosen in each of them. */
  readonly isFull: boolean;
  readonly isOpen?: boolean;
}
export interface App {
  readonly show: (state: State) => void;
  readonly setPlain: (isPlain: boolean) => void;
  /** One of the garden, or "bones". */
  readonly wear: (look: string, light: "light" | "dark") => Promise<void>;
}
const nothing = (): void => undefined;
const SIZES = [
  { id: "s", says: "Small" },
  { id: "m", says: "Medium" },
  { id: "l", says: "Large, and a bit longer than all others are" },
] as const;
const pageFor = ({ isWrong: wrong, isFull, isOpen = false }: State): Filled => {
  const chosen = (id: (typeof SIZES)[number]["id"]) => ({
    ...{ value: isFull ? id : null, options: SIZES, onChoose: nothing, wrong },
  });
  const typed = { value: isFull ? "Medium" : "", onType: nothing, wrong };
  const whoRaw = {
    value: isFull ? "m" : null,
    options: SIZES,
    onChoose: nothing,
    wrong,
  };
  return fill(Page, "Order", {
    ...{ Size: chosen("m"), Country: chosen("s"), City: typed, Role: chosen("l") },
    ...{ Long: chosen("l"), High: chosen("m") },
    Closed: { ...chosen("s"), onChoose: null },
    Never: { ...chosen("m"), onChoose: null },
    Who: isOpen ? openChoiceSample(whoRaw) : whoRaw,
    Guests: { value: isFull ? ["s", "m", "l"] : [], options: SIZES, onChoose: nothing },
    Name: typed,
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
/** Without the dots on the ground of a look, as in fields-app.ts. */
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
