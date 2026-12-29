// How the pages and sentences on a board lie, read from above to below: pages whose heights overlap
// by half belong to one row, and a sentence at the left of a row or right above it is its heading.
import { arrange } from "#board/arrange";
import type { ActiveNote } from "#board/beside";
import { linesOf } from "#board/letters";
import { center, end, meet, type Point, type Rect, spanOf } from "#board/rect";
import { saidAs } from "#bones/names";
import type { Tree } from "#bones/tree";

export interface Size {
  readonly wide: number;
  readonly high: number;
}
export type Places = ReadonlyMap<string, Point>;
export type Notes = ReadonlyMap<string, ActiveNote> | readonly ActiveNote[];

export interface Lies {
  readonly tree: Tree;
  readonly places: Places;
  readonly notes: Notes;
  readonly sizeOf: (page: string, tree: Tree) => Size;
}
export interface BoardRow {
  readonly says?: string;
  readonly pages: readonly string[];
}

export interface Spot extends Rect {
  readonly key: string;
  x: number;
  y: number;
  wide: number;
  high: number;
  note?: ActiveNote;
}

export interface RowCluster {
  readonly head?: Spot;
  readonly pages: readonly Spot[];
  readonly notes: Spot[];
}

export function wordsSize(says: string): Size {
  const ls = linesOf(
    says,
    (t) => [...t].reduce((s, c) => s + (c === " " ? 6.5 : c > "~" ? 22 : 13.5), 0),
    680,
  );
  return {
    wide: Math.ceil(Math.max(24, ...ls.map((l) => l.wide))),
    high: Math.max(1, ls.length) * 30,
  };
}

export function laySpots(lies: Lies): Spot[] {
  const raw = Array.isArray(lies.notes)
    ? lies.notes
    : [...(lies.notes as ReadonlyMap<string, ActiveNote>).values()];
  const ps = lies.tree.boxes.map((b) => ({
    name: b.name,
    ...lies.sizeOf(b.name, lies.tree),
  }));
  const ws = raw
    .filter((n) => n.at !== undefined)
    .map((note) => ({ note, name: `"${note.id}`, ...wordsSize(note.says), isWords: true }));
  const at = arrange(
    [...ps, ...ws],
    new Map([
      ...lies.places,
      ...ws.flatMap((w) => (w.note.at ? [[w.name, w.note.at] as const] : [])),
    ]),
  );
  return [
    ...ps.map((p): Spot => {
      const [x, y] = at.get(p.name) ?? [0, 0];
      return { key: p.name, x, y, wide: p.wide, high: p.high };
    }),
    ...ws.map((w): Spot => {
      const [x, y] = at.get(w.name) ?? w.note.at ?? [0, 0];
      return { key: w.name, x, y, wide: w.wide, high: w.high, note: w.note };
    }),
  ];
}

export const rowsOf = (lies: Lies): readonly BoardRow[] => rowsFromSpots(laySpots(lies));

export const rowsFromSpots = (spots: readonly Spot[]): readonly BoardRow[] =>
  clusterRows(spots).map(({ head, pages }) => {
    const ordered = pages.map((p) => p.key);
    return head?.note ? { says: head.note.says, pages: ordered } : { pages: ordered };
  });

export function clusterRows(spots: readonly Spot[]): readonly RowCluster[] {
  const pages = spots.filter((s) => !s.note);
  const words = spots.filter((s) => s.note !== undefined);
  const rows: Spot[][] = [];
  for (const p of [...pages].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const hit = rows.find((r) => r.every((m) => meet(p, m, 1) >= Math.min(p.high, m.high) * 0.5));
    if (hit) {
      hit.push(p);
    } else {
      rows.push([p]);
    }
  }
  rows.sort((a, b) => spanOf(a).y - spanOf(b).y || spanOf(a).x - spanOf(b).x);
  const used = new Set<string>();
  const heads = matchHeadings(rows, words, pages, used);
  const clusters: RowCluster[] = rows.map((row, i) => {
    const head = heads[i];
    const ordered = [...row].sort((a, b) => a.x - b.x || a.y - b.y);
    return head ? { head, pages: ordered, notes: [head] } : { pages: ordered, notes: [] };
  });
  attachNotes(clusters, words, used);
  return clusters;
}

export const sayRows = (rows: readonly BoardRow[]): string =>
  rows
    .map(({ says, pages }) => {
      const all = pages.map(saidAs).join(", ");
      return says === undefined ? all : `${JSON.stringify(says)}: ${all}`;
    })
    .join("\n");

function attachNotes(
  clusters: readonly RowCluster[],
  words: readonly Spot[],
  used: Set<string>,
): void {
  for (let pass = 0; pass < 2; pass++) {
    for (const w of words) {
      if (used.has(w.key)) {
        continue;
      }
      const best = nearestCluster(w, clusters);
      if (best) {
        best.notes.push(w);
        used.add(w.key);
      }
    }
  }
}

function nearestCluster(w: Spot, clusters: readonly RowCluster[]): RowCluster | undefined {
  let best: [RowCluster, number] | undefined;
  for (const c of clusters) {
    for (const p of [...c.pages, ...c.notes]) {
      const gx = Math.max(0, p.x - end(w, 0), w.x - end(p, 0));
      const gy = Math.max(0, p.y - end(w, 1), w.y - end(p, 1));
      if ((gy === 0 && gx <= 80) || (gx <= 24 && gy <= 64)) {
        const score = gx + gy + Math.abs(center(w, 0) - center(p, 0)) * 0.0001;
        if (!best || score < best[1]) {
          best = [c, score];
        }
      }
    }
  }
  return best?.[0];
}

function matchHeadings(
  rows: readonly (readonly Spot[])[],
  words: readonly Spot[],
  pages: readonly Spot[],
  used: Set<string>,
): readonly (Spot | undefined)[] {
  const candidates: (readonly [rowAt: number, word: Spot, score: number])[] = [];
  for (const [i, row] of rows.entries()) {
    const b = spanOf(row);
    const prevY = i > 0 ? end(spanOf(rows[i - 1] ?? row), 1) : -Infinity;
    for (const w of words) {
      const dl = leftScore(w, b, pages);
      if (dl !== undefined) {
        candidates.push([i, w, dl]);
      }
      const da = aboveScore(w, b, prevY);
      if (da !== undefined) {
        candidates.push([i, w, 100_000 + da]);
      }
    }
  }
  candidates.sort((a, b) => a[2] - b[2]);
  const out: (Spot | undefined)[] = Array.from({ length: rows.length });
  for (const [rowAt, word] of candidates) {
    if (out[rowAt] === undefined && !used.has(word.key)) {
      out[rowAt] = word;
      used.add(word.key);
    }
  }
  return out;
}

function leftScore(w: Rect, b: Rect, pages: readonly Spot[]): number | undefined {
  const gx = b.x - end(w, 0);
  // Letters aren't as wide everywhere. So a heading can need more room than whoever put it there has left it, and
  // reach over the first page. It still begins beside the row then, at its upper end.
  const isWider = w.x < b.x - 24 && Math.abs(w.y - b.y) <= 24;
  if ((gx < -8 && !isWider) || end(w, 1) < b.y - 24 || w.y > end(b, 1) - 8) {
    return undefined;
  }
  const [top, bot] = [Math.min(w.y, b.y), Math.max(end(w, 1), end(b, 1))];
  const blocked = pages.some(
    (p) => end(p, 0) > end(w, 0) && p.x < b.x && end(p, 1) > top && p.y < bot,
  );
  return blocked ? undefined : Math.abs(gx) + Math.abs(w.y - b.y) * 2;
}

function aboveScore(w: Rect, b: Rect, prevY: number): number | undefined {
  const gy = b.y - end(w, 1);
  const ok =
    gy >= -8 && gy <= 64 && gy < w.y - prevY && end(w, 0) >= b.x - 40 && w.x <= end(b, 0) + 40;
  return ok ? gy * 2 + Math.abs(w.x - b.x) * 0.25 : undefined;
}
