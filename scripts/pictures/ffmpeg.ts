// Turns pictures of a page into files that a README can show. Browsers write no WebP that moves.
import { spawnSync } from "node:child_process";

/** Runs `ffmpeg`, which has to be on this machine, with `libwebp` in it. */
export function ffmpeg(args: readonly string[]): void {
  const { error, status } = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], {
    stdio: "inherit",
  });
  if (error || status !== 0) {
    throw new Error("ffmpeg couldn't do that. Is it installed, and does it know libwebp?");
  }
}
