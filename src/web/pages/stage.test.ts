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

it("a mistake in a look throws at first and keeps the last one until something changes", () => {
  const here = { path: "/", from: undefined, wide: 0, goingTo: undefined };
  let shared: Values = { broken: false, here };
  const looks = looksWith(
    ({ broken }: Values) => {
      if (broken) {
        throw new Error("Do it on a press, or in `follow`");
      }
      return bones;
    },
    () => shared,
  );
  const heard = { changed: () => undefined, step: () => undefined };
  const home: Loose = {
    tab: "",
    show: () => {
      throw new Error("Nobody looks at it");
    },
  };
  const visit = visitOf(home, shared, heard);
  expect(looks.of(visit)).toBe(bones);

  const earlySkin: Loose = {
    ...home,
    skin: () => {
      throw new Error("Do it on a press, or in `follow`");
    },
  };
  const badVisit = visitOf(earlySkin, shared, heard);
  expect(() => looks.of(badVisit)).toThrow("Do it on a press, or in `follow`");
  expect(looks.of(badVisit)).toBe(bones);

  shared = { ...shared, broken: true };
  visit.hear(shared);
  expect(() => looks.of(visit)).toThrow("Do it on a press, or in `follow`");
  expect(looks.of(visit)).toBe(bones);
});
