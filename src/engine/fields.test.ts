// What a page knows of its fields: what each of them is called, what is wrong with it right now, and who hears that.
import { describe, expect, it } from "vitest";
import {
  button,
  choice,
  column,
  drawing,
  each,
  field,
  fill,
  type Filled,
  row,
  same,
  screen,
  slider,
  text,
  tick,
  toggle,
} from "#draw/index";
import { type ListAt, mistakesIn } from "#engine/aloud";
import { colorsOf } from "#engine/colors";
import { watcher } from "#engine/checks";
import { handsOf, isOff, isWrong, newPart, type Part, rowsOf, take, typedIn } from "#engine/given";
import { hasLabel, heardName, textsFor } from "#engine/heard";
import { List } from "#engine/list";
import { type Cell, prepare } from "#engine/page";
import { bones } from "#skin/bones";

const go = (): void => undefined;
const Form = drawing({
  Join: screen({
    "Email label": text("E-mail address").for("Email"),
    Email: field("you@example.com").takes("email"),
    "Email hint": text("Nobody else sees it").for("Email"),
    "Email mistake": text("That's no address").for("Email").onlyIn("wrong"),
    Phone: field("Phone number"),
    "Phone hint": text("With the country").for("Phone"),
    "Phone mistake": text("Only numbers").for("Phone").onlyIn("wrong"),
    Row: row({ "News label": text("Tell me what's new").for("News"), News: toggle }),
    Loud: toggle("Loud"),
    "Loud label": text.for("Rules"),
    Rules: toggle("I've read them"),
    "Rules mistake": text("You have to").for("Rules").onlyIn("wrong"),
  }),
});
const typed = (more: object = {}): { value: string; onType: () => void } => ({
  ...{ value: "", onType: go },
  ...more,
});
const turned = (more: object = {}): { on: boolean; onToggle: () => void } => ({
  ...{ on: false, onToggle: go },
  ...more,
});
const join = (more: object = {}): Filled =>
  fill(Form, "Join", {
    ...{ Email: typed(), Phone: typed(), News: turned(), Loud: turned() },
    ...{ Rules: turned(), "Loud label": "The rules" },
    ...more,
  });
function partOf({ drawing: tree, screen: address, values }: Filled, before?: Part): Part {
  const part = before ?? newPart(prepare(tree, address, bones));
  take(part, values);
  return part;
}
const cellIn = ({ list }: Part, name: string): Cell => {
  const cell = list.cells.find(({ box }) => box.name === name);
  if (!cell) {
    throw new Error(`There is no ${name}.`);
  }
  return cell;
};
/** All mistakes that one sees, by the name of their box. */
const wrongNow = ({ list, isThere, words }: Part): Readonly<Record<string, string | undefined>> =>
  Object.fromEntries(
    list.cells.flatMap(({ at, box }) =>
      box.name.endsWith("mistake") && isThere[at] ? [[box.name, words[at]]] : [],
    ),
  );

describe("the name of a field", () => {
  const part = partOf(join());
  const nameOf = (name: string, own = part): string => heardName(own, cellIn(own, name));

  it("is its label, and a switch also says its own words", () => {
    expect(nameOf("Email")).toBe("E-mail address");
    expect(nameOf("News")).toBe("Tell me what's new");
    expect(nameOf("Rules")).toBe("The rules I've read them");
  });
  it("is what it was without one, also when there is a hint", () => {
    expect(nameOf("Phone")).toBe("Phone number");
    expect(nameOf("Loud")).toBe("Loud");
    expect(hasLabel(part, cellIn(part, "Phone"))).toBe(false);
  });
  it("is what code calls it, if that does", () => {
    const own = partOf(join({ Email: typed({ called: "Where we write to" }) }));
    expect(nameOf("Email", own)).toBe("Where we write to");
  });
  it("isn't a label that only shows a sign, or that isn't there right now", () => {
    const Signs = drawing({
      Home: screen({
        "Find label": text("🔎").for("Find"),
        Find: field("Find a boat"),
        "Say label": text("Say").for("Say").onlyIn("open"),
        Say: field("Anything"),
      }),
    });
    const shown = (is: "open" | null): Part =>
      partOf(fill(Signs, "Home", { is, Find: typed(), Say: typed() }));
    expect(["Find", "Say"].map((name) => nameOf(name, shown(null)))).toEqual([
      "Find a boat",
      "Anything",
    ]);
    expect(nameOf("Say", shown("open"))).toBe("Say");
  });
  it("comes with all other texts that say something right now, in their order", () => {
    const wrong = partOf(join({ Email: typed({ wrong: true }), Phone: typed() }));
    const [labels, others] = textsFor(wrong, cellIn(wrong, "Email"));
    expect(labels.map(({ box }) => box.name)).toEqual(["Email label"]);
    expect(others.map(({ box }) => box.name)).toEqual(["Email hint", "Email mistake"]);
    expect(textsFor(part, cellIn(part, "Email"))[1].map(({ box }) => box.name)).toEqual([
      "Email hint",
    ]);
  });
});

describe("what is wrong with a field", () => {
  it("is there as long as code says so, and says what code says, or else the drawing", () => {
    const part = partOf(join());
    expect(wrongNow(part)).toEqual({});
    partOf(join({ Email: typed({ wrong: "There's a dot too many" }) }), part);
    expect(wrongNow(part)).toEqual({ "Email mistake": "There's a dot too many" });
    partOf(join({ Email: typed({ wrong: true }) }), part);
    expect(wrongNow(part)).toEqual({ "Email mistake": "That's no address" });
    for (const wrong of [undefined, false, "", "  "]) {
      partOf(join({ Email: typed({ wrong: true }) }), part);
      partOf(join({ Email: typed({ wrong }) }), part);
      expect(wrongNow(part), JSON.stringify(wrong)).toEqual({});
      expect(isWrong({ wrong })).toBe(false);
    }
  });
  it("is so for one field at a time, and for a switch as well", () => {
    const part = partOf(join({ Phone: typed({ wrong: true }) }));
    expect(wrongNow(part)).toEqual({ "Phone mistake": "Only numbers" });
    partOf(join({ Email: typed({ wrong: "No" }), Rules: turned({ wrong: true }) }), part);
    expect(wrongNow(part)).toEqual({ "Email mistake": "No", "Rules mistake": "You have to" });
  });
  it("gives the field its colors and a thicker edge, unless nobody can type there", () => {
    const part = partOf(join({ Email: typed({ wrong: "No" }) }));
    const [email, phone] = ["Email", "Phone"].map((name) => cellIn(part, name)) as [Cell, Cell];
    expect(colorsOf(part, email)).toEqual(email.look.wrong);
    expect(colorsOf(part, email).line).toBeGreaterThan(email.look.line);
    expect(colorsOf(part, phone).line).toBe(phone.look.line);
    partOf(join({ Email: typed({ wrong: "No", onType: null }) }), part);
    expect(colorsOf(part, email)).toMatchObject(email.look.off);
  });
  it("also waits for a state of the box around it, when the drawing says one", () => {
    const Late = drawing({
      Home: screen({
        Name: field("Name"),
        Mistake: text("No").for("Name").onlyIn("tried").onlyIn("wrong"),
      }),
    });
    const isSeen = (is: "tried" | null, wrong: boolean): boolean | undefined => {
      const part = partOf(fill(Late, "Home", { is, Name: typed({ wrong }) }));
      return part.isThere[cellIn(part, "Mistake").at];
    };
    expect([isSeen("tried", true), isSeen(null, true), isSeen("tried", false)]).toEqual([
      ...[true, false, false],
    ]);
  });
  it("is said in each place where a part with a field is used again", () => {
    const Twice = drawing({
      Home: screen({ First: same("Mail"), Second: same("Mail") }),
      Mail: column({
        Address: field("you@example.com"),
        Mistake: text("No").for("Address").onlyIn("wrong"),
      }),
    });
    const part = partOf(
      fill(Twice, "Home", {
        First: { Address: typed() },
        Second: { Address: typed({ wrong: "Not that one" }) },
      }),
    );
    const said = part.list.cells.flatMap(({ at, box }) =>
      box.name === "Mistake" ? [part.isThere[at] ? part.words[at] : undefined] : [],
    );
    expect(said).toEqual([undefined, "Not that one"]);
  });
});

const Crew = drawing({
  Crew: screen({
    "Name mistake": text("A name, please").for("Name").onlyIn("wrong"),
    Name: field("Name of the boat"),
    Sailor: column.many({
      "Phone label": text.for("Phone"),
      Phone: field.takes("phone"),
      "Phone mistake": text("Only numbers").for("Phone").onlyIn("wrong"),
      Boat: column.many({
        Length: field("Length").takes("number"),
        "Length mistake": text("How long?").for("Length").onlyIn("wrong"),
      }),
    }),
  }),
});
interface Sailor {
  readonly id: string;
  readonly wrong?: string | boolean;
  readonly boats?: readonly { readonly id: number; readonly wrong?: boolean }[];
}
/** The page with its rows, as far as anybody hears them. */
function crewOf(all: readonly Sailor[], wrong?: boolean): readonly string[] {
  const page = newPart(prepare(Crew, "Crew", bones));
  const lists = new Map<Part, Map<number, List>>();
  const listAt: ListAt = (part, at) => lists.get(part)?.get(at);
  const fillIn = (part: Part, values: unknown): void => {
    take(part, values);
    const own = new Map<number, List>();
    lists.set(part, own);
    for (const cell of part.list.cells.filter(({ rows }) => rows)) {
      const list = new List(cell.rows as NonNullable<Cell["rows"]>);
      own.set(cell.at, list);
      list.give(rowsOf(part, cell)).forEach((one) => fillIn(one, list.valuesOf(one)));
    }
  };
  const { values } = fill(Crew, "Crew", {
    Name: typed({ wrong }),
    Sailor: each(all, ({ id, wrong: isIt, boats = [] }) => ({
      ...{ "Phone label": `Phone of ${id}`, Phone: typed({ wrong: isIt }) },
      Boat: each(boats, (boat) => ({ Length: typed({ wrong: boat.wrong }) })),
    })),
  });
  fillIn(page, values);
  return [...mistakesIn(page, listAt)].flatMap(([, own]) => own.map(([, words]) => words));
}

it("finds all that is wrong on a page and in its rows, also in rows of a row", () => {
  expect(crewOf([{ id: "Ben" }, { id: "Cleo" }])).toEqual([]);
  const boats = [{ id: 1 }, { id: 2, wrong: true }];
  expect(
    crewOf(
      [
        { id: "Ben", wrong: "Seven signs" },
        { id: "Cleo", boats },
      ],
      true,
    ),
  ).toEqual([...["A name, please", "Seven signs", "How long?"]]);
});

describe("whoever develops a page hears", () => {
  const saidOf = (page: Filled): readonly string[] => {
    const said: string[] = [];
    watcher((what) => said.push(what)).part(partOf(page));
    return said;
  };
  it("nothing about a form that is right, whatever is wrong with its fields", () => {
    expect(saidOf(join())).toEqual([]);
    expect(saidOf(join({ Email: typed({ wrong: "No" }), Rules: turned({ wrong: true }) }))).toEqual(
      [],
    );
  });
  it("of a mistake that nobody gets to read", () => {
    const Bare = drawing({ Home: screen({ Name: field("Name"), Loud: toggle("Loud") }) });
    const bare = (name: object, loud: object = {}): readonly string[] =>
      saidOf(fill(Bare, "Home", { Name: typed(name), Loud: turned(loud) }));
    expect(bare({ wrong: "No" }, { wrong: "Too loud" })).toEqual([
      expect.stringContaining(
        'nobody gets to know what is wrong with it, because no text in the drawing is there for that, such as `text("…").for("Name").onlyIn("wrong")`',
      ),
      expect.stringContaining('`text("…").for("Loud").onlyIn("wrong")`'),
    ]);
    // `wrong: true` without any mistake text on the page warns too.
    expect(bare({ wrong: true })).toEqual([
      expect.stringContaining('`text("…").for("Name").onlyIn("wrong")`'),
    ]);
    expect(bare({ wrong: 5 })).toEqual([
      expect.stringContaining("because its `wrong` is a number. Give it text, or `true`"),
    ]);
  });
  it("warns when any input kind is marked wrong without visible mistake text, and never for .as('wrong')", () => {
    const All = drawing({
      Form: screen({
        Name: field("Name"),
        Size: choice("Size"),
        Fit: choice("Slim", "Loose").row,
        Loud: toggle("Loud"),
        Agree: tick("Agree"),
        Level: slider,
        Empty: field("Empty"),
        "Empty mistake": text.for("Empty").onlyIn("wrong"),
        Example: field("Example"),
        "Example mistake": text("Sample mistake").example.for("Example").onlyIn("wrong"),
        Late: field("Late"),
        "Late mistake": text("Too late").for("Late").onlyIn("late").onlyIn("wrong"),
        "Hidden fit": choice("A", "B").row.onlyIn("other"),
        Post: same("Mail").as("wrong"),
        "Post label": text("Post").for("Post"),
      }),
      Mail: field("E-mail"),
    });
    const run = (more: object = {}): readonly string[] =>
      saidOf(
        fill(All, "Form", {
          is: null,
          Name: { value: "", onType: go, wrong: true },
          Size: { value: null, options: ["S", "M"], onChoose: go, wrong: "Pick one" },
          Fit: { value: null, options: ["Slim", "Loose"], onChoose: go, wrong: true },
          Loud: { on: false, onToggle: go, wrong: "Turn it on" },
          Agree: { on: false, onToggle: go, wrong: true },
          Level: { value: 50, onChoose: go, wrong: "Too loud" },
          Empty: { value: "", onType: go, wrong: true },
          Example: { value: "", onType: go, wrong: true },
          Late: { value: "", onType: go, wrong: "Still wrong" },
          "Hidden fit": { value: null, options: ["A", "B"], onChoose: go, wrong: true },
          Post: { value: "", onType: go },
          ...more,
        }),
      );
    const warnings = run();
    expect(warnings).toEqual([
      expect.stringContaining(
        "Form.Name: nobody gets to know what is wrong with it, because no text in the drawing is there for that",
      ),
      expect.stringContaining(
        "Form.Size: nobody gets to know what is wrong with it, because no text in the drawing is there for that",
      ),
      expect.stringContaining(
        "Form.Fit: nobody gets to know what is wrong with it, because no text in the drawing is there for that",
      ),
      expect.stringContaining(
        "Form.Loud: nobody gets to know what is wrong with it, because no text in the drawing is there for that",
      ),
      expect.stringContaining(
        "Form.Agree: nobody gets to know what is wrong with it, because no text in the drawing is there for that",
      ),
      expect.stringContaining(
        "Form.Level: nobody gets to know what is wrong with it, because no text in the drawing is there for that",
      ),
      expect.stringContaining(
        "Form.Empty: nobody gets to know what is wrong with it, because its mistake text in the drawing has no words",
      ),
      expect.stringContaining(
        "Form.Example: nobody gets to know what is wrong with it, because its mistake text in the drawing has no words",
      ),
      expect.stringContaining(
        "Form.Late: nobody gets to know what is wrong with it, because its mistake text isn't shown in this state",
      ),
    ]);
    // Hidden open choice is skipped, and `.as("wrong")` (`Post`) never warns when code gave no `wrong`.
    expect(
      warnings.some((one) => one.startsWith("Form.Hidden fit:") || one.startsWith("Form.Post:")),
    ).toBe(false);
    // Showing `"late"` and giving `Empty` a sentence clears both warnings.
    expect(
      run({
        is: "late",
        Name: { value: "", onType: go },
        Size: { value: null, options: ["S", "M"], onChoose: go },
        Fit: { value: null, options: ["Slim", "Loose"], onChoose: go },
        Loud: { on: false, onToggle: go },
        Agree: { on: false, onToggle: go },
        Level: { value: 50, onChoose: go },
        Empty: { value: "", onType: go, wrong: "Fill this in" },
        Example: { value: "", onType: go, wrong: "Real sentence" },
        Late: { value: "", onType: go, wrong: true },
      }),
    ).toEqual([]);
  });
  it("of a field without a label or words, and not of one with a label", () => {
    const Lone = drawing({
      Home: screen({
        "Name label": text.for("Name"),
        Name: field,
        Send: button("Send"),
      }),
    });
    const lone = (label: string): readonly string[] =>
      saidOf(fill(Lone, "Home", { "Name label": label, Name: typed(), Send: go }));
    expect(lone("Your name")).toEqual([]);
    expect(lone("")).toEqual([expect.stringContaining("Home.Name")]);
  });
});

describe("a page that always shows a form with its mistakes", () => {
  const Forms = drawing({
    Usual: screen({ Form: same("Form") }),
    Wrong: screen({
      Form: same("Form").as("wrong"),
      Post: same("Mail").as("wrong"),
      "Post label": text("Post").for("Post"),
    }),
    Form: column({
      "Email label": text("E-mail").for("Email"),
      Email: field,
      "Email mistake": text("That's no address").for("Email").onlyIn("wrong"),
      "Late mistake": text("Too late").for("Email").onlyIn("late").onlyIn("wrong"),
      "Email hint": text("Only for news").for("Email"),
      "Name label": text("Your name").for("Name"),
      Name: field,
    }),
    Mail: field("E-mail"),
  });
  const shown = (email: object = {}): Part =>
    partOf(
      fill(Forms, "Wrong", {
        Form: { is: null, Email: typed(email), Name: typed() },
        Post: typed(),
      }),
    );
  const isBad = (part: Part, name: string): boolean => isWrong(part.given[cellIn(part, name).at]);

  it("has all that one sees of them, and asks code for none of it", () => {
    const part = shown();
    expect(wrongNow(part)).toEqual({ "Email mistake": "That's no address" });
    // One that has no text for that is only wrong when the page says so of the field itself. A box is never wrong, and a label says
    // nothing about that.
    const all = ["Form", "Email", "Name", "Post"].map((name) => isBad(part, name));
    expect(all).toEqual([false, true, false, true]);
    const usual = partOf(
      fill(Forms, "Usual", { Form: { is: null, Email: typed({ wrong: true }), Name: typed() } }),
    );
    expect(wrongNow(usual)).toEqual(wrongNow(part));
  });
  it("takes the words for it from code, but not that nothing is wrong", () => {
    expect(wrongNow(shown({ wrong: "There's a dot too many" }))).toEqual({
      "Email mistake": "There's a dot too many",
    });
    for (const wrong of [false, "", " ", undefined]) {
      expect(wrongNow(shown({ wrong })), JSON.stringify(wrong)).toEqual({
        "Email mistake": "That's no address",
      });
    }
  });
  it("keeps the words that code gives alone to a field that nobody can use", () => {
    const Fixed = drawing({
      Home: screen({ Mail: same("Mail").as("wrong"), Fan: same("Fan").as("wrong") }),
      ...{ Mail: field.disabled, Fan: toggle.disabled },
    });
    const part = partOf(fill(Fixed, "Home", { Mail: "Your address", Fan: "Storms" }));
    const all = ["Mail", "Fan"].map((name) => [
      part.words[cellIn(part, name).at],
      isBad(part, name),
    ]);
    expect(all).toEqual([
      ["Your address", true],
      ["Storms", true],
    ]);
  });
  it("leaves alone all else that code gives, also what it only looks up when somebody asks", () => {
    let asked = 0;
    const own = {
      get value() {
        asked += 1;
        return `asked ${asked}`;
      },
      onType: go,
    };
    const part = partOf(
      fill(Forms, "Wrong", { Form: { is: null, Email: own, Name: typed() }, Post: typed() }),
    );
    expect(asked).toBe(0);
    const email = cellIn(part, "Email");
    expect(typedIn(email, part.given[email.at])).toBe("asked 1");
    expect(typedIn(email, part.given[email.at])).toBe("asked 2");
    expect(handsOf(part.given[email.at]).onType).toBe(go);
    // Nobody can use it then, and it's wrong all the same.
    const dead = partOf(
      fill(Forms, "Wrong", {
        Form: { is: "late", Email: { value: "", onType: null }, Name: typed() },
        Post: typed(),
      }),
    );
    expect(isOff(cellIn(dead, "Email"), dead.given[cellIn(dead, "Email").at])).toBe(true);
    expect(wrongNow(dead)).toEqual({
      ...{ "Email mistake": "That's no address", "Late mistake": "Too late" },
    });
  });
});
