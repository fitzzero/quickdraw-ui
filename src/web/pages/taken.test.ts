import { expect, it } from "vitest";
import type { Values } from "#web/pages/address";
import { newNewest } from "#web/pages/newest";
import { type Again, again } from "#web/pages/taken";

const here = { path: "/", from: "/week", wide: 0, goingTo: undefined };

/** Says what begins, and what ends. */
function heardWith(
  run: (now: Values, live: Again<unknown>) => void,
): readonly [heard: string[], live: Again<unknown>] {
  const heard: string[] = [];
  const live: Again<unknown> = again(
    (now) => {
      const { id, here: around } = now;
      const { from } = around as typeof here;
      heard.push(`${id} begins, from ${from}`);
      run(now, live);
      return id;
    },
    (id) => heard.push(`${id} ends`),
  );
  return [heard, live];
}

it("runs again only when something that it has taken is another one, also out of `here`", () => {
  const [heard, live] = heardWith(() => undefined);
  live.of({ id: 1, find: "", here });
  live.of({ id: 1, find: "Soup", here: { ...here, wide: 900, goingTo: "/dish/2" } });
  expect(heard).toEqual(["1 begins, from /week"]);
  live.of({ id: 2, find: "Soup", here });
  live.of({ id: 2, find: "Soup", here: { ...here, from: "/" } });
  live.end();
  live.end();
  expect(heard.slice(1)).toEqual([
    ...["1 ends", "2 begins, from /week", "2 ends", "2 begins, from /", "2 ends"],
  ]);
});
it("whatever it hears of while it begins doesn't make it begin twice", () => {
  const [heard, live] = heardWith(({ id }, own) => own.of({ id, find: "Soup", here }));
  live.of({ id: 1, here });
  expect(heard).toEqual(["1 begins, from /week"]);
});
it("ends what is over before it has begun, such as when that leads somebody to another page", () => {
  const [heard, live] = heardWith((_, own) => own.end());
  live.of({ id: 1, here });
  expect(heard).toEqual(["1 begins, from /week", "1 ends"]);
  live.end();
  expect(heard).toHaveLength(2);
});
it("ends each of them once, when something that it has taken changes while it begins", () => {
  const [heard, live] = heardWith(({ id }, own) => id === 1 && own.of({ id: 2, here }));
  live.of({ id: 1, here });
  live.end();
  expect(heard).toEqual([...["1 begins, from /week", "2 begins, from /week", "1 ends", "2 ends"]]);
});
it("asks no second time after a mistake, as long as nothing is different", () => {
  let times = 0;
  const live = again(({ id }) => {
    times += 1;
    throw new Error(`nobody knows ${id}`);
  });
  expect(() => live.of({ id: 1, here })).toThrow("nobody knows 1");
  expect(live.of({ id: 1, here })).toBeUndefined();
  expect(() => live.of({ id: 2, here })).toThrow("nobody knows 2");
  expect(times).toBe(2);
});
it("of many names, the oldest ones are forgotten", () => {
  const known = newNewest<number>();
  for (let k = 0; k < 60; k += 1) {
    known(`/${k}`, k);
  }
  expect([known("/9"), known("/10"), known("/59")]).toEqual([undefined, 10, 59]);
});
