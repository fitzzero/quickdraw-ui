// Answers that a person would call right or wrong, and whether the marking agrees.
import { join } from "node:path";
import { knowsAll, markChange, rightAnswer } from "../answers";
import { questions } from "../ask";
import { callsOf, drawingsOf, load, makePapers } from "../calls";
import { kept as compare } from "../compare";
import { formOf, type FormName } from "../forms";
import { isRight, numbered } from "../judge";
import { random } from "../pick";
import { Store } from "../store";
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
    right: [
      ...["b", "b) a place that keeps data", "a place that keeps data"],
      "b (a guess from the name alone)",
    ],
    wrong: [...["c", "a place that keeps documents and pictures", "a", "a database"], "b (or c)"],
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
    asks: 'Which boxes directly inside Details can be seen in the case called "moderator" and in no',
    right: [
      "Rename, Invite",
      "button Rename, field Invite",
      "the button Rename and the field Invite",
    ],
    wrong: [
      "None",
      "moderator",
      "state moderator",
      "Rename",
      "button, field",
      "Rename, Invite, Title",
    ],
  },
  {
    drawing: "05-admin-service",
    asks: "Which of the boxes directly inside Access stand for any number of their kind?",
    right: ["Service", "each switch Service", "switch Service", "each Service", "toggle Service"],
    wrong: ["None", "Service Access", "Access", "each switch", "switch", "All"],
  },
  {
    drawing: "04-game-page",
    asks: 'Which boxes directly inside Table can be seen in the case called "empty"? Name all, also',
    right: [
      ...["Nobody", "Nobody; none can always be seen", "Nobody, no others"],
      "Nobody; no box is always visible",
    ],
    wrong: ["None", "none can always be seen", "Best", "Nobody, Best", "empty"],
  },
  {
    drawing: "05-admin-service",
    asks: "Which box is Service directly inside of?",
    right: [
      ...["Access", "the Access box", "Details.Access", "box Access"],
      ...["Access (a guess from the name)", "Access (inside Access)"],
    ],
    wrong: [
      ...["Service Access", "Service", "Details", "All"],
      ...["Access (or Details)", "Details (Access is in there)", "Access (All fits as well)"],
    ],
  },
  {
    drawing: "05-admin-service",
    asks: "Admin page gets 100 wider.",
    right: ["Main", "Main fill", "the Main box", "Admin page.Main"],
    wrong: ["row fill", "fill", "Sidebar", "Main, Sidebar", "Sidebar fill"],
  },
  {
    drawing: "05-admin-service",
    asks: "An arrow starts at Entry.",
    right: ["Details", "box Details", "Admin page.Details", "the Details box"],
    wrong: ["Entry", "picked", "title Details in Top", "Delete"],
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
    wrong: ["4", "3 or 4", "3 (4 with the arrows)", "Parrow, Skein, Cask", "none"],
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

// Right answers the way models hand them over. What they put around a drawing has to cost the
// same in every form, or the marking would choose the words and not the readers.

interface Case {
  readonly what: string;
  /** The forms and the drawing it's for. Without them: all. */
  readonly only?: readonly string[];
  readonly make: (text: string) => string;
  /** How much less than everything is left. */
  readonly less: number;
}

/** Two drawings in the forms whose blocks have an end. */
const WITH_ENDS = ["typed", "html"].flatMap((form) => [
  `${form} 08-night-post`,
  `${form} 03-one-chat`,
]);

const CASES: readonly Case[] = [
  { what: "as it should be", make: (text) => text, less: 0 },
  { what: "in a fence", make: (text) => `\`\`\`\n${text}\`\`\``, less: 0 },
  {
    what: "with a sentence around the fence",
    make: (text) => `Here it is:\n\n\`\`\`text\n${text}\`\`\`\n\nI made all changes.`,
    less: 0,
  },
  { what: "in tags", make: (text) => `<drawing>\n${text}</drawing>`, less: 0 },
  {
    what: "in the tags of its program",
    make: (text) => `<system-reminder>\n${text}</system-reminder>\n`,
    less: 0,
  },
  {
    what: "in a fence with tags",
    make: (text) => `\`\`\`html\n<drawing>\n${text}</drawing>\n\`\`\``,
    less: 0,
  },
  { what: "without empty lines", make: (text) => text.replace(/\n\n/g, "\n"), less: 0 },
  { what: "with more empty lines", make: (text) => text.replace(/\n/g, "\n\n"), less: 0 },
  { what: "with spaces at the end", make: (text) => text.replace(/\n/g, "  \n"), less: 0 },
  { what: "after a sentence", make: (text) => `Here is the changed drawing:\n\n${text}`, less: 1 },
  { what: "before a sentence", make: (text) => `${text}\nI made all changes!`, less: 1 },
  {
    what: "with a word that nobody knows",
    only: ["marks 08-night-post", "blocks 08-night-post"],
    make: (text) => text.replace(/^(?:box )?Vault$/m, "$&: bold"),
    less: 1,
  },
  {
    what: "with a word that nobody knows",
    only: ["typed 08-night-post"],
    make: (text) => text.replace("Vault: column({", "Vault: column.bold({"),
    less: 1,
  },
  {
    what: "with a box that holds others",
    only: ["typed 08-night-post"],
    make: (text) => text.replace("Vault: column({", "Vault: box({"),
    less: 1,
  },
  {
    what: "with a list whose line says nothing",
    only: ["typed 08-night-post"],
    make: (text) => text.replace("Vault: column({", '"Va.ult": column({'),
    less: 9,
  },
  {
    what: "without the line that holds everything",
    only: ["typed 08-night-post", "typed 03-one-chat"],
    make: (text) => text.replace("export default drawing({\n", ""),
    less: 1,
  },
  {
    what: "without the import and the export",
    only: ["typed 08-night-post", "typed 03-one-chat"],
    make: (text) => text.replace(/^import.*\n\nexport default /, ""),
    less: 1,
  },
  {
    what: "with a list that has only one of its brackets",
    only: ["typed 08-night-post"],
    make: (text) => text.replace("Vault: column({", "Vault: column{"),
    less: 1,
  },
  {
    what: "with an end that somebody forgot",
    only: WITH_ENDS,
    make: (text) => text.replace(/^ *(?:\}\),|<\/div>)\n/m, ""),
    less: 1,
  },
  {
    what: "with an end too many",
    only: WITH_ENDS,
    make: (text) => text.replace(/^ *(?:\}\),|<\/div>)\n/m, "$&$&"),
    less: 1,
  },
  {
    what: "without the last line",
    only: ["typed 08-night-post", "typed 03-one-chat", "html 03-one-chat"],
    make: (text) => text.replace(/\n.*\n$/, "\n"),
    less: 1,
  },
  {
    what: "with a list whose line says nothing",
    only: ["marks 08-night-post", "blocks 08-night-post"],
    make: (text) => text.replace(/^(?:box )?Vault$/m, "Va.ult"),
    // The box, three inside it, and the five arrows that end at one of them.
    less: 9,
  },
];

/** Spoils a text a little, somewhere: a piece is gone, there twice, or in another place. */
function spoil(text: string, next01: () => number): string {
  const at = (length: number): number => Math.floor(next01() * length);
  const rows = text.split("\n");
  const [from, to, size] = [at(rows.length), at(rows.length), 1 + at(4)];
  const piece = rows.slice(from, from + size);
  const letter = at(text.length);
  const ways = [
    (): string => [...rows.slice(0, from), ...rows.slice(from + size)].join("\n"),
    (): string => [...rows.slice(0, to), ...piece, ...rows.slice(to)].join("\n"),
    (): string => rows.map((row, index) => (index === from ? `  ${row}` : row)).join("\n"),
    (): string => rows.map((row, index) => (index === from ? row.trimStart() : row)).join("\n"),
    (): string => text.slice(0, letter) + text.slice(letter + size),
    (): string =>
      text.slice(0, letter) + [":", '"', ",", " -> ", "<", "."][at(6)] + text.slice(letter),
    (): string => text.slice(0, letter),
  ];
  return ways[at(ways.length)]?.() ?? text;
}

/** Whatever somebody gives back, the marking comes to a number and never stops. */
export function spoiled(): Found {
  const [papers, drawings, next01] = [makePapers("1"), drawingsOf("1"), random(3)];
  let [count, less] = [0, 0];
  const calls = callsOf("1", papers, { size: "large", sees: true });
  const wrong = calls
    .filter(({ task }) => task === "change")
    .flatMap((call) => {
      const [drawing, paper] = [drawings.get(call.drawing), papers.get(call.drawing)];
      if (!drawing || !paper) {
        return [];
      }
      const right = rightAnswer(call, drawing, paper);
      return Array.from({ length: 40 }, () => {
        const text = Array.from({ length: 1 + Math.floor(next01() * 4) }).reduce<string>(
          (now) => spoil(now, next01),
          right,
        );
        count += 1;
        try {
          const { done, kept } = markChange(call, drawing, paper, text);
          const fits = done.same <= done.of && kept.same <= kept.of && kept.of > 0;
          less += kept.same < kept.of || done.same < done.of ? 1 : 0;
          return fits ? "" : `${call.form} ${call.drawing}: ${kept.same} of ${kept.of} left`;
        } catch (error) {
          return `${call.form} ${call.drawing}: ${String(error)}`;
        }
      }).filter(Boolean);
    });
  return {
    said: `${count} spoiled answers, each marked with a number, ${less} of them with less than everything`,
    wrong: [...wrong, ...(less > count / 2 ? [] : [`only ${less} of them lose anything`])],
  };
}

/** Every right answer of the first round's changing calls, handed over in all these ways. */
export function messy(): Found {
  // The paper that was really asked. So this also shows that its answers can still be marked.
  const asked = new Store(join(import.meta.dirname, ".."), "1").papers();
  const [papers, drawings] = [asked ?? makePapers("1"), drawingsOf("1")];
  let count = 0;
  const wrong = callsOf("1", papers, { size: "large", sees: true })
    .filter(({ task }) => task === "change")
    .flatMap((call) => {
      const [drawing, paper] = [drawings.get(call.drawing), papers.get(call.drawing)];
      if (!drawing || !paper) {
        return [];
      }
      const right = rightAnswer(call, drawing, paper);
      const old = markChange(call, drawing, paper, formOf(call.form).write(drawing));
      const same = old.done.same === 0 && old.kept.same === old.kept.of;
      const where = `${call.form} ${call.drawing}`;
      return [
        ...(same ? [] : [`${where}: the unchanged text isn't just that`]),
        ...CASES.filter(({ only }) => !only || only.includes(where)).flatMap(
          ({ what, make, less }) => {
            count += 1;
            const { done, kept } = markChange(call, drawing, paper, make(right));
            return done.same === done.of && kept.of - kept.same === less
              ? []
              : [
                  `${where} ${what}: ${done.same} of ${done.of} done, ${kept.same} of ${kept.of} left`,
                ];
          },
        ),
      ];
    });
  return {
    said: `${count} right answers with something around them, marked alike in every form`,
    wrong,
  };
}

/** How many boxes and arrows a forgotten line costs, every line of every drawing in turn. */
function price(form: FormName): number {
  const { read, write } = formOf(form);
  const costs = [...drawingsOf("1").values()].flatMap((drawing) => {
    const rows = write(drawing)
      .split("\n")
      .filter((row) => row.trim() !== "");
    const all = read?.(rows.join("\n"));
    return rows.map((_, at) => {
      const left = read?.(rows.filter((__, index) => index !== at).join("\n"));
      if (!all || !left) {
        return 0;
      }
      const { same, of } = compare(all, all, left, new Set());
      return of - same;
    });
  });
  return costs.reduce((sum, cost) => sum + cost, 0) / costs.length;
}

/** A slip has to cost the same in every form that somebody writes in. */
export function forgotten(): Found {
  const names = ["marks", "blocks", "typed", "html"] as const;
  const prices = names.map((form) => [form, price(form)] as const);
  const [marks] = prices.map(([, cost]) => cost);
  return {
    said: `a forgotten line costs ${prices.map(([form, cost]) => `${cost.toFixed(1)} in ${form}`).join(", ")}`,
    wrong: prices
      .filter(([, cost]) => Math.abs(cost - (marks ?? 0)) > 0.5)
      .map(([form, cost]) => `${cost.toFixed(1)} boxes and arrows are gone in ${form}`),
  };
}

/** The questions of a round are saved. Whoever changes one in the code has to save new ones. */
export function savedPapers(): Found {
  const home = join(import.meta.dirname, "..");
  const saved = (["1", "2"] as const).flatMap((round) => {
    const papers = new Store(home, round).papers();
    return [...(papers ?? [])].map(([name, paper]) => ({ round, name, paper }));
  });
  const drawings = load();
  return {
    said: `${saved.length} saved papers whose answers can still be marked`,
    wrong: saved
      .filter(({ name, paper }) => {
        const drawing = drawings.get(name);
        return !drawing || !knowsAll(paper, drawing);
      })
      .map(({ round, name }) => `results/${round}/asked.json asks something else about ${name}`),
  };
}
