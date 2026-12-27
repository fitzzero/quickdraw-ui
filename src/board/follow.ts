// How one stroke's addresses, places, and remarks follow boxes that somebody else has renamed or
// moved meanwhile.
import type { Beside } from "#board/wire";
import type { Change, Did } from "#bones/act";
import { around, join, nameIn } from "#bones/address";
import type { Where } from "#bones/edit";
import type { Box } from "#bones/tree";

export type Moved = ReadonlyMap<string, string>;
export type MapAddress = (address: string) => string;

export const doneOf = ({ did }: { readonly did: readonly Did[] }): Change[] =>
  did.map(({ done }) => done);
export const backOf = ({ did }: { readonly did: readonly Did[] }): Change[] =>
  [...did].reverse().flatMap(({ back }) => back);

/** Where an address points after others have renamed or moved boxes. The longest part counts. */
export function now(address: string, moved: Moved): string {
  if (moved.size === 0) {
    return address;
  }
  let path = address;
  while (path !== "") {
    const to = moved.get(path);
    if (to !== undefined) {
      const rest = address.slice(path.length);
      if (nameIn(to) !== "") {
        return to + rest;
      }
      // An empty box that is gone keeps its address, because it may come back. Only what was to go into
      // it goes somewhere else.
      return rest === "" ? address : to + rest.slice(1);
    }
    const dot = path.lastIndexOf(".");
    path = dot === -1 ? "" : path.slice(0, dot);
  }
  return address;
}

/** A box with every address anew that it, or something in it, points to. */
export const mapBox = (box: Box, map: MapAddress): Box => ({
  ...box,
  ...(box.over !== undefined && { over: map(box.over) }),
  ...(box.same !== undefined && { same: map(box.same) }),
  ...(box.near && { near: box.near.map((near) => ({ ...near, to: map(near.to) })) }),
  ...(box.inside && { inside: box.inside.map((one) => mapBox(one, map)) }),
});

/**
 * The box that something goes into now. This asks where a box without a name would be in there, because
 * one with a name may have gone somewhere else.
 */
function mapInto(into: string | undefined, map: MapAddress): { readonly into?: string } {
  if (into === undefined) {
    return {};
  }
  const to = map(join(into, ""));
  return { into: to.endsWith(".") ? around(to) : to };
}

function mapWhere(place: Where | undefined, map: MapAddress): { readonly place?: Where } {
  if (place === undefined || typeof place === "string") {
    return place === undefined ? {} : { place };
  }
  return {
    place: "after" in place ? { after: map(place.after) } : { before: map(place.before) },
  };
}

export function mapChange(one: Change, map: MapAddress): Change {
  switch (one.do) {
    case "connect":
    case "disconnect":
      return {
        ...one,
        arrow: { ...one.arrow, from: map(one.arrow.from), to: map(one.arrow.to) },
      };
    case "add":
      return {
        ...one,
        box: mapBox(one.box, map),
        ...mapInto(one.into, map),
        ...mapWhere(one.place, map),
      };
    case "set": {
      const { inside: _inside, name: _name, ...facts } = mapBox({ ...one.facts, name: "" }, map);
      return { ...one, box: map(one.box), facts };
    }
    case "move":
      return {
        ...one,
        box: map(one.box),
        ...mapInto(one.into, map),
        ...mapWhere(one.place, map),
      };
    default:
      return { ...one, box: map(one.box) };
  }
}

/** The same change after others have renamed or moved boxes. Every address in it is whole. */
export function follow(one: Change, moved: Moved): Change {
  return moved.size === 0 ? one : mapChange(one, (address) => now(address, moved));
}

/** Places and remarks after boxes or pages have moved or got another name. */
export function followBeside(beside: Beside, moved: Moved): Beside {
  if (moved.size === 0) {
    return beside;
  }
  const places =
    beside.places &&
    Object.fromEntries(
      Object.entries(beside.places).map(([path, place]) => [now(path, moved), place]),
    );
  const notes = beside.notes?.map((note) =>
    note.on === undefined ? note : { ...note, on: now(note.on, moved) },
  );
  return { ...(places && { places }), ...(notes && { notes }) };
}
