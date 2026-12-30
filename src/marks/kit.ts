// What all words bring along of which some stand out. Whoever makes them takes this from `#marks-kit`, and package.json says which file
// that is: for the compiler it's this one, because it knows no player. And wherever it runs, it's the one of a player, with all of this
// and that player's own half. Today that's the browser's, `src/web/marks-kit.ts`.
import type { MarksKit } from "#engine/marks";
import { sheets } from "#marks/css";
import { lettersOf, patchOf, underOf } from "#marks/look";

export const KIT: MarksKit = { sheets, lettersOf, patchOf, underOf };
