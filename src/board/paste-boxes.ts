// A drawing that somebody pastes. Its pages go to free places near the mouse, and everything else into a box. Where a
// name is taken, the new box gets a number, and whatever points to it in the text goes along.
import type { Drawn, Says, Target } from "#board/paste";
import { homeFor } from "#board/paste-homes";
import { pageAt, placesFor } from "#board/paste-places";
import { isDrawing, type Read, readFor, sayWrong } from "#board/paste-read";
import { pathsFor, Settler, withoutLater } from "#board/paste-settle";
import type { Lies } from "#board/rows";
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";

/** What such a drawing does, or what is wrong with it. Nothing comes back when it's another kind of text. */
export function byBoxes(
  lies: Lies,
  text: string,
  isMarked: boolean,
  target: Target,
): Drawn | Says | undefined {
  const read = readFor(lies.tree, text);
  if (!isDrawing(read, isMarked)) {
    return undefined;
  }
  return read.wrong.length > 0 ? { says: sayWrong(text, read.wrong) } : draw(lies, read, target);
}

/** The same for what was copied on a board, as it stands there. It counts when all that it names is here as well. */
export function byOwn(lies: Lies, own: string, target: Target): Drawn | undefined {
  const read = readFor(lies.tree, own);
  const made = read.wrong.length === 0 && read.raw.length > 0 && draw(lies, read, target, true);
  return made && "changes" in made ? made : undefined;
}

function draw(lies: Lies, read: Read, { at, into, states }: Target, isOwn = false): Drawn | Says {
  const { tree } = lies;
  const { boxes, arrows } = read.tree;
  const aim = { into, below: pageAt(lies, at), states };
  const homes = boxes.map((box) => homeFor(tree, box, read, aim));
  const paths = pathsFor(tree, boxes, homes);
  const moved = new Map(boxes.map(({ name }, k) => [name, paths[k] ?? ""]));
  const settler = new Settler(tree, read, moved);
  const [first, later]: [Change[], Change[]] = [[], []];
  boxes.forEach((one, k) => {
    const { into: home, place, state } = homes[k] ?? { into: "" };
    const own = settler.settle(one, entryAt(tree, home)?.box, state, isOwn);
    const { box, rest } = withoutLater(own, paths[k] ?? "", paths.slice(k + 1));
    // Several that go behind the same box stand there in their order.
    const before = homes[k - 1]?.into === home ? paths[k - 1] : undefined;
    const where = place && before !== undefined ? { after: before } : place;
    first.push({ do: "add", into: home, box, ...(where !== undefined && { place: where }) });
    later.push(...rest);
  });
  for (const { from, to, does } of arrows) {
    later.push({ do: "connect", arrow: { from: settler.at(from), to: settler.at(to), does } });
  }
  const changes = [...first, ...later];
  const { tree: after, wrong } = change(tree, changes);
  if (wrong[0]) {
    return { says: `Nothing is drawn: ${wrong[0].what}` };
  }
  const pages = paths.filter((path) => !path.includes("."));
  const beside = pages.length > 0 ? { places: placesFor(lies, after, pages, at) } : {};
  return { changes, beside, ...(paths[0] !== undefined && { picks: paths[0] }) };
}
