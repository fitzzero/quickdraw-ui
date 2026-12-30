// One file of a finished app, as a server sends it: packed in the way that a browser can read, a part of it, or only that it's still the same.
import { createHash } from "node:crypto";
import { createReadStream, readFileSync, type Stats } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream";
import { promisify } from "node:util";
import { brotliCompress, gzipSync } from "node:zlib";
import { typeOf } from "#node/types";

const MB = 1024 * 1024;
/** What is smaller takes one step on the line anyway, packed or not. */
const TINY = 500;
/** Letters, sounds, films and most pictures are packed already. */
const isText = (type: string): boolean =>
  /^text\/|[/+](?:json|xml|wasm)\b|^font\/[ot]tf/.test(type);

type Way = "br" | "gzip";
/** The ways that a browser can read, the smallest one first: "gzip, br;q=0.5" names both of them, and "br;q=0" none. */
function waysIn(accepted: string): readonly Way[] {
  const all = accepted.split(",").map((one) => one.trim().split(/\s*;\s*q=/));
  return (["br", "gzip"] as const).filter((way) =>
    all.some(([name, weight = "1"]) => name === way && Number(weight) > 0),
  );
}
/** Which part somebody wants: `bytes=0-99`, `bytes=100-`, or the last 100 with `bytes=-100`. */
function partOf(
  range: string,
  size: number,
): readonly [from: number, to: number] | "beyond" | undefined {
  const [, first = "", last = ""] = /^bytes=(\d*)-(\d*)$/.exec(range) ?? [];
  const [from, to] =
    first === ""
      ? [Math.max(0, size - Number(last)), size - 1]
      : [Number(first), last === "" ? size - 1 : Math.min(Number(last), size - 1)];
  // Whoever wants several parts at once, or one that ends before it begins, gets all of it.
  if (first + last === "" || (last !== "" && Number(last) < Number(first))) {
    return undefined;
  }
  return from < size ? [from, to] : "beyond";
}

export class File {
  readonly type: string;
  private readonly path: string;
  private readonly size: number;
  /** A text goes out packed, and always as a whole. Of anything else, somebody can also want a part. */
  private readonly isText: boolean;
  /** Whoever has one with this mark already needs no other. */
  private readonly mark: string;
  /** Nothing, when it stays on the disk. */
  private readonly all: Buffer | undefined;
  private readonly packed = new Map<Way, Buffer>();

  /** `room` is how much of what is no text may still stay in here, so nobody's pictures take all of a small machine. */
  constructor(path: string, { size, mtimeMs }: Stats, room: number) {
    this.type = typeOf(path);
    [this.path, this.size, this.isText] = [path, size, isText(this.type)];
    this.all =
      size <= (this.isText ? 10 * MB : Math.min(MB, room)) ? readFileSync(path) : undefined;
    const says = this.all ?? `${path} ${size} ${mtimeMs}`;
    const mark = createHash("sha256").update(says).digest("base64url").slice(0, 20);
    // The same for all ways to pack a text, and that's what a "W/" says.
    this.mark = `${this.isText ? "W/" : ""}"${mark}"`;
    if (this.canPack) {
      // For all files of an app together, that takes a tenth of a second.
      this.packed.set("gzip", gzipSync(this.all ?? "", { level: 9 }));
    }
  }
  /** So much of the room it takes. */
  get takes(): number {
    return this.all && !this.isText ? this.size : 0;
  }
  private get canPack(): boolean {
    return this.isText && this.all !== undefined && this.size > TINY;
  }
  /** A tenth smaller than the other way. But it takes thirty times as long, so nobody waits for it. */
  async pack(): Promise<void> {
    if (this.canPack) {
      const packed = await promisify<Buffer, Buffer>(brotliCompress)(this.all ?? Buffer.of());
      this.packed.set("br", packed);
    }
  }
  /** What stands in the lists is said already. */
  send(request: IncomingMessage, response: ServerResponse, status: number): void {
    const { mark, isText: isPacked } = this;
    response.setHeader("etag", mark);
    if (isPacked) {
      response.appendHeader("vary", "Accept-Encoding");
    } else {
      response.setHeader("accept-ranges", "bytes");
    }
    // "Not found" stays that, also for whoever has it already.
    if (status === 200 && request.headers["if-none-match"]?.split(/\s*,\s*/).includes(mark)) {
      response.writeHead(304).end();
    } else if (isPacked) {
      this.sendText(request, response, status);
    } else {
      this.sendPart(request, response, status);
    }
  }
  private sendText(request: IncomingMessage, response: ServerResponse, status: number): void {
    const ways = waysIn(String(request.headers["accept-encoding"] ?? ""));
    const way = ways.find((one) => this.packed.has(one));
    const packed = way && this.packed.get(way);
    response.writeHead(status, {
      "content-length": packed?.length ?? this.size,
      ...(way && { "content-encoding": way }),
    });
    this.end(request, response, packed);
  }
  private sendPart(request: IncomingMessage, response: ServerResponse, status: number): void {
    const { size, mark } = this;
    const { range = "", "if-range": of = mark } = request.headers;
    const isAsked = request.method === "GET" && status === 200 && of === mark;
    const part = isAsked ? partOf(range, size) : undefined;
    if (part === "beyond") {
      response.writeHead(416, { "content-range": `bytes */${size}` }).end();
      return;
    }
    const [from, to] = part ?? [0, size - 1];
    response.writeHead(part ? 206 : status, {
      "content-length": to - from + 1,
      ...(part && { "content-range": `bytes ${from}-${to}/${size}` }),
    });
    this.end(request, response, this.all?.subarray(from, to + 1), from, to);
  }
  /** Sends this, or what lies between these two places on the disk. */
  private end(
    { method }: IncomingMessage,
    response: ServerResponse,
    bytes = this.all,
    from = 0,
    to = this.size - 1,
  ): void {
    if (method === "HEAD" || bytes) {
      response.end(method === "HEAD" ? undefined : bytes);
      return;
    }
    // When one of the two breaks, this ends the other one as well: somebody can have taken the file away since then, and most people leave
    // before a film is over. The file would stay open otherwise.
    pipeline(createReadStream(this.path, { start: from, end: to }), response, () => undefined);
  }
}
