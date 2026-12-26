import { createPlayer } from "@fitzzero/quickdraw-ui/web";

const canvas = document.querySelector("canvas");
if (canvas === null) {
  throw new Error("The page has no canvas.");
}
const player = createPlayer(canvas);
const size = { width: 320, height: 200 };

function draw({ clientWidth, clientHeight }: HTMLCanvasElement): void {
  const x = (clientWidth - size.width) / 2;
  const y = (clientHeight - size.height) / 2;
  player.draw([{ x, y, ...size, radius: 24, color: 0x9775faff }]);
}

draw(canvas);
window.addEventListener("resize", () => {
  draw(canvas);
});
