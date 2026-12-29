import { Places } from "#engine/places";
import { Letters } from "#web/letters/letters";
import { type BoardPainter, type BoardStats, newBoardPainter } from "#web/letters/painter";
import { newPainter, type WebPainter } from "#web/painter";
import { Pictures } from "#web/pictures";
import { buildPartScene, type PartScene } from "./part";
import {
  type BoardScene,
  buildBoard5000,
  buildSheet,
  cssColor,
  LATIN_CHINESE_SAMPLES,
  renderSheetDom,
  SHEET_SAMPLES,
  type SheetScene,
} from "./scenes";

const query = new URLSearchParams(location.search);
const stage = document.getElementById("stage") as HTMLElement;
let canvas = document.getElementById("gl") as HTMLCanvasElement;
const domHost = document.getElementById("dom") as HTMLElement;
const hud = document.getElementById("hud") as HTMLElement;

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 6;

const isLight = query.has("light");
const isDom = query.has("dom");
const isPictures = query.has("pictures");
const isBare = query.has("bare");
const isQuiet = query.has("quiet");
const pageKind = (query.get("page") ?? "board") as "board" | "sheet" | "latin" | "part";
const fontFamily = query.has("apple")
  ? "-apple-system, system-ui, sans-serif"
  : "system-ui, -apple-system, sans-serif";

hud.hidden = isQuiet;

let viewW = window.innerWidth;
let viewH = window.innerHeight;
let density = window.devicePixelRatio || 1;

function syncSize(): void {
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  density = window.devicePixelRatio || 1;
  canvas.width = Math.round(viewW * density);
  canvas.height = Math.round(viewH * density);
}
syncSize();

const initialZoom = Number(query.get("z") ?? "1");
const letters = isPictures || isBare ? undefined : new Letters(stage, density);
const pictures = isPictures ? new Pictures(stage, density, initialZoom) : undefined;
const barsBelowPx = query.has("bars") ? Number(query.get("bars") || "3.5") : 0;
let dirty = !isDom && !isBare;
let painter: BoardPainter | undefined;
let webPainter: WebPainter | undefined;

/** So many times it tries a fresh canvas when a busy browser refuses WebGL2 at first, as `play` does. */
const [TRIES, PAUSE] = [4, 250];
function takeCard(tries = 0): void {
  if (letters) {
    painter = newBoardPainter(canvas, letters, { barsBelowPx });
  } else {
    webPainter = newPainter(canvas);
  }
  if (painter || webPainter) {
    dirty = true;
    return;
  }
  if (tries === TRIES) {
    throw new Error("WebGL2 is required");
  }
  setTimeout(
    () => {
      const fresh = canvas.cloneNode() as HTMLCanvasElement;
      canvas.replaceWith(fresh);
      canvas = fresh;
      takeCard(tries + 1);
    },
    PAUSE * (tries + 1),
  );
}
if (!isDom && !isBare) {
  takeCard();
}

const sheetWidth = Number(query.get("sw") ?? "360");
const baseSamples = pageKind === "latin" ? LATIN_CHINESE_SAMPLES : SHEET_SAMPLES;
const samples = query.has("noemoji")
  ? baseSamples.filter(([, lang]) => lang !== "emoji")
  : baseSamples;
const writer = pictures ?? letters;
const scene: SheetScene | BoardScene | PartScene = isBare
  ? {
      kind: "sheet",
      ground: isLight ? 0xffffffff : 0x101116ff,
      shapes: buildSheet(new Letters(stage, density), fontFamily, isLight, sheetWidth, []).shapes,
      lines: [],
      width: sheetWidth,
      height: 20,
    }
  : pageKind === "sheet" || pageKind === "latin"
    ? buildSheet(writer as Letters, fontFamily, isLight, sheetWidth, samples)
    : pageKind === "part"
      ? buildPartScene(letters as Letters, isLight)
      : buildBoard5000(letters as Letters, fontFamily, isLight);

document.body.style.background = cssColor(scene.ground);

const state = {
  zoom: initialZoom,
  x: 0,
  y: 0,
  isMoving: false,
  spareDoneAt: 0,
  sharpAt: 0,
  moveAt: 0,
  readyAt: 0,
};

if (scene.kind === "board") {
  state.x = query.has("x") ? Number(query.get("x")) : scene.focusX - viewW / 2 / state.zoom;
  state.y = query.has("y") ? Number(query.get("y")) : scene.focusY - viewH / 2 / state.zoom;
}

if (isBare) {
  canvas.hidden = true;
  state.readyAt = performance.now();
} else if (isDom && scene.kind === "sheet") {
  canvas.hidden = true;
  domHost.hidden = false;
  renderSheetDom(domHost, scene);
  state.readyAt = performance.now();
}

interface FrameStat {
  readonly t: number;
  readonly end: number;
  readonly cpu: number;
  readonly z: number;
  readonly sharp: boolean;
  readonly blank: number;
  readonly soft: number;
  readonly grown: number;
}

const places = new Places();
let stepFn: ((index: number) => boolean) | undefined;
let stepIndex = 0;
let isLogging = false;
const frameStats: FrameStat[] = [];
let prevScale = 0;
let prevGrown = 0;

function drawPicturesFrame(): void {
  if (!webPainter || !pictures) {
    return;
  }
  if (!webPainter.isReady()) {
    dirty = true;
    return;
  }
  const scale = state.zoom * density;
  places.clear();
  const clip = { left: 0, top: 0, right: canvas.width, bottom: canvas.height, round: 0 };
  places.add(-state.x * scale, -state.y * scale, scale, clip, false);
  webPainter.take(pictures.store, pictures.fresh);
  webPainter.paint({
    shapes: scene.shapes,
    places,
    wide: canvas.width,
    high: canvas.height,
    ground: scene.ground,
  });
  if (state.readyAt === 0) {
    state.readyAt = performance.now();
  }
}

function drawNow(timestamp: number): void {
  if (isPictures) {
    drawPicturesFrame();
    return;
  }
  if (!painter) {
    return;
  }
  const t0 = performance.now();
  const scale = state.zoom * density;
  const moving = updateMotionState(timestamp, scale);

  places.clear();
  const clip = { left: 0, top: 0, right: canvas.width, bottom: canvas.height, round: 0 };
  places.add(-state.x * scale, -state.y * scale, scale, clip, moving);

  painter.paint({
    shapes: scene.shapes,
    places,
    wide: canvas.width,
    high: canvas.height,
    ground: scene.ground,
  });

  const sharp = painter.isSharp();
  afterPaint(painter, sharp, moving);
  recordFrameStats(painter, timestamp, t0, sharp);
}

function updateMotionState(timestamp: number, scale: number): boolean {
  const moving = prevScale > 0 && Math.abs(scale - prevScale) > 1e-6;
  if (moving) {
    state.moveAt = timestamp;
    dirty = true;
  }
  prevScale = scale;
  state.isMoving = moving;
  return moving;
}

function afterPaint(activePainter: BoardPainter, sharp: boolean, moving: boolean): void {
  if (!sharp) {
    dirty = true;
    return;
  }
  if (moving) {
    return;
  }
  if (state.sharpAt < state.moveAt) {
    state.sharpAt = performance.now();
  }
  if (state.readyAt === 0) {
    state.readyAt = performance.now();
  }
  if (scene.kind === "board" && state.spareDoneAt === 0 && !query.has("nospare")) {
    if (activePainter.spare(10)) {
      state.spareDoneAt = performance.now();
    } else {
      dirty = true;
    }
  }
}

function recordFrameStats(
  activePainter: BoardPainter,
  timestamp: number,
  t0: number,
  sharp: boolean,
): void {
  const end = performance.now();
  const st = activePainter.stats();
  if (isLogging) {
    frameStats.push({
      t: timestamp,
      end,
      cpu: end - t0,
      z: state.zoom,
      sharp,
      blank: st.blank,
      soft: st.soft,
      grown: st.grown - prevGrown,
    });
  }
  prevGrown = st.grown;

  if (!isQuiet) {
    const mb = (st.memoryBytes / 1_048_576).toFixed(1);
    const suffix = sharp ? "" : " · sharpening";
    hud.textContent = `${scene.kind} · ${Math.round(state.zoom * 100)}% · ${st.letters} letters · ${mb} MB${suffix}`;
  }
}

function tick(timestamp: number): void {
  requestAnimationFrame(tick);
  if (stepFn) {
    const more = stepFn(stepIndex++);
    dirty = true;
    if (!more) {
      stepFn = undefined;
    }
  }
  if (!dirty) {
    return;
  }
  dirty = false;
  drawNow(timestamp);
}

window.addEventListener(
  "wheel",
  (event) => {
    if (isDom || isPictures || isBare) {
      return;
    }
    event.preventDefault();
    const factor = Math.exp(-event.deltaY * (event.deltaMode ? 0.06 : 0.0022));
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, state.zoom * factor));
    state.x += event.clientX / state.zoom - event.clientX / nextZoom;
    state.y += event.clientY / state.zoom - event.clientY / nextZoom;
    state.zoom = nextZoom;
    dirty = true;
  },
  { passive: false },
);

const pointers = new Map<number, [number, number]>();
let pinchDist = 0;
stage.addEventListener("pointerdown", (event) => {
  stage.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, [event.clientX, event.clientY]);
  pinchDist = 0;
});
stage.addEventListener("pointermove", (event) => {
  const prev = pointers.get(event.pointerId);
  if (!prev) {
    return;
  }
  const [dx, dy] = [event.clientX - prev[0], event.clientY - prev[1]];
  pointers.set(event.pointerId, [event.clientX, event.clientY]);
  if (pointers.size === 1) {
    state.x -= dx / state.zoom;
    state.y -= dy / state.zoom;
  } else {
    const [p0, p1] = [...pointers.values()] as [[number, number], [number, number]];
    const dist = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]);
    const [mx, my] = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
    if (pinchDist > 0) {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, state.zoom * (dist / pinchDist)));
      state.x += mx / state.zoom - mx / nextZoom;
      state.y += my / state.zoom - my / nextZoom;
      state.zoom = nextZoom;
    }
    pinchDist = dist;
  }
  dirty = true;
});
const onPointerEnd = (event: PointerEvent): void => {
  pointers.delete(event.pointerId);
  pinchDist = 0;
};
stage.addEventListener("pointerup", onPointerEnd);
stage.addEventListener("pointercancel", onPointerEnd);

window.addEventListener("resize", () => {
  syncSize();
  dirty = true;
});

function runSteps(fn: (i: number) => boolean): Promise<{ gaps: number[]; stats: FrameStat[] }> {
  return new Promise((resolve) => {
    const gaps: number[] = [];
    let prev = 0;
    let done = false;
    const measureGap = (ts: number): void => {
      if (prev > 0) {
        gaps.push(ts - prev);
      }
      prev = ts;
      if (!done) {
        requestAnimationFrame(measureGap);
      }
    };
    requestAnimationFrame(measureGap);
    frameStats.length = 0;
    isLogging = true;
    stepIndex = 0;
    stepFn = (i) => {
      const keepGoing = fn(i);
      if (!keepGoing) {
        requestAnimationFrame(() => {
          done = true;
          isLogging = false;
          resolve({ gaps, stats: frameStats.slice() });
        });
      }
      return keepGoing;
    };
    dirty = true;
  });
}

function zoomRun(seconds = 4, targetX?: number, targetY?: number): ReturnType<typeof runSteps> {
  const cx = targetX ?? (scene.kind === "board" ? scene.focusX : scene.width / 2);
  const cy = targetY ?? (scene.kind === "board" ? scene.focusY : scene.height / 2);
  let started = 0;
  return runSteps(() => {
    const now = performance.now();
    if (started === 0) {
      started = now;
    }
    const u = Math.min(1, (now - started) / (seconds * 1000));
    const ramp = u < 0.5 ? u * 2 : 2 - u * 2;
    state.zoom = MIN_ZOOM * (MAX_ZOOM / MIN_ZOOM) ** ramp;
    state.x = cx - viewW / 2 / state.zoom;
    state.y = cy - viewH / 2 / state.zoom;
    return u < 1;
  });
}

function animateZoomSegment(
  z0: number,
  z1: number,
  cx: number,
  cy: number,
): ReturnType<typeof runSteps> {
  let t0 = 0;
  return runSteps(() => {
    const now = performance.now();
    if (t0 === 0) {
      t0 = now;
    }
    const u = Math.min(1, (now - t0) / 500);
    state.zoom = z0 * (z1 / z0) ** u;
    state.x = cx - viewW / 2 / state.zoom;
    state.y = cy - viewH / 2 / state.zoom;
    return u < 1;
  });
}

async function stopsRun(): Promise<string[]> {
  if (scene.kind !== "board") {
    return [];
  }
  const stops = [0.33, 0.57, 1, 1.5, 2.83, 6];
  const results: string[] = [];
  const sequence = [...stops, ...[...stops].reverse()];
  for (const [idx, z1] of sequence.entries()) {
    const cx = scene.width * (0.3 + 0.06 * (idx % 7));
    const cy = scene.height * (0.35 + 0.05 * (idx % 5));
    const z0 = idx < stops.length ? z1 / 3 : Math.min(6, z1 * 3);
    if (z0 === z1) {
      continue;
    }
    await animateZoomSegment(z0, z1, cx, cy);
    const waitStart = performance.now();
    while (state.sharpAt < state.moveAt && performance.now() - waitStart < 3000) {
      await new Promise(requestAnimationFrame);
    }
    const dir = idx < stops.length ? "in" : "out";
    results.push(`${Math.round(z1 * 100)}%${dir}:${Math.round(state.sharpAt - state.moveAt)}ms`);
    await new Promise<void>((r) => {
      setTimeout(r, 60);
    });
  }
  return results;
}

export interface Harness {
  readonly state: typeof state;
  readonly scene: typeof scene;
  readonly painter: BoardPainter | undefined;
  readonly stats: () => BoardStats | undefined;
  readonly setZoom: (zoom: number, x?: number, y?: number) => void;
  readonly zoomRun: typeof zoomRun;
  readonly stopsRun: typeof stopsRun;
}

const harness: Harness = {
  state,
  scene,
  get painter() {
    return painter;
  },
  stats: () => painter?.stats(),
  setZoom: (zoom, x, y) => {
    state.zoom = zoom;
    if (x !== undefined) {
      state.x = x;
    }
    if (y !== undefined) {
      state.y = y;
    }
    dirty = true;
  },
  zoomRun,
  stopsRun,
};

Object.assign(window, { __letters: harness });
requestAnimationFrame(tick);
