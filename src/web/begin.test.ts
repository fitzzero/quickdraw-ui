import { afterEach, expect, it, vi } from "vitest";
import { drawing, fill, screen, text } from "#draw/index";
import type { Setter } from "#engine/screen";
import { begin } from "#web/begin";

const Card = drawing({ Card: screen({ Name: text }) });
interface State {
  readonly person: { readonly name: string } | null;
}

afterEach(() => vi.unstubAllGlobals());

it("goes on with the last page when an app's own show fails, and shows the next state again", () => {
  const reported: unknown[] = [];
  vi.stubGlobal("reportError", (error: unknown) => reported.push(error));
  let set: Setter<State> = () => undefined;
  const { show } = begin<State>({
    start: () => ({ person: { name: "Ada" } }),
    follow: (setter) => {
      set = setter;
      return () => undefined;
    },
    show: ({ person }) => {
      if (!person) {
        throw new Error("Nobody is there");
      }
      return fill(Card, "Card", { Name: person.name });
    },
  })(() => undefined);
  const first = show();
  expect(first.values).toMatchObject({ Name: "Ada" });
  set(() => ({ person: null }));
  expect(show()).toBe(first);
  expect(reported).toEqual([new Error("Nobody is there")]);
  set(() => ({ person: { name: "Ben" } }));
  expect(show().values).toMatchObject({ Name: "Ben" });
  expect(reported).toHaveLength(1);
});

it("says at once when an app can't even begin", () => {
  const { show } = begin<State>({
    start: () => ({ person: null }),
    show: () => {
      throw new Error("Nobody is there");
    },
  })(() => undefined);
  expect(show).toThrow("Nobody is there");
});
