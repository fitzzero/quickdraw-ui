// What every sketch brings along, whatever it draws. Whoever makes one takes this from `#kit`, and package.json says which file that is:
// for the compiler it's this one, because it knows no player. And wherever it runs, it's the one of a player, with all of this and that
// player's own half. Today that's the browser's, `src/web/kit.ts`.
import { LIGHT } from "#engine/light-shader";
import type { Kit } from "#engine/sketch";
import { Desk } from "#sketch/sketches";

export const KIT: Kit = { program: LIGHT, newSketches: (host) => new Desk(host) };
