import { expect, it } from "vitest";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import type { Values } from "#web/pages/address";
import { looksWith } from "#web/pages/stage";
import { type Loose, visitOf } from "#web/pages/visit";

it("a look is only asked for again when something that all pages share is another one", () => {
  const asked: Values[] = [];
  /** An app can make a new one each time, and take all that there is for it. */
  const skin = ({ ...all }: Values): typeof bones => {
    asked.push(all);
    return { ...bones };
  };
  const here = { path: "/", from: undefined, wide: 0, goingTo: undefined };
  let shared: Values = { isNight: false, here };
  const looks = looksWith(skin, () => shared);
  const page: Loose = {
    tab: "",
    start: () => ({ draft: "" }),
    show: () => {
      throw new Error("Nobody looks at it");
    },
  };
  const heard = { changed: () => undefined, step: () => undefined };
  const visit = visitOf(page, { ...shared, find: undefined }, heard);
  const first = looks.of(visit);
  // What somebody types is only on this page, also when it stands in the address.
  visit.hear({ find: "Soup", draft: "Dear" });
  expect(looks.of(visit)).toBe(first);
  shared = { ...shared, isNight: true };
  visit.hear(shared);
  expect(looks.of(visit)).not.toBe(first);
  expect(asked).toEqual([{ isNight: false, here }, shared]);
});
