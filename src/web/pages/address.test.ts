import { expect, it } from "vitest";
import { inSite, pathWith, searchWith, wayOf, waysOf, wordsIn } from "#web/pages/address";

const at = (address: string): URL => new URL(address, "https://dinner.test");
/** The words of the first way that fits, with that way. */
function found(ways: ReturnType<typeof waysOf>, address: string): unknown {
  const way = ways.find((one) => wordsIn(one, at(address)));
  return way && [way.entry, wordsIn(way, at(address))];
}

it("finds the page of an address, whatever stands in the table first", () => {
  const ways = waysOf({
    ...{ "/dish/[id]": "dish", "/": "all", "/dish/new": "new", "/dish/[id]/edit": "edit" },
    ...{ "/week?at&view": "week", "/[who]": "somebody", "/über": "about" },
  });
  expect(found(ways, "/")).toEqual(["all", {}]);
  expect(found(ways, "/dish/new")).toEqual(["new", {}]);
  expect(found(ways, "/dish/12")).toEqual(["dish", { id: "12" }]);
  expect(found(ways, "https://dinner.test//dish/12/")).toEqual(["dish", { id: "12" }]);
  expect(found(ways, "/dish/12/edit?from=mail#top")).toEqual(["edit", { id: "12" }]);
  expect(found(ways, "/week?view=list&mail")).toEqual(["week", { at: undefined, view: "list" }]);
  // A browser writes that one with signs of its own.
  expect(found(ways, "/über")).toEqual(["about", {}]);
  expect(found(ways, "/Week")).toEqual(["somebody", { who: "Week" }]);
  for (const none of ["/dish/12/show", "/weeks/2", "/dish/12/edit/now"]) {
    expect(found(ways, none)).toBeUndefined();
  }
});
it("whatever somebody writes into an address comes back out of it", () => {
  const way = wayOf("/dish/[id]?find", "dish");
  for (const word of ["Soup", "a/b", "50 % & more", "ä?#", "2026-12-29", "x+y=z", "[id]", ".."]) {
    const words = { id: word, find: word };
    const address = at(pathWith(way, words) + searchWith(way, words));
    // A browser takes ".." for the folder above, however it's written.
    const id = word === ".." ? undefined : word;
    expect(wordsIn(way, address)).toEqual(id && { id, find: word });
  }
  expect(wordsIn(way, at("/dish/50%"))).toEqual({ id: "50%", find: undefined });
});
it("nobody gets to another site by a word that is empty, or by an address that has one", () => {
  const way = wayOf("/[list]/[id]", "dish");
  expect(at(pathWith(way, { list: "", id: "elsewhere.test" })).host).toBe("dinner.test");
  const { pathname } = new URL("https://dinner.test///elsewhere.test/2");
  expect(at(pathname).host).toBe("elsewhere.test");
  expect(at(inSite(pathname)).href).toBe("https://dinner.test/elsewhere.test/2");
});
it("half an emoji, as in a name that somebody has cut, costs nobody the page", () => {
  const way = wayOf("/dish/[id]?find", "dish");
  const words = { id: "Soup 🍜".slice(0, -1), find: "🍜".slice(0, 1) };
  const address = at(pathWith(way, words) + searchWith(way, words));
  expect(wordsIn(way, address)).toEqual({ id: "Soup \ufffd", find: "\ufffd" });
  const whole = { id: "Soup 🍜", find: "🍜" };
  expect(wordsIn(way, at(pathWith(way, whole) + searchWith(way, whole)))).toEqual(whole);
});
it("an address stays easy to read, and says nothing about what nobody has chosen", () => {
  const way = wayOf("/week?at&view&late", "week");
  const words = { at: "10:30,12:00", view: undefined, late: "" };
  expect(searchWith(way, words)).toBe("?at=10:30,12:00&late");
  expect(searchWith(way, {})).toBe("");
  // Somebody else has written that, such as whoever sent the mail with this link.
  expect(searchWith(way, { at: "2" }, "?from=mail&at=1&view=list")).toBe("?from=mail&at=2");
});
it("nobody writes an address in another way that says the same already", () => {
  const theirs = "?find=a%20b&token=a/b=&empty=";
  expect(searchWith(wayOf("/", "all"), {}, theirs)).toBe(theirs);
  expect(searchWith(wayOf("/?find", "all"), { find: "a b" }, theirs)).toBe(theirs);
});
