// All of this runs in Node. So a build can ask an app the same, before any browser has seen it.
import { expect, it } from "vitest";
import { drawing, fill, screen, text, title } from "@fitzzero/quickdraw-ui/draw";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { write } from "@fitzzero/quickdraw-ui/twin";
import { type Page, pages } from "@fitzzero/quickdraw-ui/web/pages";
import { codeOf, type Entry } from "#web/pages/code";
import { visitOf } from "#web/pages/visit";

interface Shop {
  readonly me: string | undefined;
}
const Drawing = drawing({
  Dish: screen({ Name: title("Soup").example, Who: text("Ada").example }),
  "Dish phone": screen({ Name: title("Soup").example }),
});
const dish: Page<Shop, "/dish/[id]?view", { name: string }> = {
  tab: ({ name }) => name,
  start: ({ id }) => ({ name: `Dish ${id}` }),
  show: ({ name, me = "", here: { wide } }) =>
    wide
      ? fill(Drawing, "Dish", { Name: name, Who: me })
      : fill(Drawing, "Dish phone", { Name: name }),
};
const start = (): Shop => ({ me: undefined });
const app = pages(
  { "/dish/[id]?view": () => Promise.resolve({ default: dish }) },
  { nowhere: dish as Page<Shop>, skin: bones, start },
);

it("writes the addresses of its pages", () => {
  expect(app.to("/dish/[id]", { id: "a/b" })).toBe("/dish/a%2Fb");
  expect(app.to("/dish/[id]", { id: 2, view: "list" })).toBe("/dish/2?view=list");
});
it("waits with everything else until somebody calls play", () => {
  app.go("/dish/[id]", { id: 2 });
  app.reload();
  app.set(() => ({ me: "Ada" }));
});
it("whoever wants to lead somebody elsewhere while the app only begins hears that it's too early", () => {
  let lead = (): unknown => undefined;
  const early = pages(
    { "/dish/[id]": dish as Page<Shop, "/dish/[id]"> },
    {
      ...{ nowhere: dish as Page<Shop>, skin: bones },
      start: () => {
        lead();
        return start();
      },
    },
  );
  for (const one of [
    () => early.go("/dish/[id]", { id: 2 }),
    () => early.replace("/dish/[id]", { id: 2 }),
    () => early.back(),
  ]) {
    lead = one;
    // What they share begins with the first one who changes something there.
    expect(() => early.set(() => ({ me: "Ada" }))).toThrow("Too early");
  }
});
it("a page says what it shows at first, for each window, and that is HTML then", async () => {
  const page = await codeOf((() => Promise.resolve({ default: dish })) as unknown as Entry);
  const heard = { changed: () => undefined, step: () => undefined };
  const bodies = [0, 900].map((wide) => {
    const here = { path: "/dish/[id]", from: undefined, wide, goingTo: undefined };
    const visit = visitOf(page, { ...start(), here, id: "[id]" }, heard);
    const [seen, filled] = visit.look();
    expect(seen.tab()).toBe("Dish [id]");
    return write(filled, bones).body;
  });
  expect(bodies.map((body) => body.includes("Dish [id]"))).toEqual([true, true]);
  expect(bodies[0]).not.toBe(bodies[1]);
});
