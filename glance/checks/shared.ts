// What all checks share.
import * as blocks from "../blocks";
import * as marks from "../marks";
import * as ours from "../ours";
import { read } from "../parse";
import type { Drawing } from "../tree";
import { write } from "../typed";

export interface Found {
  /** What this check has looked at. */
  readonly said: string;
  /** Everything that is wrong. */
  readonly wrong: readonly string[];
}

/** A form that holds everything, so it goes back into the same tree. */
export interface Whole {
  readonly read: (text: string) => Drawing;
  readonly write: (drawing: Drawing) => string;
}

/** The two wordings and the winner. Each has a page that explains it. */
export const WORDINGS: Readonly<Record<string, Whole & { readonly PAGE: string }>> = {
  marks,
  blocks,
  ours,
};

export const WHOLE: Readonly<Record<string, Whole>> = {
  ...WORDINGS,
  "typed code": { read, write },
};
