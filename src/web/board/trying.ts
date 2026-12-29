// Trying a page that one has drawn. It grows out of its place on the board and lies over all of that, until one goes back to
// it. Meanwhile the board draws nothing, takes no key, and lets go of the graphics card. After that, it's as it was before.
import { statesNow } from "#board/states";
import { isPart } from "#bones/tree";
import type { Skin } from "#skin/skin";
import { Back } from "#web/board/back";
import type { Panel } from "#web/board/panel";
import { showPage } from "#web/board/sight";
import type { Stage } from "#web/board/stage";
import type { Surface } from "#web/board/surface";
import { placeSeen } from "#web/board/where-seen";
import type * as Part from "#web/try";

const WHAT = "Press on a page to try it.";
const WAIT = "One moment.";
const AGAIN = "That didn't load. Load this page again.";
/** Nobody has to read that something takes less time than this. */
const SOON = 400;

interface Around {
  readonly surface: Surface;
  readonly panel: Panel;
  readonly stage: Stage;
  /** Whatever still moves on the board is where it belongs. */
  readonly finish: () => void;
  /** What the board is drawn in right now, for the light and for the dark, or for the one that the app says. */
  readonly skin: () => Skin;
  readonly cover: number | undefined;
}
export class Trying {
  private readonly around: Around;
  private readonly signal: AbortSignal;
  private readonly back: Back;
  /** All that runs a page. It's only loaded once somebody chooses the tool. */
  private part: Promise<typeof Part> | undefined;
  private tried: Part.Tried | undefined;
  private layer = document.createElement("div");
  /** The page with which it began. */
  private first = "";
  /** The number of the last press. When something comes late for another one, nobody waits for that any more. */
  private turn = 0;

  constructor(around: Around, signal: AbortSignal) {
    [this.around, this.signal] = [around, signal];
    this.back = new Back((isShown) => this.leave(isShown), signal);
    const warm = window.setTimeout(() => this.prepare(true), SOON);
    signal.addEventListener("abort", () => clearTimeout(warm), { once: true });
  }

  /** Another tool is chosen. When it's this one, all that it takes is there by the time somebody presses. */
  prepare(isIdle = false): void {
    if (isIdle || this.isChosen) {
      this.load().catch(() => undefined);
    }
  }
  private get isChosen(): boolean {
    return this.around.surface.tools.chosen.does === "try";
  }
  private load(): Promise<typeof Part> {
    const part = (this.part ??= import("#web/try"));
    // The line can be back with the next press.
    part.catch(() => {
      this.part = undefined;
    });
    // So that the engine draws that page from the beginning, also when the line is gone by then. Without it, the browser does.
    import("#web/engine").catch(() => undefined);
    return part;
  }

  /** Tries the page at this address. When it leads to a box that lies on top of the page, that's open. */
  async open(path: string | undefined): Promise<void> {
    const { surface, panel } = this.around;
    const sheet = surface.sheetNamed(path?.split(".", 1)[0]);
    if (path === undefined || !sheet || isPart(sheet.box.kind)) {
      panel.say(WHAT);
      return;
    }
    this.turn += 1;
    const { turn } = this;
    const timer = window.setTimeout(() => panel.say(WAIT), SOON);
    const part = await this.load().catch(() => undefined);
    clearTimeout(timer);
    if (turn !== this.turn || this.tried || this.signal.aborted || !this.isChosen) {
      return;
    }
    if (!part) {
      panel.say(AGAIN);
    } else if (surface.has(path)) {
      panel.hush();
      this.begin(part, path);
    }
  }
  private begin({ tryPage }: typeof Part, path: string): void {
    const { surface, panel, stage, finish, skin, cover } = this.around;
    const [first = path] = path.split(".", 1);
    finish();
    [this.first, this.layer] = [first, document.createElement("div")];
    panel.lay(this.layer);
    this.tried = tryPage(this.layer, {
      ...{ tree: surface.copy.shown, page: path, skin: skin(), cover: { top: cover } },
      from: placeSeen(surface, first),
      stateOf: (at) => statesNow(surface.copy.shown, surface.states, at),
      leastOf: (name) => surface.sheetNamed(name)?.laid.least,
      onThere: () => {
        panel.hide(true);
        stage.sleep();
      },
      onLeave: () => this.leave(),
    });
    this.back.begin();
  }
  /** Back to the board, to the page that one is on by now. `isShown` says that one has seen the way back already. */
  private leave(isShown = false): void {
    const { tried, layer, first, around, back } = this;
    const { surface, panel, stage, finish } = around;
    if (!tried) {
      return;
    }
    this.tried = undefined;
    back.end();
    const at = tried.at();
    if (at !== first) {
      showPage(surface, at);
    }
    // From here on, whatever somebody does is for the board, also while the page is still on its way there.
    layer.inert = true;
    panel.hide(false);
    panel.free();
    surface.tools.rest();
    finish();
    const find = async (): Promise<ReturnType<typeof placeSeen>> => {
      await stage.rise();
      return isShown ? undefined : placeSeen(surface, at);
    };
    void tried.close(find).then(() => layer.remove());
  }

  /** Somebody has changed the drawing. */
  follow(to: (path: string) => string): void {
    const { tried, around, first } = this;
    if (!tried) {
      return;
    }
    const { surface } = around;
    const at = tried.at();
    this.first = to(first);
    if (!tried.show(surface.copy.shown, { to })) {
      // Before that, the board itself has to follow.
      queueMicrotask(() => {
        this.leave();
        surface.lose(at);
      });
    }
  }
  /** The board is drawn in something else now. */
  wear(): void {
    this.tried?.wear(this.around.skin());
  }
  close(): void {
    void this.tried?.close();
    this.tried = undefined;
    this.back.end();
  }
}
