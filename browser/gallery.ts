// A small server with pictures for a test, on an address of its own, as in most apps. All of them are drawn right here, and
// nobody is to be seen in any. It can take its time, and forget what a browser wants to hear before a page may
// draw one.
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { crc32, deflateSync } from "node:zlib";

type Pixel = readonly [red: number, green: number, blue: number, alpha: number];

/** A picture with these colors, as the bytes of a PNG. */
export function png(wide: number, high: number, at: (x: number, y: number) => Pixel): Buffer {
  const rows = Buffer.alloc((wide * 4 + 1) * high);
  for (let y = 0; y < high; y++) {
    for (let x = 0; x < wide; x++) {
      rows.set(at(x, y).map(Math.round), y * (wide * 4 + 1) + 1 + x * 4);
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(wide, 0);
  head.writeUInt32BE(high, 4);
  head.set([8, 6], 8);
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    ...[chunk("IHDR", head), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))],
  ]);
}
const svg = (size: string, inside: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${size}>${inside}</svg>`;
const HILLS = `<path fill="#bfe0ea" d="M0 0h48v48H0z"/><circle cx="33" cy="13" r="7" fill="#fff6d8"/><path fill="#3a7d5c" d="M0 30l14-12 12 14 8-6 14 10v12H0z"/><path fill="#173f35" d="M0 40l20-6 28 8v6H0z"/>`;

/** By their names, each with its type. A photo runs from color to color, with fine lines and a sharp edge in it. */
const PICTURES: Readonly<Record<string, readonly [type: string, body: Buffer | string]>> = {
  photo: [
    "image/png",
    png(320, 213, (x, y) => {
      const isHill = y > 120 + 40 * Math.sin(x / 40);
      const wave = 20 * Math.sin(x / 9) * Math.cos(y / 7);
      return isHill
        ? [40 + x / 6, 90 + wave, 60 + y / 5, 255]
        : [230 - y / 2, 170 + x / 8 + wave, 190 + wave, 255];
    }),
  ],
  // One sees through its corners, and only half through its ring.
  clear: [
    "image/png",
    png(200, 200, (x, y) => {
      const far = Math.hypot(x - 90, y - 110);
      return far < 50 ? [214, 72, 40, 255] : far < 88 ? [30, 90, 190, 128] : [0, 0, 0, 0];
    }),
  ],
  // This one doesn't say how large it is, only how wide it is for its height.
  drawn: ["image/svg+xml", svg('viewBox="0 0 48 48"', HILLS)],
  banner: ["image/svg+xml", svg('viewBox="0 6 48 30"', HILLS)],
  sized: ["image/svg+xml", svg('width="48" height="48" viewBox="0 0 48 48"', HILLS)],
};

export class Gallery {
  /** How often somebody has asked for each address. */
  readonly asked = new Map<string, number>();
  private waiting: { readonly url: string; readonly go: () => void }[] = [];
  private readonly server: Server;
  private isHeld = false;

  constructor() {
    this.server = createServer(({ url = "" }, answer) => this.answer(url, answer));
  }
  async open(): Promise<this> {
    await new Promise<void>((then) => {
      this.server.listen(0, "127.0.0.1", then);
    });
    return this;
  }
  /** Where a picture is. With another number, the same one has another address. `closed` says that no page may draw it. */
  at(name: string, number?: number, isClosed = false): string {
    const { port } = this.server.address() as AddressInfo;
    return `http://127.0.0.1:${port}/${name}?${number ?? ""}${isClosed ? "closed" : ""}`;
  }
  /** From here on nobody gets an answer, until `letGo`. */
  hold(): void {
    this.isHeld = true;
  }
  /** Everybody who waits gets one now, at the same moment. With an address, only those who wait for that one. */
  letGo(address?: string): void {
    this.isHeld &&= address !== undefined;
    const isIt = ({ url }: { readonly url: string }): boolean => address?.endsWith(url) ?? true;
    const [now, later] = [this.waiting.filter(isIt), this.waiting.filter((one) => !isIt(one))];
    this.waiting = later;
    for (const { go } of now) {
      go();
    }
  }
  close(): void {
    this.letGo();
    this.server.closeAllConnections();
    this.server.close();
  }
  private answer(url: string, answer: ServerResponse): void {
    this.asked.set(url, (this.asked.get(url) ?? 0) + 1);
    const go = (): void => {
      const [name = "", query = ""] = url.slice(1).split("?");
      const [type, body] = PICTURES[name] ?? [];
      const isOpen = !query.endsWith("closed");
      answer.writeHead(body ? 200 : 404, {
        ...(type && { "content-type": type }),
        ...(isOpen && { "access-control-allow-origin": "*" }),
      });
      answer.end(body);
    };
    if (this.isHeld) {
      this.waiting.push({ url, go });
    } else {
      go();
    }
  }
}
