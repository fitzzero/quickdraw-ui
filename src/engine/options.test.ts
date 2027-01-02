// What there is to choose from, as code gives it. That can come from a server, so it can be anything.
import { expect, it } from "vitest";
import { choice, column, drawing, each, fill, row, screen, text } from "#draw/index";
import { whyBlank } from "#engine/blank";
import { optionsRoom } from "#engine/choice-cells";
import { isOff, newPart, take } from "#engine/given";
import {
  activeRowChoiceOf,
  boardOptionsOf,
  chosenAt,
  chosenChipsOf,
  chosenIdsIn,
  chosenLabelOf,
  filterOptions,
  hasOptions,
  openChoiceSample,
  openRowsOf,
  optionsIn,
  popupStateOf,
  searchChosenIds,
  setActiveRowChoice,
  setLiveChoice,
  toggledIds,
  toggledSearchIds,
} from "#engine/options";
import { prepare } from "#engine/page";
import { bones } from "#skin/bones";

const given = (value: unknown, ...options: readonly unknown[]): object => ({ value, options });
const sizes = given("m", "s", { id: "m", says: "Medium" }, 40);

it("reads a text, a number, and one with an id and words", () => {
  expect(optionsIn(sizes)).toEqual([
    { id: "s", says: "s" },
    { id: "m", says: "Medium" },
    { id: 40, says: "40" },
  ]);
  expect(chosenAt(sizes)).toBe(1);
  expect(chosenAt({ ...sizes, value: 40 })).toBe(2);
});

it("knows that nothing is chosen, also when code calls no option so", () => {
  // A text isn't the number that looks the same, and no app means a whole option by its value.
  for (const value of ["40", "xl", "Medium", "", null, undefined, { id: "m" }, Number.NaN]) {
    expect(chosenAt({ ...sizes, value }), String(value)).toBe(-1);
  }
});

it("leaves out whatever is no option, and calls one without words by its id", () => {
  const odd = given("xs", null, ["s"], {}, { id: null }, { id: "l", says: 3 }, true, { id: "xs" });
  expect(optionsIn(odd)).toEqual([
    { id: "l", says: "l" },
    { id: "xs", says: "xs" },
  ]);
  // It's counted among those that one sees.
  expect(chosenAt(odd)).toBe(1);
  expect(chosenAt({ ...odd, value: undefined })).toBe(-1);
  expect(chosenAt({ ...odd, value: null })).toBe(-1);
});

it("shows words in one line, as a browser does", () => {
  const long = given(
    "a",
    { id: "a", says: "  North\n\tRhine\u00A0 " },
    { id: "b", says: " \n " },
    { id: "c  c", says: "" },
    { id: "d", says: "One  two" },
  );
  // A blank that keeps two words together stays.
  const words = ["North Rhine\u00A0", "b", "c c", "One two"];
  expect(optionsIn(long).map(({ says }) => says)).toEqual(words);
  expect(optionsIn(long)[2]?.id).toBe("c  c");
});

it("knows whether there is anything to choose from, whatever stands there instead", () => {
  const nothing = [undefined, null, "s", () => undefined, {}, { options: { s: "Small" } }];
  for (const one of [...nothing, given("s"), given("s", null, {}, { says: "Small" })]) {
    expect([hasOptions(one), optionsIn(one), chosenAt(one)]).toEqual([false, [], -1]);
  }
  expect(hasOptions(sizes)).toBe(true);
  expect(hasOptions(given(null, null, 0))).toBe(true);
});

it("keeps chosen ids in option order for multi-choice and caches open-choice rows", () => {
  const multi = { value: [40, "s", "missing"], options: ["s", { id: "m", says: "Medium" }, 40] };
  expect(chosenIdsIn(multi)).toEqual(["s", 40]);
  expect(toggledIds(multi, "m")).toEqual(["s", "m", 40]);
  expect(toggledIds(multi, "s")).toEqual([40]);
  expect(boardOptionsOf({ words: "S", moreWords: ["M"] })).toEqual([
    { id: 0, says: "S" },
    { id: 1, says: "M" },
  ]);
  expect(boardOptionsOf({}).map(({ says }) => says)).toEqual(["First", "Second", "Third"]);
  const box = { name: "Extras", kind: "choice" as const, several: true as const };
  expect(openRowsOf(box, multi)).toBe(openRowsOf(box, multi));
});

it("filters 10,000 options without diacritics, ranks prefixes first, and preserves chosen several labels", () => {
  const items = optionsIn({
    options: [
      { id: "z", says: "Zürich" },
      { id: "az", says: "Al-Zürich" },
      { id: "zu", says: "Zug" },
      ...Array.from({ length: 10_000 }, (_, k) => ({ id: `p${k}`, says: `Person ${k}` })),
    ],
  });
  expect(filterOptions(items, "zu").map(({ id }) => id)).toEqual(["z", "zu", "az"]);
  expect(filterOptions(items, "zu", new Set(["zu"])).map(({ id }) => id)).toEqual(["z", "az"]);
  expect(filterOptions(items, "person 9999").map(({ id }) => id)).toEqual(["p9999"]);

  const partKey = {};
  expect(
    chosenChipsOf(partKey, 1, {
      value: ["ada", "ben"],
      options: [{ id: "ada", says: "Ada Lovelace" }],
    }),
  ).toEqual([
    { id: "ada", says: "Ada Lovelace" },
    { id: "ben", says: "ben" },
  ]);
  expect(
    chosenChipsOf(partKey, 1, {
      value: ["ada", "ben"],
      options: [{ id: "ben", says: "Ben" }],
    }),
  ).toEqual([
    { id: "ada", says: "Ada Lovelace" },
    { id: "ben", says: "Ben" },
  ]);
  expect(chosenChipsOf(partKey, 1, { value: ["ada", "ben"], options: undefined })).toEqual([
    { id: "ada", says: "Ada Lovelace" },
    { id: "ben", says: "Ben" },
  ]);
  expect(chosenLabelOf(partKey, 2, { value: "ada", options: [{ id: "ada", says: "Ada" }] })).toBe(
    "Ada",
  );
  expect(chosenLabelOf(partKey, 2, { value: "ada", options: undefined })).toBe("Ada");
  expect(searchChosenIds({ value: ["b", "a", "b"] })).toEqual(["b", "a"]);
  expect(toggledSearchIds({ value: ["b", "a"] }, "a")).toEqual(["b"]);
  expect(toggledSearchIds({ value: ["b", "a"] }, "c")).toEqual(["b", "a", "c"]);
});

const Invite = drawing({
  Invite: screen.wide(390).high(844)({
    "Who label": text("Who comes along?").for("Who"),
    Who: choice("A name").takes("search"),
    Guests: choice("Names").takes("search").several,
    Plain: choice("Pick"),
    Dialog: column.over("Invite")({
      Inside: choice("Inside").takes("search"),
    }),
  }),
});

it("synthesizes virtualized <Choice>.Options popups after dialogs and skips boards without code", () => {
  const page = prepare(Invite, "Invite", bones);
  const cellNamed = (name: string) => {
    const found = page.cells.find(({ box }) => box.name === name);
    if (!found) {
      throw new Error(`missing ${name}`);
    }
    return found;
  };
  const who = cellNamed("Who");
  const plain = page.cells.find(({ box }) => box.name === "Plain");
  const dialog = cellNamed("Dialog");
  const inside = cellNamed("Inside");
  const optionsAt = who.optionsAt ?? -1;
  expect(optionsAt).toBeGreaterThanOrEqual(0);
  expect(plain?.optionsAt).toBeUndefined();
  expect(optionsAt < dialog.at).toBe(true);
  expect((inside.optionsAt ?? -1) > dialog.at).toBe(true);

  const optedIn = prepare(Invite, "Invite", { ...bones, options: { pad: 8 } });
  expect(optedIn.cells.find(({ box }) => box.name === "Plain")?.optionsAt).toBeDefined();
  const board = prepare(Invite, "Invite", { ...bones, options: { pad: 8 } }, null);
  expect(board.cells.some(({ isOptions }) => isOptions)).toBe(false);

  const popup = page.cells[optionsAt] ?? who;
  const optionList = page.cells[optionsAt + 1] ?? who;
  const status = page.cells[optionsAt + 2] ?? who;
  expect([popup.isOptions, status.isOptionsStatus]).toEqual([true, true]);
  expect(optionList.pitch).toBeGreaterThan(40);

  const phone = optionsRoom(
    popup,
    [
      [
        [12, 378],
        [80, 124],
      ],
    ],
    [
      [0, 390],
      [0, 320],
    ],
  );
  expect([phone.cap, phone.cell.stands?.[0]?.isAfter]).toEqual([182, true]);
  const flipped = optionsRoom(
    popup,
    [
      [
        [12, 378],
        [240, 284],
      ],
    ],
    [
      [0, 390],
      [0, 320],
    ],
  );
  expect([flipped.cap, flipped.cell.stands?.[0]?.isAfter]).toEqual([226, false]);
});

it("keeps search choices enabled when empty and shows custom empty or waiting status words", () => {
  const page = prepare(Invite, "Invite", bones);
  const who = page.cells.find(({ box }) => box.name === "Who") ?? page.cells[0];
  const guests = page.cells.find(({ box }) => box.name === "Guests") ?? page.cells[0];
  if (!who || !guests || who.optionsAt === undefined) {
    throw new Error("missing choice cells");
  }
  const { optionsAt } = who;
  const part = newPart(page);
  const emptyWho = { value: null, options: [], onChoose: () => {}, empty: "Nobody by that name" };
  take(part, {
    Who: openChoiceSample(emptyWho),
    Guests: { value: ["ada"], options: [], onChoose: () => {}, onSearch: () => {}, says: "Names" },
    Plain: { value: null, options: ["One"], onChoose: () => {}, says: "Pick" },
    Dialog: null,
  });
  expect(isOff(who, emptyWho)).toBe(false);
  expect([part.isThere[optionsAt], part.isThere[optionsAt + 1]]).toEqual([true, false]);
  expect([part.isThere[optionsAt + 2], part.words[optionsAt + 2]]).toEqual([
    true,
    "Nobody by that name",
  ]);
  expect(whyBlank(part, guests)).toBeUndefined();

  setLiveChoice(part, who.at, { isOpen: true, query: "be", markedIndex: 0, isWaiting: true });
  take(part, {
    ...(part.values as object),
    Who: { value: null, options: ["Ada"], onChoose: () => {} },
  });
  expect([part.isThere[optionsAt + 1], part.words[optionsAt + 2]]).toEqual([false, "One moment…"]);
});

it("synthesizes page-level <Choice>.Options for search choices inside many rows and memoizes popupStateOf", () => {
  const Roster = drawing({
    Roster: screen({
      Tasks: column({
        Task: row.many({
          Duty: text.rest,
          Assignee: choice("Assign").takes("search"),
        }),
      }),
    }),
  });
  const page = prepare(Roster, "Roster", bones);
  const popup = page.cells.find(({ isOptions }) => isOptions === true);
  const tasksCell = page.cells.find(({ box }) => box.name === "Task");
  const assigneeCell = tasksCell?.rows?.cells.find(({ box }) => box.name === "Assignee");
  if (!popup || !tasksCell?.rows || !assigneeCell) {
    throw new Error("missing row choice cells");
  }
  expect(popup.rowChoice).toEqual([tasksCell.at, assigneeCell.at]);
  expect(assigneeCell.pageOptionsAt).toBe(popup.at);
  expect(assigneeCell.pageListboxId).toBe(page.cells[popup.at + 1]?.id);

  const pagePart = newPart(page);
  const filled = fill(Roster, "Roster", {
    Task: each(["Boats", "Lanterns"], (duty) => ({
      Duty: duty,
      Assignee: {
        value: null,
        options: [
          { id: "ada", says: "Ada" },
          { id: "cleo", says: "Cleo" },
        ],
        onChoose: () => {},
      },
    })),
  });
  take(pagePart, filled.values);
  expect(pagePart.isThere[popup.at]).toBe(false);

  const rowPart = newPart(tasksCell.rows);
  rowPart.number = 1;
  take(rowPart, {
    Duty: "Lanterns",
    Assignee: {
      value: null,
      options: [
        { id: "ada", says: "Ada" },
        { id: "cleo", says: "Cleo" },
      ],
      onChoose: () => {},
    },
  });
  setLiveChoice(rowPart, assigneeCell.at, {
    isOpen: true,
    query: "cl",
    markedIndex: 0,
    isWaiting: false,
  });
  setActiveRowChoice(pagePart, popup.at, { part: rowPart, at: assigneeCell.at });
  take(pagePart, filled.values);
  expect([pagePart.isThere[popup.at], pagePart.isThere[popup.at + 1]]).toEqual([true, true]);

  const first = popupStateOf(rowPart, assigneeCell, rowPart.given[assigneeCell.at]);
  const second = popupStateOf(rowPart, assigneeCell, rowPart.given[assigneeCell.at]);
  expect(second).toBe(first);
  expect(first.items.map(({ id }) => id)).toEqual(["cleo"]);

  rowPart.number = -1;
  expect(activeRowChoiceOf(pagePart, popup.at)).toBeUndefined();
  take(pagePart, filled.values);
  expect([pagePart.isThere[popup.at], pagePart.isThere[popup.at + 1]]).toEqual([false, false]);
});
