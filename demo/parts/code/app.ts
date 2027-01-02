import { code, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

const SNIPPET = [
  "npm install --save-dev @fitzzero/quickdraw-ui esbuild typescript",
  "npx --no-install quickdraw-ui dev --open",
].join("\n");

interface State {
  readonly isCopied: boolean;
}

function sampleOf(
  { isCopied }: State,
  set: Setter<State>,
): Pick<Fill<typeof Drawing, "Guide">, "File" | "Copy" | "Line"> {
  return {
    File: "Terminal",
    Copy: {
      says: isCopied ? "Copied" : "Copy",
      onPress: () => {
        void navigator.clipboard?.writeText(SNIPPET).then(
          () => set(() => ({ isCopied: true })),
          () => undefined,
        );
      },
      ...(isCopied && { onRead: () => set(() => ({ isCopied: false })) }),
    },
    Line: code(SNIPPET),
  };
}

export const app: Screen<State> = {
  start: () => ({ isCopied: false }),
  show: (now, set) => fill(Drawing, "Guide", sampleOf(now, set)),
};
