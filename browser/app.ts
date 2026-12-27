// The drawing of a whole app, as somebody lays it out on a board: thirty pages in six rows, those for a desk and
// for a phone beside each other, and at the left of each row what it's about. Those words have room there with the
// widest letters that a machine has. Otherwise the first page of a row would lie further down on that one.
import { readFileSync } from "node:fs";
import type { Beside } from "./board";

const TEXT = readFileSync(new URL("../src/board/app.txt", import.meta.url), "utf8");
export const ROWS: readonly (readonly [says: string, pages: readonly string[]])[] = [
  [
    "1 The way in\nLanding, and signing in",
    [
      ...["Landing", "Landing phone", "Sign in", "Sign in phone", "Signing in", "Signing in phone"],
      ...["Sign in required", "Sign in required phone", "Not found", "Not found phone"],
    ],
  ],
  [
    "2 Chats\nAll of mine, and one of them",
    ["Your chats", "Your chats phone", "One chat", "One chat phone"],
  ],
  ["3 Me\nWhat others see of me", ["Profile", "Profile phone", "Account", "Account phone"]],
  [
    "4 The game\nHere and in Discord",
    ["Game", "Game phone", "High scores", "High scores phone", "Discord", "Discord phone"],
  ],
  [
    "5 For admins\nWhat runs, and how it is",
    ["Services", "Services phone", "One service", "One service phone"],
  ],
  ["6 Behind it\nThe back end", ["Back end", "Ada sends a message"]],
];
/** So wide are the two that no screen shows. */
const WIDE: Readonly<Record<string, number>> = { "Back end": 1500, "Ada sends a message": 620 };

export function appInRows(): { readonly text: string; readonly beside: Beside } {
  const places: Record<string, readonly [number, number]> = {};
  const notes = ROWS.map(([says, pages], row) => {
    let x = 0;
    for (const name of pages) {
      const isPhone = name.endsWith("phone");
      places[name] = [x, row * 1102];
      x += (WIDE[name] ?? (isPhone ? 390 : 1280)) + (isPhone || WIDE[name] ? 220 : 60);
    }
    return { id: `row${row}`, says, at: [-480, row * 1102] as const };
  });
  return { text: TEXT, beside: { places, notes } };
}
