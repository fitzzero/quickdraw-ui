// Which words for states look different for a moment.
import { expect, it } from "vitest";
import { widths } from "#board/fixture";
import { bones } from "#skin/bones";
import { surfaceWith } from "#web/board/fixture";
import { markStates } from "#web/board/mark-states";
import type { Over } from "#web/board/over";
import type { News, Surface } from "#web/board/surface";

/** The boxes at whose corners a word is lit, and the words that are lit beside the name of the page. */
function lit(surface: Surface): readonly string[] {
  const all: string[] = [];
  const over: Partial<Over> = {
    tint: { hand: 1, raised: 2 } as Over["tint"],
    wideOf: (words, letters) => widths(words, letters),
    light: (_, { box }, { to }) => all.push(`${box.name}: ${to}`),
    patch: () => undefined,
    words: (says) => all.push(says),
  };
  markStates(() => over as Over, surface, bones.words);
  return all;
}
const news = (path: string, to: string): News => ({ path, to, color: 7, share: 1 });

it("lights up the word below the mouse and those for something new, at the box or beside the page", () => {
  const surface = surfaceWith(`Page: screen, 1280 x 800
  List: rest
    Row: 60 high, only in filled
    Hint: text, only in empty
  Me: link, only in empty
  You: link, only in signed in
`);
  expect(lit(surface)).toEqual([]);
  surface.news = () => [news("Page.List", "empty"), news("Page", "empty")];
  expect(lit(surface)).toEqual(["List: empty", "empty"]);
  surface.news = () => [];
  surface.hover(undefined, "Page", { path: "Page.List", to: "empty" });
  expect(lit(surface)).toEqual(["List: empty"]);
  // After the press it's the one that's shown, and that needs no light. Another press on it does nothing.
  surface.choose("Page.List", "empty");
  expect(lit(surface)).toEqual([]);
  surface.hover(undefined, "Page", { path: "Page.List", to: "empty", isShown: true });
  expect(lit(surface)).toEqual([]);
  surface.hover(undefined, "Page", { path: "Page.List", to: "filled" });
  expect(lit(surface)).toEqual(["List: filled"]);
  // The word goes along with its box. When that's gone, nothing is lit, also not another word of the same name.
  surface.make([{ do: "rename", box: "Page.List", name: "Chats" }]);
  expect(lit(surface)).toEqual(["Chats: filled"]);
  surface.news = () => [news("Page.Chats", "empty")];
  surface.make([{ do: "remove", box: "Page.Chats" }]);
  expect(lit(surface)).toEqual([]);
});
