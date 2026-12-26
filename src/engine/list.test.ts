import { expect, it } from "vitest";
import { drawing, each, row, screen, text } from "#draw/index";
import { take } from "#engine/given";
import { List } from "#engine/list";
import { type Cells, prepare } from "#engine/page";
import { bones } from "#skin/bones";

const Chats = drawing({ Chats: screen({ Chat: row.many({ Name: text }) }) });
const cells = prepare(Chats, "Chats", bones).cells.find(({ rows }) => rows)?.rows as Cells;

interface Chat {
  readonly id: number;
  readonly name: string;
}
const [ada, ben, cleo] = [
  { id: 1, name: "Ada" },
  { id: 2, name: "Ben" },
  { id: 3, name: "Cleo" },
] as const;
const ChatRow = ({ name }: Chat, mark = ""): { Name: string } => ({ Name: name + mark });

/** A list that runs its rows as a page does. Says how many ran each time. */
function listOf(): { list: List; give: (rows?: Parameters<List["give"]>[0]) => number } {
  const list = new List(cells);
  const give = (rows?: Parameters<List["give"]>[0]): number => {
    const old = list.give(rows);
    for (const one of old) {
      take(one, list.valuesOf(one));
    }
    return old.length;
  };
  return { list, give };
}
const says = ({ rows }: List): readonly (string | undefined)[] =>
  rows.map(({ list, words }) => words[list.cells.findIndex(({ box }) => box.name === "Name")]);

it("runs a row only when its item is another one, or what they share", () => {
  const { list, give } = listOf();
  expect(give(each([ada, ben], ChatRow))).toBe(2);
  const { rows } = list;
  // The same items in another list, as a filter makes it.
  expect(give(each([ada, ben], ChatRow))).toBe(0);
  expect(list.rows).toBe(rows);
  const later = { ...ben, name: "Ben, late" };
  expect(give(each([ada, later], ChatRow))).toBe(1);
  expect(says(list)).toEqual(["Ada", "Ben, late"]);
  expect(list.rows).toBe(rows);
  expect(give(each([ada, later], ChatRow, "!"))).toBe(2);
  expect(says(list)).toEqual(["Ada!", "Ben, late!"]);
});

it("keeps the row of an item, wherever that goes", () => {
  const { list, give } = listOf();
  give(each([ada, ben, cleo], ChatRow));
  const [first, second, third] = list.rows;
  expect(give(each([cleo, ada], ChatRow))).toBe(0);
  expect(list.rows).toEqual([third, first]);
  // Ben was gone. He's a new row now.
  expect(give(each([ben, cleo, ada], ChatRow))).toBe(1);
  expect(list.rows[0]).not.toBe(second);
  expect(says(list)).toEqual(["Ben", "Cleo", "Ada"]);
});

it("has no rows while nothing is there, and texts are their own items", () => {
  const { list, give } = listOf();
  give(each(["a", "b"], (name) => ({ Name: name })));
  expect(says(list)).toEqual(["a", "b"]);
  give(each(undefined, ChatRow));
  expect(list.rows).toEqual([]);
  give();
  expect(list.rows).toEqual([]);
});

it("shows two items with the same id all the same", () => {
  const { list, give } = listOf();
  const twin = { ...ben, id: ada.id };
  for (const chats of [
    [ada, twin],
    [ada, twin, cleo],
  ]) {
    give(each(chats, ChatRow));
    expect(says(list)).toEqual(chats.map(({ name }) => name));
    expect(new Set(list.rows).size).toBe(chats.length);
  }
});

it("makes a row anew for a press, so that no function is an old one", () => {
  const { list, give } = listOf();
  const chats = [ada, ben];
  // Every time the page is shown, there's a new function for the rows, which knows today's filter.
  const withFilter = (filter: string): Parameters<List["give"]>[0] =>
    each(chats, ({ name }) => ({ Name: name, onPress: (): string => `${name}, ${filter}` }));
  give(withFilter("old"));
  expect(give(withFilter("new"))).toBe(0);
  const [, second] = list.rows;
  const press = (values: unknown): string => (values as { onPress: () => string }).onPress();
  expect(press(second?.values)).toBe("Ben, old");
  expect(second && press(list.valuesOf(second))).toBe("Ben, new");
});
