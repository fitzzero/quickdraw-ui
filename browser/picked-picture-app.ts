// The app for picked-picture.spec.ts: days, times, colors and fields for files in every state and size, in the bones and in every look of the
// garden. A field and a choice stand beside them, because they look like the one and have the sign of the other.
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

const Page = drawing({
  Trip: screen({
    "Start label": text("When does it begin?").for("Start"),
    Start: field("Choose a day").takes("date"),
    "Start mistake": text("That's over already.").for("Start").onlyIn("wrong"),
    // Two of them share the rest, and the longest months have no room there.
    Span: row({
      From: field("From").takes("date").rest,
      To: field("To").takes("date").rest,
    }),
    Row: row({
      At: field("Choose a time").takes("time").wide(150),
      Ink: field("Choose a color").takes("color").rest,
    }),
    Card: column({
      Narrow: field("One of the many days until the harbour closes").takes("date").wide(150),
      High: field("High").takes("time").high(72),
      Tint: field("Tint").takes("color").high(72).wide(170),
    }),
    Photo: field("Choose a picture, or drop one here").takes("picture").high(120),
    Papers: row({
      More: field("Add files").takes("files").rest,
      Few: field("One file").takes("files").wide(120).disabled,
    }),
    Closed: field("Nobody can choose here").takes("birthday"),
    Never: field("Never").takes("color").disabled,
    City: field("City"),
    Size: choice("Choose a size"),
  }),
});
export interface State {
  readonly isWrong: boolean;
  /** Something is chosen in each of them. */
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
  return fill(Page, "Trip", {
    ...{ Start: typed("2027-03-12"), From: typed("2027-09-30"), To: typed("2027-12-24") },
    ...{ At: typed("18:30"), Ink: typed("#2155c4") },
    ...{ Narrow: typed("2027-09-30"), High: typed("07:05"), Tint: typed("#ffffff") },
    // Nobody sees in there what somebody has chosen.
    ...{ Photo: { onFiles: nothing, wrong }, More: { onFiles: nothing, several: true, wrong } },
    Closed: { ...typed("1815-12-10"), onType: null },
    Never: { ...typed("#c43a21"), onType: null },
    City: typed("Aarhus"),
    Size: { value: isFull ? "m" : null, options: ["s", "m"], onChoose: nothing, wrong },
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
