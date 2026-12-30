// The browser's half of words that stand out in a text: how they come onto a page. It comes along with the first of them that an app
// imports, because package.json puts this file in the place of `#marks-kit`.
import type { MarksKit } from "#engine/marks";
import { KIT as SHARED } from "#marks/kit";
import * as MARKED from "#web/marked";

export const KIT: MarksKit = { ...SHARED, player: MARKED };
