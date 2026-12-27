// What the middle of the lab shows for an address: which looks there are, how large they are, and what they wear.
import type { Asked } from "#lab/address";
import { type Alone, aloneFor, type Size } from "#lab/alone";
import { saidIn } from "#lab/code";
import type { Look } from "#lab/looks";
import type { Piece } from "#lab/pieces";
import { bones } from "#skin/bones";
import { inDark, inLight, type Skin } from "#skin/skin";
import { sizeOf } from "#web/lab/measure";
import type { LabOptions } from "#web/lab/options";

export interface Seen {
  /** The part or the page by itself, with whatever code says about it. */
  readonly alone: Alone;
  readonly looks: readonly Look[];
  /** The one that stands alone, if there is such a one. */
  readonly look: Look | undefined;
  readonly skin: Skin;
  /** How large it is at least. */
  readonly size: Size;
}
/** What somebody has asked for, and an element in which all of it will stand. */
interface Way extends Pick<Seen, "looks" | "look">, Pick<LabOptions, "skins"> {
  readonly asked: Asked;
  readonly room: Element;
}
export function seenFor(piece: Piece, { asked, looks, look, skins, room }: Way): Seen {
  const bare = aloneFor(piece, asked.device);
  const alone = { ...bare, tree: saidIn(bare.tree, asked) };
  const skin = skinFor(skins, piece, asked);
  return { alone, looks, look, skin, size: sizeOf(alone, { room, skin, asked }) };
}
function skinFor(skins: LabOptions["skins"] = {}, { file }: Piece, asked: Asked): Skin {
  const own = skins[asked.skin ?? ""] ?? Object.values(skins)[0] ?? bones;
  const skin = typeof own === "function" ? own(file) : own;
  return asked.light === "dark" ? inDark(skin) : inLight(skin);
}
