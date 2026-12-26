import { expect, it } from "vitest";
import { type Needed, needs } from "#bones/needs";
import {
  box,
  button,
  column,
  drawing,
  field,
  link,
  picture,
  row,
  same,
  screen,
  text,
  title,
} from "#draw/index";

const chats = drawing({
  Chats: screen({
    Title: title("Your chats"),
    New: button("New").to("Ask", "opens"),
    List: column({
      Chat: row.many.to("Phone")({ Name: text, Online: picture.onlyIn("online") }),
      Failed: column.onlyIn("failed")({ Why: text, New: button }),
    }),
    Ask: column.over("Chats")({ Topic: field("Chat title") }),
    Saved: text("Saved").over("Chats"),
    Offline: text("Offline").over("Chats").onlyIn("offline"),
  }),
  Phone: screen({
    Top: same("Chats.New"),
    Rows: same("Chats.List").rest,
    Path: link,
    Space: box,
    Small: same("Splash"),
  }),
  Splash: screen.to("Chats", "after a moment"),
});

/** What a box needs, in one line, with what is inside its object. */
function say({ key, own, states, isMaybe, isOptional, group, inside }: Needed): string {
  const more = [isMaybe ? "maybe" : [], isOptional ? "optional" : []].flat();
  const about = [group ?? [], own, states.map((state) => `is ${state}`), more];
  const all = [about.flat().join(" "), ...inside.map(say)].filter(Boolean);
  return `${key}(${all.join(", ")})`;
}

it("knows what code has to give to each box of a screen", () => {
  expect(needs(chats, "Chats").inside.map(say)).toEqual([
    "New(onPress)",
    "List(is failed)",
    "Chat(rows onPress is online, Name(says))",
    "Why(says maybe)",
    "List.Failed.New(onPress says maybe)",
    "Ask(on top, Topic(value onType))",
    "Saved(on top)",
    "Offline(on top maybe optional)",
  ]);
  expect(needs(chats, "Phone").inside.map(say)).toEqual([
    "Top(part onPress)",
    "Rows(part is failed, Chat(rows onPress is online, Name(says)), Why(says maybe), New(onPress says maybe))",
    "Path(to says)",
    "Small(part onPress)",
  ]);
});

it("tells where a box is and what it is, also when it repeats another one", () => {
  const [top] = needs(chats, "Phone").inside;
  expect(top?.entry.path).toBe("Phone.Top");
  expect(top?.box.kind).toBe("button");
});

it("works it out once a tree, for a screen, a row or a part", () => {
  expect(needs(chats, "Phone")).toBe(needs(chats, "Phone"));
  expect(say(needs(chats, "Chat"))).toBe("Chat(rows onPress is online, Name(says))");
  expect(say(needs(chats, "Chats"))).toMatch(/^Chats\(is offline, /);
  // Nobody presses a whole page.
  expect(say(needs(chats, "Splash"))).toBe("Splash()");
});
