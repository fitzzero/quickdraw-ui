import { expect, it } from "vitest";
import { button, column, drawing, each, fill, type Fill, row, screen, text } from "#draw/index";

const Chats = drawing({
  Chats: screen({
    New: button("New").to("Ask", "opens"),
    List: column({ Chat: row.many({ Name: text, Drop: button }) }),
    Ask: column.over("Chats")({ Hint: text }),
  }),
});
interface Chat {
  readonly id: string;
  readonly name: string;
}

it("hands on the very same values, rows and functions, so the engine sees what is new", () => {
  const go = (): void => undefined;
  const chats: readonly Chat[] = [{ id: "ada", name: "Ada" }];
  const shared = { drop: "Drop" };
  const ChatRow = (chat: Chat, { drop }: typeof shared): Fill<typeof Chats, "Chat"> => ({
    Name: chat.name,
    Drop: { onPress: go, says: drop },
  });

  const rows = each(chats, ChatRow, shared);
  expect(rows.items).toBe(chats);
  expect(rows.row).toBe(ChatRow);
  expect(rows.shared).toBe(shared);

  const values = { New: go, Chat: rows, Ask: { Hint: "", onClose: go } };
  const filled = fill(Chats, "Chats", values);
  expect(filled.drawing).toBe(Chats);
  expect(filled.screen).toBe("Chats");
  expect(filled.values).toBe(values);
  expect(values).toEqual({ New: go, Chat: rows, Ask: { Hint: "", onClose: go } });
});
