// The window of a page that somebody tries: a shadow root of its own, with the room for the page and what stands around it.
import { isDark } from "#skin/shades";
import { inDark, inLight, type Skin } from "#skin/skin";
import { css } from "#twin/color";
import { tintOf, writeTint } from "#web/board/tint";
import { Edge } from "#web/try/edge";
import { Frame } from "#web/try/frame";
import { STYLE } from "#web/try/style";

export class Shell {
  readonly host = document.createElement("div");
  readonly root = this.host.attachShadow({ mode: "open" });
  readonly frame = new Frame();
  readonly edge: Edge;
  private readonly night = matchMedia("(prefers-color-scheme: dark)");
  private skin: Skin;

  constructor(
    home: HTMLElement,
    { skin, cover = 0 }: { readonly skin: Skin; readonly cover?: number | undefined },
    onBack: (() => void) | undefined,
    signal: AbortSignal,
  ) {
    const { host, root, frame, night } = this;
    [this.skin, this.edge] = [skin, new Edge(onBack)];
    const style = document.createElement("style");
    style.textContent = STYLE;
    host.style.setProperty("--cover", `${cover}px`);
    root.append(style, frame.ground, frame.room, ...this.edge.elements);
    this.paint(skin);
    night.addEventListener("change", () => this.paint(this.skin), { signal });
    home.append(host);
  }
  /** Everything around the page has the colors of the board. */
  paint(skin: Skin): void {
    this.skin = skin;
    const { host, night } = this;
    // A skin with one side stays in that one, whatever the device says.
    const isNight = skin.dark ? night.matches : isDark(skin.paper);
    const now = isNight ? inDark(skin) : inLight(skin);
    writeTint(host, tintOf(now, isNight));
    host.style.setProperty("--paper", css(now.paper.ground));
  }
}
