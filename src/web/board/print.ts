// One picture of the whole board for paper: in the light, without the bar or any ring around a selection, and
// fine enough that words stay sharp across a sheet.
import { clearIn, type Pane, type View } from "#board/view";
import { css } from "#twin/color";
import { drawnSpan } from "#web/board/arrow-words";
import { mark } from "#web/board/marks";
import { type Paint, READABLE } from "#web/board/paint";
import { Painting } from "#web/board/painting";
import type { Surface } from "#web/board/surface";
import { newBoardPainter } from "#web/letters/painter";

/** Wide enough for 300 dots an inch on a sheet, and within every graphics card's limit. */
const [PANE_WIDE, DENSITY, MARGIN] = [1000, 2.5, 24];
const NO_FIELD = { isAt: () => false };

export function onPaper(
  canvas: HTMLCanvasElement,
  live: Surface,
  paint: () => Paint,
  signal: AbortSignal,
): void {
  const paper = document.createElement("canvas");
  paper.className = "paper";
  paper.setAttribute("aria-hidden", "true");
  window.addEventListener(
    "beforeprint",
    () => {
      drawOnPaper(paper, live, paint());
      canvas.after(paper);
    },
    { signal },
  );
  window.addEventListener(
    "afterprint",
    () => {
      paper.remove();
      [paper.width, paper.height] = [0, 0];
    },
    { signal },
  );
}

function fitWhole(surface: Surface, whole: ReturnType<typeof drawnSpan>): void {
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

export function drawOnPaper(paper: HTMLCanvasElement, live: Surface, base: Paint): void {
  const paint = base.light(DENSITY);
  const surface = live.forPaper(paint);
  fitWhole(surface, undefined);
  for (let step = 0; step < 3; step++) {
    fitWhole(surface, drawnSpan(surface));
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
      target.fillStyle = css(paint.tint.ground);
      target.fillRect(0, 0, wide, high);
    }
  }
  painter?.close();
  painting.close();
}
