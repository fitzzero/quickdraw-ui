// The list at the left of the lab: all parts and pages, by the drawing that they come from.
import { each, type Fill } from "#draw/index";
import { addressOf, type Asked } from "#lab/address";
import type { PageOf, Piece } from "#lab/pieces";
import type { Lab } from "#web/lab/drawing";
import { type Acts, type Now, saysStates } from "#web/lab/now";

/** Another part, looked at in the same way. */
const toPiece = (asked: Asked, piece: string): string =>
  addressOf({ ...asked, piece, look: undefined });

interface File {
  readonly id: string;
  readonly pieces: readonly (Piece & { readonly id: string })[];
}
/** Those with these words in their name, or in that of their drawing. */
function filesIn({ app, words }: Now): readonly File[] {
  const wanted = words.trim().toLowerCase();
  const isIt = ({ name, file }: Piece): boolean =>
    [name, file].some((one) => one.toLowerCase().includes(wanted));
  const files = new Map<string, File["pieces"]>();
  for (const piece of app.pieces.filter(isIt)) {
    files.set(piece.file, [...(files.get(piece.file) ?? []), { ...piece, id: piece.key }]);
  }
  return [...files].map(([id, pieces]) => ({ id, pieces }));
}
const PieceRow = (piece: Piece, now: Now): Fill<typeof Lab, "Piece"> => {
  const looks = now.looksOf(piece);
  return {
    ...{ to: toPiece(now.asked, piece.key), on: piece.key === now.piece?.key },
    ...{ says: `${piece.name}, ${saysStates(looks)}`, Name: piece.name, Count: `${looks.length}` },
  };
};
const FileRow = ({ id, pieces }: File, now: Now): Fill<typeof Lab, "File"> => ({
  Called: id,
  Piece: each(pieces, PieceRow, now),
});
type List = Fill<typeof Lab, "Lab.Nav">;
export function listOf(now: Now, { find, go }: Pick<Acts, "find" | "go">): List {
  const files = filesIn(now);
  const first = files[0]?.pieces[0];
  return {
    is: now.home === undefined ? null : "in an app",
    Back: now.home,
    Find: {
      ...{ value: now.words, onType: find },
      // Enter leads to the first one that is left.
      onEnter: () => first && go(toPiece(now.asked, first.key)),
    },
    Files: files.length > 0 ? "some" : "none",
    File: each(files, FileRow, now),
  };
}

// --- the pages on which one sees a part

type Shown = PageOf & { readonly id: string };
const PageRow = ({ id, name }: Shown, now: Now): Fill<typeof Lab, "Lab.Its page"> => ({
  says: name,
  to: toPiece(now.asked, id),
});
export const itsPages = (now: Now): Fill<typeof Lab, "Lab.Its pages">["Its page"] =>
  each(
    (now.piece?.pages ?? []).map((one): Shown => ({ ...one, id: `${one.file}/${one.name}` })),
    PageRow,
    now,
  );
