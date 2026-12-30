import { expect, it } from "vitest";
import { wayOf } from "#web/pages/address";
import { nowAhead } from "#web/pages/ahead";

it("before anybody has opened a page, each word of its address is its own name", () => {
  const way = wayOf("/dish/[id]/[board-id]?picture&from", undefined);
  expect(nowAhead(way, { me: "Ada" })).toEqual({
    ...{ me: "Ada", id: "[id]", "board-id": "[board-id]" },
    ...{ picture: undefined, from: undefined },
    // As `app.to` writes it, because a page compares the two.
    here: { path: "/dish/%5Bid%5D/%5Bboard-id%5D", from: undefined, wide: 0, goingTo: undefined },
  });
  expect(nowAhead(wayOf("/", undefined), {}, 900)).toEqual({
    here: { path: "/", from: undefined, wide: 900, goingTo: undefined },
  });
});
