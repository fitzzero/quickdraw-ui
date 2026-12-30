// The browser's half of what code draws: who hears a finger on it, what a screen reader finds there, and the boxes that it places. It
// comes along with the first sketch that an app imports, because package.json puts this file in the place of `#kit`. So a page with
// one has all of it from the beginning, and an app without any loads nothing of it.
import type { Kit } from "#engine/sketch";
import { KIT as SHARED } from "#sketch/kit";
import { Sketched } from "#web/sketched";

export const KIT: Kit = { ...SHARED, player: Sketched };
