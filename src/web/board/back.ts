// The back button of a browser or of a phone, for something that lies over all of the board. It takes that away first, and
// nobody leaves the page for it.

/** An app and its router keep things of their own in an entry of the history. This stands beside those. */
const OURS = "quickdraw-over";
const isOurs = (): boolean => {
  const state: unknown = history.state;
  return typeof state === "object" && state !== null && OURS in state;
};

export class Back {
  private isOn = false;
  /** One of our own steps back is on its way. Nobody has pressed a button for that. */
  private isGoing = false;

  /** `isShown` says that the browser has already shown the way back, as an iPhone does under the finger. */
  constructor(onBack: (isShown: boolean) => void, signal: AbortSignal) {
    const heard = ({ hasUAVisualTransition }: PopStateEvent): void => {
      if (this.isGoing) {
        this.isGoing = false;
        if (this.isOn) {
          this.enter();
        }
      } else if (this.isOn && !isOurs()) {
        this.isOn = false;
        onBack(hasUAVisualTransition);
      }
    };
    window.addEventListener("popstate", heard, { signal });
  }
  begin(): void {
    this.isOn = true;
    // A browser takes a step back a little later, and from wherever one is by then. So a new entry waits for that.
    if (!this.isGoing) {
      this.enter();
    }
  }
  private enter(): void {
    const before: unknown = history.state;
    if (isOurs()) {
      // Somebody has loaded the page anew, and the browser has kept the entry from before.
      return;
    }
    try {
      history.pushState({ ...(typeof before === "object" && before), [OURS]: true }, "");
    } catch {
      // A browser lets nobody do this too often. Then the button does what it always does.
    }
  }
  /** It's gone already. So the way back mustn't have a step that does nothing. */
  end(): void {
    if (this.isOn && isOurs() && !this.isGoing) {
      this.isGoing = true;
      history.back();
    }
    this.isOn = false;
  }
}
