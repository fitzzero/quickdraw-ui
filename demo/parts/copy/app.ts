import { type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface State {
  readonly link: string;
  readonly isCopied: boolean;
}

function copyOf(
  { link, isCopied }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Invite.Share.Copy"> {
  return {
    says: isCopied ? "Copied" : "Copy the link",
    onPress: () => {
      // Without `https`, there's no clipboard, and somebody can refuse it.
      void navigator.clipboard?.writeText(link).then(
        () => set(() => ({ isCopied: true })),
        () => undefined,
      );
    },
    ...(isCopied && { onRead: () => set(() => ({ isCopied: false })) }),
  };
}

export const app: Screen<State> = {
  start: () => ({ link: "https://lists.example/groceries", isCopied: false }),
  show: (now, set) =>
    fill(Drawing, "Invite", {
      Link: now.link,
      Copy: copyOf(now, set),
    }),
};
