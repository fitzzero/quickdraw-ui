// One press makes a part out of a box, and one more lets the same box on other pages show it, too.
import { showThere } from "#board/alike";
import { numberOf, rectOf } from "#board/lay";
import { canLiftSome, elsewhereOf, liftAll, saysElsewhere, saysStays } from "#board/lift-all";
import { besideParts, notesIn } from "#board/parts-row";
import { stepsThatStay } from "#board/walk";
import { newNote } from "#web/board/changes";
import type { AsPart } from "#web/board/layer";
import { lyingOn } from "#web/board/lying";
import type { Asked, Surface } from "#web/board/surface";
import { saysUses, visitNext } from "#web/board/uses";

/**
 * Makes a part out of each box that is selected. The view stays where it is, and so does what is selected: the box in the
 * old place, which shows the part from now on.
 */
export function makeParts(surface: Surface): void {
  const { copy, names, ears } = surface;
  const { changes, made, moved, stays } = liftAll(copy.shown, names);
  const [first] = stays;
  if (first !== undefined) {
    ears.say(saysStays(first));
  }
  if (changes.length === 0) {
    return;
  }
  const fresh = made.flatMap(({ part, from, wasThere }) =>
    wasThere ? [] : [{ name: part, ...sizeOf(surface, from) }],
  );
  const { places, notes } = besideParts(copy, lyingOn(surface), fresh, () => newNote(surface));
  const said = [...(notes ?? []), ...notesIn(copy, moved), ...stepsThatStay(copy, changes)];
  const beside = { ...(places && { places }), ...(said.length > 0 && { notes: said }) };
  if (!surface.make(changes, beside, true)) {
    return;
  }
  surface.take(names);
  askAbout(
    surface,
    made.map(({ part }) => copy.whereIs(part)),
    names,
  );
  const twin = made.find(({ wasThere }) => wasThere);
  if (twin) {
    ears.say(`"${twin.part}" says the same already, so this shows that one now.`);
  }
}
/** How large one sees a box on its page. */
function sizeOf(surface: Surface, path: string): { readonly wide: number; readonly high: number } {
  const laid = surface.sheetNamed(path.split(".")[0])?.laid;
  const { wide, high } = laid ? rectOf(laid.part, numberOf(laid.page, path)) : { wide: 0, high: 0 };
  return { wide, high };
}

// --- and other pages show it, too

/** For as long as `names` are selected. */
function askAbout(surface: Surface, parts: readonly string[], names: readonly string[]): void {
  surface.ears.ask?.(() => questionFor(surface, parts, names));
  // One sees the boxes that it's about.
  surface.ears.wake();
}
function questionFor(
  surface: Surface,
  parts: readonly string[],
  names: readonly string[],
): Asked | undefined {
  const all = elsewhereOf(surface.copy.shown, parts);
  return all.length === 0
    ? undefined
    : {
        says: saysElsewhere(all, names),
        does: `Show the part${new Set(parts).size > 1 ? "s" : ""} there, too`,
        paths: all.map(({ path }) => path),
        onPress: () => showElsewhere(surface, parts, names),
      };
}
function showElsewhere(surface: Surface, parts: readonly string[], names: readonly string[]): void {
  const { copy, ears } = surface;
  const all = elsewhereOf(copy.shown, parts);
  // Where somebody else is at work right now, everything stays as it is.
  const held = all.flatMap(({ path }) => {
    const why = surface.whyHeld(path);
    return why === undefined ? [] : [{ path, why }];
  });
  const free = all.filter(({ path }) => !held.some((one) => one.path === path));
  const { changes, moved } = showThere(copy.shown, free);
  const notes = notesIn(copy, moved);
  const isDone =
    changes.length > 0 && surface.make(changes, notes.length > 0 ? { notes } : undefined, true);
  // It comes again when somebody else was quicker, and for those that had to wait.
  askAbout(surface, parts, names);
  const [first] = held;
  if (free.length > 0 && !isDone) {
    ears.say("Nobody could draw that. All of them stay as they are.");
  } else if (first) {
    ears.say(`${first.why}, so "${first.path.split(".")[0]}" stays as it is.`);
  }
}

// --- in the editor

/** What the editor says about it: that one can make a part out of it, or on how many pages one sees it. */
export function asPart(surface: Surface): AsPart | undefined {
  if (canLiftSome(surface.copy.shown, surface.names)) {
    return {
      ...{ icon: "lift", says: surface.several.length > 0 ? "Make parts" : "Make a part" },
      does: "It lies below the pages then, and they show it from there",
    };
  }
  const says = saysUses(surface);
  return says === undefined ? undefined : { icon: "external", says, does: "Show the next one" };
}
/** What a press on that does. */
export function pressAsPart(surface: Surface): void {
  if (canLiftSome(surface.copy.shown, surface.names)) {
    makeParts(surface);
  } else {
    visitNext(surface);
  }
}
