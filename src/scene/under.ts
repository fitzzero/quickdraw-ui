// What somebody means in a scene: what is below their hand, and what they get to with an arrow from what they have.
import type { Id } from "#engine/list";
import type { Point, Spot } from "#engine/shape";
import { aimAt } from "#scene/aim";
import { seenAt } from "#scene/eye";
import { Loose } from "#scene/loose";
import type { Known, Seen } from "#scene/seen";
import { Standing } from "#scene/tower";

/** What one sees at a point of the page. */
export function thingAt({ order, flat, camera, eye }: Seen, at: Point): Id | undefined {
  const towers = order.filter(({ one }) => one instanceof Standing);
  const tower = towers[aimAt(eye, at, towers) ?? -1];
  // Whatever else is drawn after that one lies in front of it.
  const inFront = order.slice(tower ? order.indexOf(tower) + 1 : 0).map(({ one }) => one);
  const see = (spot: Spot): Point => seenAt(camera, spot);
  const lastAt = (all: readonly Known[]): Known | undefined =>
    all.filter((one) => one instanceof Loose && one.isAt(see, at)).at(-1);
  const found = lastAt(inFront) ?? tower?.one ?? lastAt(flat);
  return found?.isReady ? found.id : undefined;
}
/** What is next from here in this direction of the page. From nowhere, it's what is nearest to the middle. */
export function nextTo(
  { order, flat, camera, much, eye }: Seen,
  from: Id | undefined,
  [x, y]: Point,
): Id | undefined {
  const all = [...order.map(({ one }) => one), ...flat]
    .filter(({ isReady }) => isReady)
    .map((one) => ({ id: one.id, at: seenAt(camera, one.topIn(much)) }));
  const own = all.find(({ id }) => id === from);
  const start = own?.at ?? eye.middle;
  const costs = all.flatMap(({ id, at }) => {
    const [across, down] = [at[0] - start[0], at[1] - start[1]];
    const [along, beside] = [across * x + down * y, Math.abs(across * y - down * x)];
    const cost = own ? along + 2 * beside : Math.hypot(across, down);
    return id !== from && (!own || along > 1) ? [{ id, cost }] : [];
  });
  return costs.sort((one, other) => one.cost - other.cost)[0]?.id ?? from;
}
