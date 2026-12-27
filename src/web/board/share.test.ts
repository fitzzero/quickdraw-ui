import { expect, it } from "vitest";
import { share } from "#web/board/share";

/** The buttons of a phone: signs without words. */
const PHONE = { name: 92, least: 44, more: 44 };
const sum = (widths: readonly number[]): number => widths.reduce((all, one) => all + one, 0);

it("makes the name narrower first, and then the last ones go behind More", () => {
  const others = [44, 44, 44, 44];
  expect(share(300, { ...PHONE, others })).toEqual({ count: 5, name: 92 });
  expect(share(230, { ...PHONE, others })).toEqual({ count: 5, name: 54 });
  // Without room for all of them, "More" needs some as well. So two of them go at once.
  expect(share(219, { ...PHONE, others })).toEqual({ count: 3, name: 87 });
  expect(share(140, { ...PHONE, others })).toEqual({ count: 2, name: 52 });
  // Only the name can't go. It's how one knows what is selected.
  expect(share(60, { ...PHONE, others })).toEqual({ count: 1, name: 44 });
});

it("keeps room for More when something always stands behind it", () => {
  const others = [44, 44, 44, 44];
  expect(share(400, { ...PHONE, others, hasMore: true })).toEqual({ count: 5, name: 92 });
  expect(share(300, { ...PHONE, others, hasMore: true })).toEqual({ count: 5, name: 80 });
  expect(share(250, { ...PHONE, others, hasMore: true })).toEqual({ count: 4, name: 74 });
});

it("never takes more than there is, and leaves out as few as it can, however many there are", () => {
  const [name, least, more] = [164, 92, 80];
  const wrong: string[] = [];
  for (const many of [0, 1, 2, 5, 9, 30]) {
    const others = Array.from({ length: many }, (_, k) => 44 + ((k * 37) % 90));
    for (let room = least + more; room < name + sum(others) + 200; room += 7) {
      const { count, name: wide } = share(room, { name, least, others, more });
      const [seen, hidden] = [others.slice(0, count - 1), others.slice(count - 1)];
      const taken = wide + sum(seen) + (hidden.length > 0 ? more : 0);
      const next = least + sum(others.slice(0, count)) + (hidden.length > 1 ? more : 0);
      if (taken > room || wide < least || wide > name || (hidden.length > 0 && next <= room)) {
        wrong.push(`${many} in ${room}: ${count} and a name of ${wide}`);
      }
    }
  }
  expect(wrong).toEqual([]);
});
