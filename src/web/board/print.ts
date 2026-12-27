// One picture of the whole board for paper: in the light, without the bar or any ring around a selection, and
// fine enough that words stay sharp across a sheet.
import { clearIn, type Pane, type View } from "#board/view";
import { drawnSpan } from "#web/board/arrow-words";
import { wholeOf } from "#web/board/commands";
import { mark } from "#web/board/marks";
import { newPaint, READABLE } from "#web/board/paint";
import { Painting } from "#web/board/painting";
import { Sentences } from "#web/board/sentences";
import { Sheets } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";
import { newBoardPainter } from "#web/letters/painter";

/** Wide enough for 300 dots an inch on a sheet, and within every graphics card's limit. */
const [PANE_WIDE, DENSITY, MARGIN] = [1000, 2.5, 24];
const NO_FIELD = { isAt: () => false } as unknown as Parameters<typeof mark>[2];

export function onPaper(
  paper: HTMLCanvasElement,
  live: Surface,
  skin: Parameters<typeof newPaint>[0],
  gauge: HTMLElement,
  signal: AbortSignal,
): void {
  window.addEventListener("beforeprint", () => drawOnPaper(paper, live, skin, gauge), { signal });
  window.addEventListener(
    "afterprint",
    () => {
      [paper.width, paper.height] = [0, 0];
    },
    { signal },
  );
}

function paperSurface(live: Surface, paint: ReturnType<typeof newPaint>): Surface {
  const looks = { ...paint, over: live.looks.over };
  const sheets = new Sheets();
  sheets.follow(live.copy.shown, looks);
  sheets.put(new Map(live.sheets.all.map(({ name, place }) => [name, place])));
  const sentences = new Sentences(looks);
  sentences.follow(live.copy.notes.values(), looks);
  sentences.put(new Map(live.sentences.all.map(({ id, rect }) => [`"${id}`, [rect.x, rect.y]])));
  const clean = { picked: undefined, noted: undefined, led: undefined, hovered: undefined };
  const proto = Object.getPrototypeOf(live) as object;
  return Object.assign(Object.create(proto) as Surface, {
    ...{ ...live, ...clean, act: undefined, isMoving: false, dot: 0, sheets, sentences, looks },
  });
}

function fitWhole(surface: Surface, whole: ReturnType<typeof wholeOf>): void {
  const ratio = whole ? Math.max(0.5, Math.min(1.5, whole.high / Math.max(1, whole.wide))) : 0.75;
  const pane: Pane = {
    ...{ wide: PANE_WIDE, high: Math.round(PANE_WIDE * ratio) },
    ...{ top: MARGIN, bottom: MARGIN, side: MARGIN },
  };
  const clear = clearIn(pane);
  const zoom = whole
    ? Math.min(1, clear.wide / Math.max(1, whole.wide), clear.high / Math.max(1, whole.high))
    : 1;
  const view: View = whole
    ? { x: whole.x + whole.wide / 2, y: whole.y + whole.high / 2, zoom }
    : { x: 0, y: 0, zoom: 1 };
  [surface.pane, surface.view] = [pane, view];
}

export function drawOnPaper(
  paper: HTMLCanvasElement,
  live: Surface,
  skin: Parameters<typeof newPaint>[0],
  gauge: HTMLElement,
): void {
  const paint = { ...newPaint(skin, false, gauge), density: DENSITY };
  const surface = paperSurface(live, paint);
  const first = wholeOf(surface);
  fitWhole(surface, first);
  if (first) {
    fitWhole(surface, drawnSpan(surface, first));
  }
  const { pane, view } = surface;
  const [wide = 0, high = 0] = [pane.wide, pane.high].map((size) => Math.round(size * DENSITY));
  const drawn = document.createElement("canvas");
  [drawn.width, drawn.height] = [wide, high];
  const painting = new Painting(paint);
  const painter = newBoardPainter(drawn, painting.letters, {
    barsBelowPx: READABLE * DENSITY,
  });
  [paper.width, paper.height] = [wide, high];
  const target = paper.getContext("2d");
  if (target) {
    if (painter) {
      const seen = { view, pane, sheets: surface.sheets.all, isZooming: false };
      painting.draw(painter, seen, (over) => mark(over, surface, NO_FIELD, paint.skin.words));
      target.drawImage(drawn, 0, 0);
    } else {
      target.fillStyle = "#f4f6fb";
      target.fillRect(0, 0, wide, high);
    }
  }
  painter?.close();
  painting.close();
}
