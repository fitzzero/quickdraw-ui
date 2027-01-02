// The lab as a page. What it shows follows from the address. Its list and its switches are a drawing like any other, and the
// browser draws that one: whatever lies over the looks, such as the list on a phone, has to be HTML as they are.
import { addressOf, type Asked, askedBy } from "#lab/address";
import { aloneFor, asksIn, looksFor } from "#lab/alone";
import { type Look, wordsOf } from "#lab/looks";
import { type App, appOf, isForPhone, type Piece } from "#lab/pieces";
import { Around } from "#web/lab/around";
import type { Now, Open } from "#web/lab/now";
import type { LabOptions } from "#web/lab/options";
import { seenFor } from "#web/lab/seen";
import { Shown } from "#web/lab/shown";
import { STYLE } from "#web/lab/style";

/** A window that isn't as wide as this gets the page for a phone. */
const NARROW = 700;

export class LabPage {
  private readonly over = new AbortController();
  private readonly host = document.createElement("div");
  private readonly app: App;
  private readonly options: LabOptions;
  private readonly around: Around;
  private readonly shown = new Shown();
  private readonly known = new Map<string, readonly Look[]>();
  private readonly asks = new Map<string, string>();
  private readonly watcher = new ResizeObserver(() => this.fit());
  private isPhone: boolean;
  private asked: Asked;
  /** What somebody has typed to find something, and what is open. That's in no address. */
  private words = "";
  private open: Open;

  constructor(element: HTMLElement, options: LabOptions) {
    const { host, over } = this;
    this.options = options;
    this.app = appOf(options.drawings);
    const [style, page] = [document.createElement("style"), document.createElement("div")];
    style.textContent = STYLE;
    host.attachShadow({ mode: "open" }).append(style, page);
    element.append(host);
    this.isPhone = host.clientWidth < NARROW;
    this.asked = this.read();
    this.around = new Around(page, this.isPhone, () => this.now, {
      find: (words) => this.turn({ words }),
      turn: (open) => this.turn({ open }),
      go: (address) => {
        location.hash = address;
      },
    });
    this.show();
    this.around.find();
    addEventListener("hashchange", () => this.go(), { signal: over.signal });
    host.addEventListener("keydown", (event) => this.key(event), { signal: over.signal });
    this.watcher.observe(host);
  }

  /**
   * Whoever comes without an address gets the first part, on such a device as theirs. And whoever asks for a page or a part by
   * the name that it has on a phone gets it there. From then on, that's in the address.
   */
  private read(): Asked {
    const asked = askedBy(location.hash);
    const { app, isPhone } = this;
    const isAnew = asked.piece === "";
    const own = isAnew ? app.pieces[0] : app.called(asked.piece);
    if (!own || !(isAnew || isForPhone(own, asked.piece))) {
      return asked;
    }
    const device = isPhone || !isAnew ? "phone" : "desk";
    const start: Asked = { ...asked, piece: own.key, device };
    history.replaceState(history.state, "", addressOf(start));
    return start;
  }
  private go(): void {
    const { asked: before, open } = this;
    this.asked = this.read();
    const isSame = this.asked.piece === before.piece;
    // Whoever has opened the switches on a phone may want to press several of them.
    this.turn({ open: isSame && open === "choices" ? open : undefined });
    this.show();
    if (!isSame) {
      this.around.find();
    }
  }
  private get piece(): Piece | undefined {
    return this.app.called(this.asked.piece);
  }
  /** All looks of one of them, on the device that somebody has asked for. Nobody wants to wait for those of all others twice. */
  private looksOf(piece: Piece): readonly Look[] {
    const { app, known, asked } = this;
    const { device } = asked;
    const key = `${piece.key} on a ${device}`;
    const looks = known.get(key) ?? looksFor(app, piece, aloneFor(piece, device));
    known.set(key, looks);
    return looks;
  }
  private asksOf(piece: Piece): string {
    const { asks, asked } = this;
    const key = `${piece.key} on a ${asked.device}`;
    const known = asks.get(key);
    if (known !== undefined) {
      return known;
    }
    const text = asksIn(aloneFor(piece, asked.device));
    asks.set(key, text);
    return text;
  }
  private get now(): Now {
    const { app, asked, piece, words, open, options } = this;
    return {
      ...{ app, asked, piece, words, open, home: options.home },
      look: piece && this.looksOf(piece).find((one) => wordsOf(one) === asked.look),
      asks: piece ? this.asksOf(piece) : "",
      looksOf: (one) => this.looksOf(one),
      skins: Object.keys(options.skins ?? {}),
    };
  }
  /** Somebody types what they look for, or opens something. The looks stay as they are. */
  private turn(next: { readonly words?: string; readonly open?: Open }): void {
    this.words = next.words ?? this.words;
    this.open = "open" in next ? next.open : this.open;
    this.around.show();
    if (next.open === "choices") {
      this.around.reach();
    }
  }
  private show(): void {
    const { asked, now, options, around, shown } = this;
    const { room } = around;
    const { piece, look } = now;
    const how = { asked, look, room, skins: options.skins };
    shown.show(room, piece && seenFor(piece, { ...how, looks: this.looksOf(piece) }), asked);
  }
  private fit(): void {
    const isPhone = this.host.clientWidth < NARROW;
    if (isPhone !== this.isPhone) {
      [this.isPhone, this.open] = [isPhone, undefined];
      this.around.turn(isPhone);
      this.show();
    }
  }
  /** From one look alone back to all of them. A dialog or a menu in it has taken its own Escape before. */
  private key({ key, defaultPrevented }: KeyboardEvent): void {
    if (key === "Escape" && !defaultPrevented && this.asked.look !== undefined) {
      location.hash = addressOf({ ...this.asked, look: undefined });
    }
  }

  close(): void {
    this.over.abort();
    this.watcher.disconnect();
    this.shown.close();
    this.around.close();
    this.host.remove();
  }
}
