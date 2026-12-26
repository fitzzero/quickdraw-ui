// What all checks share.
import * as blocks from "../blocks";
import * as marks from "../marks";
import * as ours from "../ours";
import type { Drawing } from "../tree";

export interface Found {
  /** What this check has looked at. */
  readonly said: string;
  /** Everything that is wrong. */
  readonly wrong: readonly string[];
}

export interface Wording {
  readonly PAGE: string;
  readonly read: (text: string) => Drawing;
  readonly write: (drawing: Drawing) => string;
}

/** The two wordings and the winner. */
export const WORDINGS: Readonly<Record<string, Wording>> = { marks, blocks, ours };
