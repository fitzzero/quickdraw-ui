// Why nobody else can change a box right now.
import { expect, it } from "vitest";
import { whyDrawnIn, whyHeld } from "#board/held";

const ADA = { name: "Ada" };
it("says who types in it or carries it, also when it's in there or around that", () => {
  const types = { box: "Home.Card.Who", does: "types" } as const;
  for (const path of ["Home.Card.Who", "Home.Card", "Home"]) {
    expect(whyHeld(ADA, types, path)).toBe("Ada is typing in Who right now");
  }
  expect(whyHeld(ADA, { box: "Home.Card", does: "carries" }, "Home.Card.Who")).toBe(
    "Ada is carrying Card right now",
  );
  expect(whyHeld(ADA, types, "Home.Other")).toBeUndefined();
  // Nobody is kept from anything by what somebody only looks at.
  expect(whyHeld(ADA, { box: "Home.Card" }, "Home.Card")).toBeUndefined();
});
it("says who is drawing in it", () => {
  const rect = { x: 100, y: 100, wide: 200, high: 50 };
  expect(whyDrawnIn(ADA, { draft: [280, 120, 40, 40] }, rect)).toBe(
    "Ada is drawing there right now",
  );
  expect(whyDrawnIn(ADA, { draft: [300, 150, 40, 40] }, rect)).toBeUndefined();
  expect(whyDrawnIn(ADA, {}, rect)).toBeUndefined();
  expect(whyDrawnIn(ADA, { draft: [280, 120, 40, 40] }, undefined)).toBeUndefined();
});
