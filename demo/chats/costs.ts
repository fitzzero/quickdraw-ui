// What a picture of the page costs on this device, in a corner of the screen: `?costs`. That's the middle and
// the worst of the last 60, how many rows exist, and how many pictures there were in the last second. It
// takes the time from outside, so the page runs as it always does and doesn't know about it.

/** So many pictures count. */
const LAST = 60;
/** So often, it looks whether there's something new to say. */
const EVERY = 250;
const STYLE = `position:fixed;left:8px;top:calc(8px + env(safe-area-inset-top));padding:4px 8px;border-radius:8px;
background:#15141ce0;color:#fff;font:12px/1.5 ui-monospace,monospace;white-space:pre;pointer-events:none`;

/** Every picture: when it began, and how long our work for it took. */
interface Picture {
  readonly from: number;
  readonly took: number;
}

/** It has to come before `play`, or it misses who asks for frames. */
export function showCosts(root: Element): void {
  const pictures: Picture[] = [];
  let count = 0;
  const { prototype } = WebGL2RenderingContext;
  const paint = prototype.drawArraysInstanced;
  prototype.drawArraysInstanced = function draw(...shapes): void {
    count++;
    paint.apply(this, shapes);
  };
  const ask = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (then) =>
    ask((time) => {
      const [from, before] = [performance.now(), count];
      then(time);
      if (count > before) {
        pictures.push({ from, took: performance.now() - from });
      }
    });

  const corner = document.createElement("div");
  corner.id = "costs";
  corner.style.cssText = STYLE;
  document.body.append(corner);
  // With a timer and not with a frame, or the page would never come to rest.
  setInterval(() => {
    const now = performance.now();
    const isNew = ({ from }: Picture, at: number): boolean =>
      now - from < 1000 || at >= pictures.length - LAST;
    pictures.splice(0, pictures.findIndex(isNew));
    const says = saysOf(pictures, now, root.querySelectorAll(".r").length);
    if (corner.textContent !== says) {
      corner.textContent = says;
    }
  }, EVERY);
}
function saysOf(pictures: readonly Picture[], now: number, rows: number): string {
  const times = pictures
    .slice(-LAST)
    .map(({ took }) => took)
    .sort((one, other) => one - other);
  const ms = (time = 0): string => `${time.toFixed(1)} ms`;
  const lately = pictures.filter(({ from }) => now - from < 1000).length;
  return [
    `middle ${ms(times[times.length >> 1])}, worst ${ms(times.at(-1))}`,
    `${rows} rows, ${lately} ${lately === 1 ? "picture" : "pictures"} in the last second`,
  ].join("\n");
}
