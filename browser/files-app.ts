// The app for files.spec.ts: a page about a boat, with a photo and papers. It says to a test which files code has got, and changes what a
// test wants to be changed.
import {
  button,
  column,
  drawing,
  each,
  field,
  fill,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";
import { change } from "@fitzzero/quickdraw-ui/bones";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import { asLook } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inLight, type Skin, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { dress } from "@fitzzero/quickdraw-ui/solid";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { play, type Playing } from "@fitzzero/quickdraw-ui/web";

const Page = drawing({
  Boat: screen({
    "Photo label": text("A photo of your boat").for("Photo"),
    Photo: field("Choose a picture, or drop one here").takes("picture").high(120),
    "Photo mistake": text("That's too large.").for("Photo").onlyIn("wrong"),
    Seen: picture.wide(40).high(40).onlyIn("with a photo"),
    Papers: field("Add files").takes("files"),
    Note: field("A few words about it"),
    Since: field("Yours since").takes("date"),
    Crew: column.rest.scrolls({
      Sailor: row.many.high(56)({
        Who: text.wide(80),
        Pass: field("Passport").takes("picture").rest,
      }),
    }),
    Plans: column.states({
      none: { "Add one": button("Add a plan") },
      one: { Plan: field("Choose a plan").takes("files") },
      named: { Called: field("What is it called?") },
    }),
    Row: row({ Save: button("Save").rest, More: button("More") }),
    Ask: column.wide(300).over("Boat").at("middle")({
      Question: title("Is it this one?"),
      Other: field("Another one").takes("picture"),
      Yes: button("Yes"),
    }),
    // It stands at the field in the row that it's about.
    About: column.wide(160).over("Boat").below("Pass")({ Right: button("That's them") }),
  }),
});
/** Somebody has changed the drawing while its page is open: a picture has become any file, and a field for words takes pictures. */
const { tree: Changed } = change(Page, [
  { do: "set", box: "Boat.Photo", facts: { takes: "files" } },
  { do: "set", box: "Boat.Note", facts: { takes: "picture" } },
]) as unknown as { readonly tree: typeof Page };

export interface State {
  readonly crew: readonly string[];
  readonly note: string;
  readonly since: string;
  /** Papers can be several at once, and a photo is only one. */
  readonly several: boolean;
  /** What stands in the field for papers in the place of the words that the drawing has. */
  readonly asks?: string | undefined;
  readonly wrong: boolean;
  /** Nobody can give any files now. */
  readonly isOff: boolean;
  /** A press on "Add a plan" brings a field for that. When plans have names, one for the name comes along, or a moment later. */
  readonly plan: readonly ("none" | "one" | "named")[];
  readonly hasNames: boolean;
  /** After somebody has given a passport, a menu opens there. */
  readonly checks: boolean;
  readonly isChecking: boolean;
  /** The question on top of the page, which comes by itself after each photo when `isAsking`. */
  readonly isOpen: boolean;
  readonly isAsking: boolean;
  /** One sees the photo on the page, before any server has it. */
  readonly isShown: boolean;
  readonly seen: string | null;
  /** The page has the other drawing. */
  readonly isChanged: boolean;
}
export interface App {
  readonly set: Setter<State>;
  /** Which files code has got since the last time that somebody asked, and what is in them: `photo a.png (hello)`. */
  readonly heard: () => Promise<readonly string[]>;
  readonly setPlain: (isPlain: boolean) => void;
  /** One of the garden, or "leaning". */
  readonly wear: (look: string) => Promise<void>;
  /** The script comes to a page that a build has written. */
  readonly play: () => void;
}
/** What a test says before the page is there. `isAhead`: a build has written it, and its script takes a while. */
export interface Given {
  readonly start?: Partial<State>;
  readonly isAhead?: boolean;
}

const given = window as Given;
const heard: Promise<string>[] = [];
const hear = async (who: string, files: readonly File[]): Promise<string> => {
  const all = files.map(async (file) => `${file.name} (${await file.text()})`);
  return `${who} ${(await Promise.all(all)).join(", ")}`;
};
const START: State = {
  ...{ crew: [], note: "", since: "", several: true, wrong: false, isOff: false },
  ...{ plan: ["none"], hasNames: false, checks: false, isChecking: false },
  ...{ isOpen: false, isAsking: false, isShown: false, seen: null, isChanged: false },
};
const boat: Screen<State> = {
  start: () => ({ ...START, ...given.start }),
  show: (now, set) => {
    const { crew, note, several, asks, wrong, isOff, isOpen, isAsking, isShown, seen } = now;
    app.set = set;
    const got = (who: string) =>
      isOff ? null : (files: readonly File[]) => void heard.push(hear(who, files));
    const photo = (files: readonly File[]): void => {
      got("photo")?.(files);
      set(() => ({
        isOpen: isAsking,
        seen: isShown ? URL.createObjectURL(files[0] as File) : null,
      }));
    };
    const pass = (who: string) =>
      isOff
        ? null
        : (files: readonly File[]): void => {
            got(who)?.(files);
            set(({ checks }) => ({ isChecking: checks }));
          };
    const close = (): void => set(() => ({ isOpen: false, isChecking: false }));
    const noted = { value: note, onType: (words: string) => set(() => ({ note: words })) };
    const dated = (since: string): void => {
      heard.push(Promise.resolve(`since ${since}`));
      set(() => ({ since }));
    };
    return fill(now.isChanged ? Changed : Page, "Boat", {
      is: seen ? "with a photo" : null,
      Photo: { onFiles: isOff ? null : photo, wrong },
      Seen: { src: seen, says: "Your photo" },
      Papers: { onFiles: got("papers"), several, ...(asks && { says: asks }) },
      // In the other drawing, it's one for files.
      Note: { ...noted, ...{ onFiles: got("note") } },
      Since: { value: now.since, onType: dated },
      Sailor: each(crew, (who: string) => ({ Who: who, Pass: { onFiles: pass(who) } }), isOff),
      About: now.isChecking ? { Right: close, onClose: close } : null,
      Plans: now.plan,
      "Add one": () => set(({ hasNames }) => ({ plan: hasNames ? ["one", "named"] : ["one"] })),
      Plan: { onFiles: got("plan") },
      Called: { value: "", onType: () => undefined },
      Save: () => void heard.push(Promise.resolve("save")),
      More: () => set(() => ({ isOpen: true })),
      Ask: isOpen ? { Other: { onFiles: got("other") }, Yes: close, onClose: close } : null,
    });
  },
};

const root = document.getElementById("app") as HTMLElement;
const skin = withoutNames(bones);
const day = asLook(withoutNames(inLight(bones)));
/** Its fields come toward a hand and lean to it. None in the garden does that. */
const leaning = dress(Page, {
  ...{ ...day, name: "Leaning" },
  kinds: {
    ...day.kinds,
    field: { ...day.kinds.field, fill: 0xffffffff, thick: 6, hover: { rises: 6, leans: 8 } },
  },
});
let playing: Playing | undefined;
const app: { -readonly [K in keyof App]: App[K] } = {
  set: () => undefined,
  heard: () => Promise.all(heard.splice(0)),
  setPlain: (isPlain) => playing?.setPlain(isPlain),
  wear: async (look) => {
    const own = look === "leaning" && { default: leaning };
    const { default: next } = own || ((await import(`../garden/${look}.ts`)) as { default: Skin });
    playing?.wear(next);
  },
  play: () => {
    playing = play(root, boat, { skin, isPlain: root.hasAttribute("data-plain") });
  },
};
Object.assign(window, { app });
if (given.isAhead) {
  const { head, body } = write(
    boat.show(boat.start(), () => undefined),
    skin,
  );
  document.head.insertAdjacentHTML("beforeend", head);
  root.className = "qd";
  root.innerHTML = body;
} else {
  app.play();
}
