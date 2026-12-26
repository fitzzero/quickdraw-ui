import { expect, it } from "vitest";
import {
  button,
  column,
  drawing,
  each,
  field,
  fill,
  type Fill,
  type Filled,
  picture,
  row,
  type Rows,
  same,
  screen,
  text,
} from "#draw/index";

const Chats = drawing({
  Chats: screen({
    New: button("New").to("Ask", "opens"),
    List: column({
      Chat: row.many({ Name: text, Online: picture.onlyIn("online"), Drop: button }),
      Hint: text("No chats yet.").onlyIn("empty"),
    }),
    Draft: field("Write a message"),
    Ask: column.over("Chats")({ Topic: field }),
  }),
  Phone: screen({ Bar: same("Ask") }),
});
interface Chat {
  readonly id: string;
  readonly name: string;
}
const go = (): void => undefined;
const typing = { value: "", onType: go };

/** The page as an app writes it. */
const page = (
  chats: readonly Chat[],
  { newSays = "New", topicSays = "Chat title", dropSays = "Drop" } = {},
): Filled =>
  fill(Chats, "Chats", {
    New: { onPress: go, says: newSays },
    List: chats.length === 0 ? "empty" : null,
    Chat: each(chats, ChatRow, dropSays),
    Draft: typing,
    Ask: { Topic: { ...typing, says: topicSays }, onClose: go },
  });
const ChatRow = ({ id, name }: Chat, says: string): Fill<typeof Chats, "Chat"> => ({
  Name: name,
  is: id === "ada" ? "online" : null,
  Drop: { onPress: go, says },
});

it("joins a screen with its values, and a row is made from its item", () => {
  const ada: Chat = { id: "ada", name: "" };
  const { drawing: tree, screen: name, values } = page([ada]);
  expect(tree).toBe(Chats);
  expect(name).toBe("Chats");
  const { Chat: rows, ...others } = values as { Chat: Rows<unknown> };
  expect(others).toEqual({
    New: { onPress: go, says: "New" },
    List: null,
    Draft: typing,
    Ask: { Topic: { ...typing, says: "Chat title" }, onClose: go },
  });
  expect(rows.items).toEqual([ada]);
  expect(rows.row(ada as never, rows.shared as never)).toEqual({
    Name: "",
    is: "online",
    Drop: { onPress: go, says: "Drop" },
  });
});

it("refuses empty words where somebody has to hear what a thing is", () => {
  const needsWords = (kind: string): string =>
    `a ${kind} needs words, because not everybody can see it`;
  expect(() => page([], { newSays: "" })).toThrow(`Chats.New: ${needsWords("button")}`);
  expect(() => page([], { topicSays: " " })).toThrow(`Chats.Ask.Topic: ${needsWords("field")}`);
  expect(() => fill(Chats, "Phone", { Bar: { Topic: { ...typing, says: "" } } })).toThrow(
    `Chats.Ask.Topic: ${needsWords("field")}`,
  );
  // A row says so when the engine makes it.
  const { Chat: rows } = page([], { dropSays: "" }).values as { Chat: Rows<unknown> };
  expect(() => rows.row({ id: "ben", name: "Ben" } as never, rows.shared as never)).toThrow(
    `Chats.List.Chat.Drop: ${needsWords("button")}`,
  );
});
