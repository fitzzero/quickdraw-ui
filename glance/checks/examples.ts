// Answers that a person would call right or wrong, and whether the marking agrees.
import { questions } from "../ask";
import { load } from "../calls";
import { isRight, numbered } from "../judge";
import type { Found } from "./shared";

interface Example {
  readonly drawing: string;
  /** How the question starts. */
  readonly asks: string;
  readonly right: readonly string[];
  readonly wrong: readonly string[];
}

const EXAMPLES: readonly Example[] = [
  {
    drawing: "03-one-chat",
    asks: "What is Invite?",
    right: [
      ...["f", "F", "f)", "(f)", "f.", "**f**", "f) something to type into"],
      ...["f: something to type into", "something to type into", "Something to type into."],
    ],
    wrong: ["d", "f) something to press", "a field", "e or f", "e", "g) something to type into"],
  },
  {
    drawing: "03-one-chat",
    asks: "What is Home?",
    right: ["e", "e) a way to another place", "a way to another place"],
    wrong: ["a", "a) a way to another place", "a heading"],
  },
  {
    drawing: "03-one-chat",
    asks: "What is Title?",
    right: ["a", "a)", "a heading", "a) a heading", "heading"],
    wrong: ["b", "a) other words to read", "a way to another place", "title"],
  },
  {
    drawing: "08-night-post",
    asks: "What is Skein?",
    right: ["b", "b) a place that keeps data", "a place that keeps data"],
    wrong: ["c", "a place that keeps documents and pictures", "a", "a database"],
  },
  {
    drawing: "03-one-chat",
    asks: "Which box comes directly after Your chats",
    right: [
      ...["New chat, right", "right of it: New chat", "New chat (to the right)", "right, new chat"],
      ...[
        "New chat, to the right of Your chats",
        '"New chat", right.',
        "Chats page.Head.New chat, right",
      ],
      "After Your chats comes New chat, to the right",
    ],
    wrong: [
      ...["New chat", "right", "New chat, below", "Your chats, right", "New chat, right or below"],
      ...["to the right of New chat", "New chat or User, right", "Chat page.New chat, right"],
    ],
  },
  {
    drawing: "03-one-chat",
    asks: "Which box comes directly after Head",
    right: ["List, below", "below: List", "List, below it", "List (underneath)"],
    wrong: ["List, right", "List", "below", "Main, below", "Sidebar, below"],
  },
  {
    drawing: "01-lair",
    asks: "One measure is given for Bar",
    right: [
      "vertical, 64",
      "64, vertical",
      "vertical: 64px",
      "Vertically 64",
      "64 px high",
      "the height, 64",
    ],
    wrong: [
      "horizontal, 64",
      "vertical",
      "64",
      "vertical, 46",
      "horizontal or vertical, 64",
      "vertical, 64 or 46",
    ],
  },
  {
    drawing: "03-one-chat",
    asks: "Two boxes are called Hint",
    right: [
      ...["List, Messages", "Messages, List", "list and messages", '"List", "Messages".'],
      ...["Chats page.Main.List, Chat page.Messages", "the List, the Messages", "List; Messages"],
    ],
    wrong: [
      "List",
      "List, Messages, Main",
      "List, Main",
      "Chat page.List, Messages",
      "Lists, Messages",
    ],
  },
  {
    drawing: "03-one-chat",
    asks: "Which words does the screen show on Draft?",
    right: [
      "Type a message...",
      '"Type a message..."',
      "“Type a message...”",
      "type a message",
      'It says "Type a message..."',
    ],
    wrong: ["Message", "Type your message...", "Draft", "Type a message, Send"],
  },
  {
    drawing: "08-night-post",
    asks: "Count the boxes directly inside Vault",
    right: ["3", "3.", "three", "3 boxes", "**3**"],
    wrong: ["4", "3 or 4", "Parrow, Skein, Cask", "none"],
  },
  {
    drawing: "01-lair",
    asks: "One box or screen doesn't face straight ahead",
    right: ["Map, left", "left: Map", "Map (to the left)"],
    wrong: ["Map, right", "Map", "left", "Lair, left"],
  },
  {
    drawing: "01-lair",
    asks: "How much does Gold measure",
    right: ["12", "12px", "12 px"],
    wrong: ["120", "12 or 120", "thick"],
  },
];

/** The numbers that readers put before their answers. */
const LISTS: readonly string[] = [
  "1: Main\n2: List, below",
  "1. Main\n2. List, below",
  "1) Main\n2) List, below",
  "**1:** Main\n**2:** List, below",
  "Here are the answers:\n\n1: Main\n\n2: List, below\n",
  "1 - Main\n2 - List, below",
];

export function examples(): Found {
  const drawings = load();
  const wrong = EXAMPLES.flatMap(({ drawing, asks, right, wrong: bad }) => {
    const tree = drawings.get(drawing);
    const question = tree && questions(tree).find(({ text }) => text.startsWith(asks));
    if (!question) {
      return [`${drawing} has no question that starts with "${asks}"`];
    }
    return [
      ...right
        .filter((one) => !isRight(question, one))
        .map((one) => `"${one}" is marked wrong: ${asks}`),
      ...bad
        .filter((one) => isRight(question, one))
        .map((one) => `"${one}" is marked right: ${asks}`),
    ];
  });
  const lists = LISTS.filter((list) => {
    const answers = numbered(list, 2);
    return (
      answers.get(1)?.replaceAll("*", "").trim() !== "Main" ||
      !answers.get(2)?.endsWith("List, below")
    );
  });
  const count = EXAMPLES.reduce((sum, one) => sum + one.right.length + one.wrong.length, 0);
  return {
    said: `${count} answers in all sorts of forms, marked as a person would`,
    wrong: [...wrong, ...lists.map((list) => `can't find the answers in ${JSON.stringify(list)}`)],
  };
}
