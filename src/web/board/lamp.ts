// In which light one sees a board. An app with a switch for the night says it. Without that, it goes with the device.

/** By day, or at night. */
export type Light = "day" | "night";

export class Lamp {
  /** What the app says. */
  said: Light | undefined;
  private readonly night = matchMedia("(prefers-color-scheme: dark)");
  private readonly onNew: () => void;

  /** `onNew` hears that all of the board has to be drawn anew. */
  constructor(said: Light | undefined, onNew: () => void, signal: AbortSignal) {
    [this.said, this.onNew] = [said, onNew];
    // Where the app says it, nothing changes along with the device.
    this.night.addEventListener("change", () => this.said ?? onNew(), { signal });
  }
  get isDark(): boolean {
    return this.said === undefined ? this.night.matches : this.said === "night";
  }
  set(light: Light | undefined): void {
    if (light !== this.said) {
      this.said = light;
      this.onNew();
    }
  }
}
