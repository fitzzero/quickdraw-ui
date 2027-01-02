import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DRAWINGS } from "../../demo/drawings";
import { find } from "#bones/address";
import { isFold } from "#bones/leads";
import { readText } from "#bones/text";
import type { Tree } from "#bones/tree";
import {
  button,
  column,
  type Drawing,
  drawing,
  each,
  field,
  fill,
  type Filled,
  link,
  row,
  same,
  screen,
  text,
  title,
} from "#draw/index";
import { colorsOf } from "#engine/colors";
import { isOn, newPart, take } from "#engine/given";
import { type Cell, type Page, prepare } from "#engine/page";
import { asLook, dress } from "#flesh/dress";
import { bones } from "#skin/bones";
import type { WholeLook } from "#skin/skin";
import { dress as dressSolid } from "#solid/dress";
import { contrast } from "#twin/contrast";
import { saidOf } from "#twin/says";
import { choices, type Picked, sample } from "#twin/sample";
import { stepsFrom } from "#twin/steps";
import { Trial } from "#twin/trial";
import { write } from "#twin/write";

const nothing = (): void => undefined;
const tagOf = (body: string, needle: string): string =>
  body.split("<").find((tag) => tag.includes(needle)) ?? "";
function cellNamed(page: Page, name: string): Cell {
  const found = page.cells.find(({ box }) => box.name === name);
  if (!found) {
    throw new Error(`Missing cell ${name}`);
  }
  return found;
}

const SETTINGS_TEXT = `Settings: screen, 720 x 560
  Ways: row
    Mine: button "Mine"
    Team: button "Team"
    Plan: button "Plan"
  Pane: rest
    My name: field "Your name", only in mine
    Members: text "Five people", only in team
    Billing: text "Free plan", only in plan
  Help:
    Entry: many
      Question: button "What does it cost?", example
      Answer: text "Nothing.", example, only in open

Mine -> My name: shows
Team -> Members: shows
Plan -> Billing: shows
Question -> Answer: unfolds
`;

const SettingsCode = drawing({
  Settings: screen.wide(720).high(560)({
    Ways: row({
      Mine: button("Mine").to("My name", "shows"),
      Team: button("Team").to("Members", "shows"),
      Plan: button("Plan").to("Billing", "shows"),
    }),
    Pane: column.rest.states({
      mine: { "My name": field("Your name") },
      team: { Members: text("Five people") },
      plan: { Billing: text("Free plan") },
    }),
    Help: column({
      Entry: column.many({
        Question: button("What does it cost?").example.to("Answer", "unfolds"),
        Answer: text("Nothing.").example.onlyIn("open"),
      }),
    }),
  }),
});

function filledSettings(
  tree: Drawing,
  tab: "mine" | "team" | "plan",
  openIds: readonly string[] = ["a"],
  overrides: Partial<
    Record<"Mine" | "Team" | "Plan", { onPress: () => void; on?: boolean } | null>
  > = {},
): Filled {
  const entries = [
    { id: "a", q: "What does it cost?", a: "Nothing." },
    { id: "b", q: "Does it fold?", a: "Yes." },
  ];
  return (
    fill(SettingsCode, "Settings", {
      Mine: overrides.Mine === undefined ? nothing : overrides.Mine,
      Team: overrides.Team === undefined ? nothing : overrides.Team,
      Plan: overrides.Plan === undefined ? nothing : overrides.Plan,
      Pane: tab,
      "My name": { value: "Ada", onType: nothing },
      Entry: each(entries, ({ id, q, a }) => ({
        is: openIds.includes(id) ? ("open" as const) : null,
        Question: { says: q, onPress: nothing },
        Answer: a,
      })),
    } as never) && {
      drawing: tree,
      screen: "Settings",
      values: {
        Mine: overrides.Mine === undefined ? nothing : overrides.Mine,
        Team: overrides.Team === undefined ? nothing : overrides.Team,
        Plan: overrides.Plan === undefined ? nothing : overrides.Plan,
        Pane: tab,
        "My name": { value: "Ada", onType: nothing },
        Entry: each(entries, ({ id, q, a }) => ({
          is: openIds.includes(id) ? ("open" as const) : null,
          Question: { says: q, onPress: nothing },
          Answer: a,
        })),
      },
    }
  );
}

describe("isFold", () => {
  it("matches fold and unfold verbs without matching opens or unrelated words", () => {
    for (const yes of ["unfolds", "unfold", "Unfolds it", "folds", "fold", "folds open"]) {
      expect(isFold(yes), yes).toBe(true);
    }
    for (const no of ["", "opens", "shows", "closes", "scaffolds", "manifolds"]) {
      expect(isFold(no), no).toBe(false);
    }
  });
});

describe("tab and fold HTML, ARIA, and CSS", () => {
  it("emits identical WAI-ARIA tablist, tab, tabpanel, and per-row fold attributes from text and code", () => {
    const { tree: fromText, wrong } = readText(SETTINGS_TEXT);
    expect(wrong).toEqual([]);
    for (const tree of [fromText as Drawing, SettingsCode]) {
      const { body, head } = write(filledSettings(tree, "team", ["a"]), bones);
      const page = prepare(tree as Tree, "Settings", bones);
      const part = newPart(page);
      take(part, filledSettings(tree, "team", ["a"]).values);

      const paneCell = cellNamed(page, "Pane");
      const mineCell = cellNamed(page, "Mine");
      const teamCell = cellNamed(page, "Team");
      const planCell = cellNamed(page, "Plan");
      expect(paneCell.tabpanel).toBeDefined();
      expect([mineCell, teamCell, planCell].every((c) => c.tab !== undefined)).toBe(true);

      // Live Twin uses `saidOf` on the same prepared cells; verify ahead HTML and live `saidOf` agree.
      expect(saidOf(part, teamCell)).toMatchObject({
        role: "tab",
        "aria-selected": "true",
        "aria-controls": `qd-${paneCell.id}`,
        tabindex: "0",
      });
      expect(saidOf(part, teamCell)["aria-pressed"]).toBeUndefined();
      expect(saidOf(part, mineCell)).toMatchObject({
        role: "tab",
        "aria-selected": "false",
        "aria-controls": `qd-${paneCell.id}`,
        tabindex: "-1",
      });
      expect(saidOf(part, paneCell)).toMatchObject({
        role: "tabpanel",
        "aria-labelledby": `qd-${teamCell.id}`,
      });

      expect(tagOf(body, 'role="tablist"')).toContain('aria-label="Ways"');
      expect(tagOf(body, ">Team")).toContain(
        `id="qd-${teamCell.id}" type="button" role="tab" aria-selected="true" aria-controls="qd-${paneCell.id}" tabindex="0"`,
      );
      expect(tagOf(body, ">Mine")).toContain(
        `id="qd-${mineCell.id}" type="button" role="tab" aria-selected="false" aria-controls="qd-${paneCell.id}" tabindex="-1"`,
      );
      expect(body).not.toContain("aria-pressed");
      const tabpanelTag = tagOf(body, 'role="tabpanel"');
      expect(tabpanelTag).toContain(`id="qd-${paneCell.id}"`);
      expect(tabpanelTag).toContain(`role="tabpanel" aria-labelledby="qd-${teamCell.id}"`);

      // Per-row fold buttons get unique matching aria-controls / id pairs and independent aria-expanded.
      const rowA = tagOf(body, ">What does it cost?");
      const rowB = tagOf(body, ">Does it fold?");
      const [, idA = ""] = /aria-controls="([^"]+)"/.exec(rowA) ?? [];
      const [, idB = ""] = /aria-controls="([^"]+)"/.exec(rowB) ?? [];
      expect(idA).toMatch(/^qd-\d+-a$/);
      expect(idB).toMatch(/^qd-\d+-b$/);
      expect(idA).not.toBe(idB);
      expect(rowA).toContain('aria-expanded="true"');
      expect(rowB).toContain('aria-expanded="false"');
      expect(body).toContain(`id="${idA}">Nothing.`);
      expect(body).toContain(`id="${idB}" hidden>Yes.`);

      // CSS selectors target [aria-selected=true] for tabs in flat, flesh, solid, and forced-colors sheets.
      expect(head).toContain(`.b${teamCell.id}[aria-selected=true]`);
      expect(contrast(page)).toContain("[aria-pressed=true],[aria-selected=true],[aria-current]");
    }
    const flatLook = asLook(bones);
    const fleshSkin = dress(SettingsCode, flatLook);
    expect(write(filledSettings(SettingsCode, "team"), fleshSkin).head).toContain(
      ":where([aria-selected=true])",
    );
    const solidLook: WholeLook = {
      ...flatLook,
      behind: { fill: 0xff },
      kinds: { button: { thick: 3 } },
      boxes: {},
    };
    const solidSkin = dressSolid(SettingsCode, solidLook);
    expect(write(filledSettings(SettingsCode, "team"), solidSkin).head).toContain(
      ":where([aria-selected=true])",
    );
  });

  it("turns the visible tab on automatically in colorsOf and lets explicit code `on` override it", () => {
    const page = prepare(SettingsCode, "Settings", bones);
    const part = newPart(page);
    take(part, filledSettings(SettingsCode, "plan").values);
    const mine = cellNamed(page, "Mine");
    const plan = cellNamed(page, "Plan");
    expect(isOn(plan, part.given[plan.at], part)).toBe(true);
    expect(isOn(mine, part.given[mine.at], part)).toBe(false);
    expect(colorsOf(part, plan).fill).toBe(plan.look.on.fill);
    expect(colorsOf(part, mine).fill).toBe(mine.look.fill);

    // Explicit `on` from code wins in both directions.
    take(
      part,
      filledSettings(SettingsCode, "plan", ["a"], {
        Mine: { onPress: nothing, on: true },
        Plan: { onPress: nothing, on: false },
      }).values,
    );
    expect(isOn(mine, part.given[mine.at], part)).toBe(true);
    expect(isOn(plan, part.given[plan.at], part)).toBe(false);
  });

  it("handles scrolling tablists, vertical tablists, Main/Nav names, and empty many-list panes", () => {
    const EdgeTabs = drawing({
      Home: screen({
        Nav: row.scrolls({
          First: button("First").to("Items", "shows"),
          Second: button("Second").at("right").to("Empty", "shows"),
        }),
        Side: column({
          Up: button("Up").to("Items", "shows"),
          Down: button("Down").to("Empty", "shows"),
        }),
        Main: column.rest.states({
          first: { Items: row.many({ Name: text }) },
          second: { Empty: text("Nothing") },
        }),
      }),
    });
    const { body } = write(
      fill(EdgeTabs, "Home", {
        First: nothing,
        Second: nothing,
        Up: nothing,
        Down: nothing,
        Main: "first",
        Items: each([], () => ({ Name: "" })),
      }),
      bones,
    );
    // Nav and Main stay plain divs so role="tablist" and role="tabpanel" never collide with <nav> or <main>.
    expect(body).not.toContain("<nav ");
    expect(body).toMatch(/^<main [^>]*class="b0"/);
    // Scrolling tablist puts role="tablist" on .in (not .v), omits role="group" on .v, and marks spacers role="none".
    expect(body).toContain('<div class="v"><div class="in" role="tablist" aria-label="Nav">');
    expect(body).toContain('<i class="s" role="none"></i>');
    // Vertical tablist sets aria-orientation="vertical".
    const sideTag = tagOf(body, 'aria-orientation="vertical"');
    expect(sideTag).toContain('aria-label="Side"');
    expect(sideTag).toContain('role="tablist" aria-orientation="vertical"');
    // Even though Items is an empty `many` list (`isThere === false`), First is still aria-selected="true" via Main's state.
    expect(tagOf(body, ">First")).toContain('aria-selected="true"');
    expect(tagOf(body, ">Second")).toContain('aria-selected="false"');
  });

  it("keeps single state buttons, link rows, and mixed bars as regular buttons and links", () => {
    const NonTabs = drawing({
      Home: screen({
        Save: button("Save").to("Saved", "shows"),
        Links: row({
          One: link("One").to("Saved", "shows"),
          Two: link("Two").to("Other", "shows"),
        }),
        Mixed: row({
          Heading: title("Section"),
          A: button("A").to("Saved", "shows"),
          B: button("B").to("Other", "shows"),
        }),
        SameState: row({
          Retry: button("Retry").to("Saved", "shows"),
          Again: button("Again").to("Saved", "shows"),
        }),
        Pane: column.states({
          saved: { Saved: text("Saved") },
          other: { Other: text("Other") },
        }),
      }),
    });
    const { body } = write(
      fill(NonTabs, "Home", {
        Save: { onPress: nothing, on: true },
        One: { to: "/one", on: true },
        Two: "/two",
        A: nothing,
        B: nothing,
        Retry: nothing,
        Again: nothing,
        Pane: "saved",
      }),
      bones,
    );
    expect(body).not.toMatch(/role="tab(?:list|panel)?"/);
    expect(tagOf(body, ">Save")).toContain('aria-pressed="true"');
    expect(tagOf(body, ">One")).toContain('aria-current="page"');
  });

  it("does not bind unfolds arrows to an enclosing onlyIn ancestor or walk above a many-row state box, and preserves tab aria-controls beside a menu", () => {
    const ScopedFolds = drawing({
      Home: screen({
        ExpandAll: button("Expand all").to("Section.Entry.Answer", "unfolds"),
        Ways: row({
          FirstTab: button("First").to("Pane.First", "shows"),
          SecondTab: button("Second").to("Pane.Second", "shows"),
        }),
        TabMenu: column.over("Home").below("SecondTab")({
          Extra: button("Extra action"),
        }),
        Pane: column.states({
          first: { First: text("One") },
          second: { Second: text("Two") },
        }),
        Section: column.onlyIn("loaded")({
          ToggleSibling: button("Toggle note").to("PlainNote", "unfolds"),
          ToggleRow: button("Toggle row").to("Entry.Answer", "unfolds"),
          ToggleInner: button("Toggle details").to("InnerDetails", "unfolds"),
          PlainNote: text("Always in loaded"),
          InnerDetails: text("Nested details").onlyIn("details"),
          Entry: column.many({
            Question: button("What?").example.to("Answer", "unfolds"),
            Answer: text("Nothing").example.onlyIn("open"),
          }),
        }),
      }),
    });
    const page = prepare(ScopedFolds, "Home", bones);
    const paneCell = cellNamed(page, "Pane");
    const menuCell = cellNamed(page, "TabMenu");
    const innerCell = cellNamed(page, "InnerDetails");
    const { body } = write(
      fill(ScopedFolds, "Home", {
        is: "loaded",
        ExpandAll: nothing,
        FirstTab: nothing,
        SecondTab: nothing,
        TabMenu: { Extra: nothing },
        Pane: "first",
        Section: "details",
        ToggleSibling: nothing,
        ToggleRow: nothing,
        ToggleInner: nothing,
        Entry: each([{ id: "r1" }], () => ({
          is: "open" as const,
          Question: { says: "Row question", onPress: nothing },
          Answer: "Row answer",
        })),
      }),
      bones,
    );

    // Neither ExpandAll (outside Section) nor ToggleSibling / ToggleRow (inside Section) may bind to Section.
    for (const label of [">Expand all", ">Toggle note", ">Toggle row"]) {
      expect(tagOf(body, label), label).not.toContain("aria-expanded");
      expect(tagOf(body, label), label).not.toContain("aria-controls");
    }
    // Sibling fold inside Section and per-row fold inside Entry still bind to their own targets.
    expect(tagOf(body, ">Toggle details")).toContain(
      `aria-expanded="true" aria-controls="qd-${innerCell.id}"`,
    );
    expect(tagOf(body, ">Row question")).toMatch(/aria-expanded="true" aria-controls="qd-\d+-r1"/);
    // Tab button with an attached menu preserves its tabpanel aria-controls alongside the menu ID.
    expect(tagOf(body, ">Second")).toContain(`aria-controls="qd-${paneCell.id} qd-${menuCell.id}"`);
  });

  it("leaves every existing drawing outside the new tab/fold parts without tab or fold roles", () => {
    const trees: readonly (readonly [string, Tree])[] = [
      ["src/board/app.txt", readText(readFileSync("src/board/app.txt", "utf8")).tree],
      ...Object.entries(DRAWINGS).filter(([name]) => !/^part-(?:tabs|fold|questions)$/.test(name)),
    ];
    expect(trees.length).toBeGreaterThan(20);
    for (const [label, tree] of trees) {
      for (const box of tree.boxes.filter(({ kind }) => kind === "screen")) {
        const all = choices(tree, box.name);
        const picked: Picked = Object.fromEntries(
          all.map(({ key, states }) => [key, states ?? true]),
        );
        const { body, head } = write(
          { drawing: tree as Drawing, screen: box.name, values: sample(tree, box.name, picked) },
          bones,
        );
        expect(body, `${label}:${box.name}`).not.toMatch(/role="tab(?:list|panel)?"/);
        expect(head, `${label}:${box.name}`).not.toMatch(
          /\.b\d+[^}]*\[aria-selected=true\]|\[aria-pressed=true\],\[aria-selected=true\]/,
        );
      }
    }
  });
});

describe("stepsFrom and Trial on tabs and folds without code", () => {
  it("switches tabs and folds/unfolds each row of a many list independently in Trial", () => {
    const { tree } = readText(SETTINGS_TEXT);
    expect(stepsFrom(tree, "Settings", find(tree, "Settings.Ways.Team"))).toEqual([
      { does: "state", box: "Settings.Pane", state: "team" },
    ]);
    expect(
      stepsFrom(
        tree,
        "Settings",
        find(tree, "Settings.Help.Entry.Question"),
        "Settings.Help.Entry/1/Settings.Help.Entry.Question",
      ),
    ).toEqual([{ does: "fold", box: "Settings.Help.Entry/1", state: "open" }]);

    let changes = 0;
    const said: string[] = [];
    const trial = new Trial({
      tree,
      page: "Settings",
      onChange: () => {
        changes++;
      },
      onSay: (what) => said.push(what),
    });

    // Initially Pane shows its first state ("mine"), row 0 is open, row 1 is closed, row 2 is open.
    const rowStates = (): readonly (string | null)[] => {
      const values = trial.filled().values as {
        Team: { onPress: () => void };
        Entry: {
          items: readonly number[];
          row: (n: number) => { is: string | null; Question: { onPress: () => void } };
        };
      };
      return values.Entry.items.map((n) => values.Entry.row(n).is);
    };
    expect((trial.filled().values as { Pane: { is: readonly string[] } }).Pane.is).toEqual([
      "mine",
    ]);
    expect(rowStates()).toEqual(["open", null, "open"]);

    // Press "Team" -> Pane switches to "team", and "Team" tab turns aria-selected="true".
    (trial.filled().values as { Team: { onPress: () => void } }).Team.onPress();
    expect((trial.filled().values as { Pane: { is: readonly string[] } }).Pane.is).toEqual([
      "team",
    ]);
    expect(tagOf(write(trial.filled(), bones).body, ">Team")).toContain('aria-selected="true"');

    // First click on row 0 closes it; first click on row 1 opens it; second click on row 1 closes it again.
    const pressRow = (n: number): void => {
      const entry = (
        trial.filled().values as {
          Entry: { row: (at: number) => { Question: { onPress: () => void } } };
        }
      ).Entry;
      entry.row(n).Question.onPress();
    };
    pressRow(0);
    expect(rowStates()).toEqual([null, null, "open"]);
    pressRow(1);
    expect(rowStates()).toEqual([null, "open", "open"]);
    pressRow(1);
    expect(rowStates()).toEqual([null, null, "open"]);
    expect(changes).toBe(4);
    expect(said).toEqual([]);
  });

  it("keeps two rows of tabs on one page independent, also when repeating the same part", () => {
    const TwoTabs = drawing({
      TabsPart: column({
        Ways: row({
          One: button("One").to("First", "shows"),
          Two: button("Two").to("Second", "shows"),
        }),
        Pane: column.states({
          one: { First: text("First view") },
          two: { Second: text("Second view") },
        }),
      }),
      Home: screen({
        Upper: same("TabsPart"),
        Lower: same("TabsPart"),
      }),
    });
    const trial = new Trial({
      tree: TwoTabs,
      page: "Home",
      onChange: nothing,
      onSay: nothing,
    });
    const panesOf = (): readonly [unknown, unknown] => {
      const v = trial.filled().values as {
        Upper: { Pane: { is: unknown }; Two: { onPress: () => void } };
        Lower: { Pane: { is: unknown }; Two: { onPress: () => void } };
      };
      return [v.Upper.Pane.is, v.Lower.Pane.is];
    };
    expect(panesOf()).toEqual([["one"], ["one"]]);
    (trial.filled().values as { Lower: { Two: { onPress: () => void } } }).Lower.Two.onPress();
    expect(panesOf()).toEqual([["one"], ["two"]]);
  });

  it("scopes nested same(...) tab bars to their outer repeated part instance in stepsFrom and Trial", () => {
    const NestedSameTabs = drawing({
      TabBar: row({
        One: button("One").to("TabsPart.Pane.First", "shows"),
        Two: button("Two").to("TabsPart.Pane.Second", "shows"),
      }),
      TabsPart: column({
        Ways: same("TabBar"),
        Pane: column.states({
          one: { First: text("First view") },
          two: { Second: text("Second view") },
        }),
      }),
      Home: screen({
        Upper: same("TabsPart"),
        Lower: same("TabsPart"),
      }),
    });
    expect(
      stepsFrom(
        NestedSameTabs,
        "Home",
        find(NestedSameTabs, "TabBar.Two"),
        "Home.Lower/TabsPart.Ways/TabBar.Two",
      ),
    ).toEqual([{ does: "state", box: "Home.Lower/TabsPart.Pane", state: "two" }]);

    const trial = new Trial({
      tree: NestedSameTabs,
      page: "Home",
      onChange: nothing,
      onSay: nothing,
    });
    type NestedValues = {
      Upper: { Pane: { is: unknown }; Ways: { Two: { onPress: () => void } } };
      Lower: { Pane: { is: unknown }; Ways: { Two: { onPress: () => void } } };
    };
    (trial.filled().values as NestedValues).Lower.Ways.Two.onPress();
    const after = trial.filled().values as NestedValues;
    expect([after.Upper.Pane.is, after.Lower.Pane.is]).toEqual([["one"], ["two"]]);
  });
});
