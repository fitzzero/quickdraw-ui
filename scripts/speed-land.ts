// How long it takes to find a place for a box, on a page with 60 of them and on a board with 48 such
// pages. Run it by hand, while nothing else runs: node scripts/speed-land.ts
import type { Box, Tree } from "#bones/tree";
import { stirIn } from "#board/cost";
import { MEANS } from "#board/fixture";
import { land } from "#board/land";
import { type Laid, layPage } from "#board/lay";
import { redraw } from "#board/redraw";
import { Dice } from "#board/robot";

const text = (name: string, words: string): Box => ({ name, kind: "text", words });
const card = (k: number): Box => ({
  ...{ name: `Card ${k}`, row: true },
  inside: [
    { name: `Face ${k}`, kind: "picture", wide: 40, high: 40 },
    {
      ...{ name: `Words ${k}`, rest: true },
      inside: [
        text(`Who ${k}`, "Somebody you know"),
        text(`What ${k}`, "See you at the harbour, bring a jacket and the blue box"),
      ],
    },
    { name: `Side ${k}`, inside: [text(`When ${k}`, "12:40"), text(`Many ${k}`, "3")] },
  ],
});
const PAGE: Box = {
  ...{ name: "Page", kind: "screen", wide: 390, high: 844 },
  inside: [
    {
      ...{ name: "Head", row: true, high: 56 },
      inside: [
        { name: "Title", kind: "title", rest: true },
        { name: "New", kind: "button" },
      ],
    },
    { name: "List", rest: true, inside: [0, 1, 2, 3, 4, 5].map(card) },
    {
      ...{ name: "Bar", row: true, high: 56, at: "bottom" },
      inside: ["Chats", "Calls", "People", "Places", "Music", "Notes", "You"].map((name) => ({
        name,
        kind: "link",
      })),
    },
  ],
};
const board = (page: Box): Tree => ({
  boxes: [page, ...Array.from({ length: 47 }, (_, k) => ({ ...page, name: `Page ${k}` }))],
  arrows: [],
});

const at = (list: readonly number[], part: number): string =>
  `${([...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * part)] ?? 0).toFixed(2)} ms`;
/** Does something often enough that the machine knows it well, and then takes the time. */
function take(run: () => void): readonly number[] {
  const once = (): number => {
    const start = performance.now();
    run();
    return performance.now() - start;
  };
  for (let k = 0; k < 500; k++) {
    once();
  }
  return Array.from({ length: 1500 }, once);
}

const laid: Laid = layPage(board(PAGE), "Page", MEANS);
const dice = new Dice(5);
const tries: number[] = [];
const searches = take(() => {
  const from = [dice.from(0, 360), dice.from(0, 860)] as const;
  const to = [from[0] + dice.from(20, 350), from[1] + dice.from(16, 316)] as const;
  tries.push(land(laid, { from, to, slack: 10 }).length);
});
const drawn = { x: 12, y: 400, wide: 366, high: 60 };
const sixty = take(() => {
  for (let k = 0; k < 60; k++) {
    const box = { name: "Box", high: 40 + k };
    const tree = redraw(laid.tree, [{ do: "add", into: "Page.List", box }]);
    stirIn(laid, layPage(tree, "Page", MEANS), drawn, (name) => name === "Box");
  }
});
console.log(`${laid.page.cells.length - 1} boxes on the page`);
console.log(`a hand anywhere: ${at(searches, 0.5)}, the slowest 5% ${at(searches, 0.95)}`);
console.log(`it tries ${Math.max(...tries)} places at most`);
console.log(`60 places: ${at(sixty, 0.5)}, the slowest 5% ${at(sixty, 0.95)}. The limit is 4 ms`);
