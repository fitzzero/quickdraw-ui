// An app's own server with its finished files (`serve`), and with what a test of these needs beside them.
import { createServer, type ServerResponse } from "node:http";
import { join } from "node:path";
import { serve } from "@fitzzero/quickdraw-ui/node";
import { typeOf } from "#node/types";
import { begin } from "./finished-host";

/** So many seconds of one tone, as every browser can play them. It's larger than what a server keeps in its memory. */
export function soundOf(seconds: number): Buffer {
  const [rate, bytes] = [44_100, 2];
  const [head, size] = [Buffer.alloc(44), seconds * rate * bytes];
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + size, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  // Its samples as they are, and one after the other.
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * bytes, 28);
  head.writeUInt16LE(bytes, 32);
  head.writeUInt16LE(8 * bytes, 34);
  head.write("data", 36);
  head.writeUInt32LE(size, 40);
  const wave = Int16Array.from({ length: seconds * rate }, (_, k) => 3000 * Math.sin(k / 16));
  return Buffer.concat([head, Buffer.from(wave.buffer)]);
}

/** What sends the files of one version. */
export type Sends = ReturnType<typeof serve>;
export const versionIn = (folder: string): Sends => serve(join(folder, "dist"));
/**
 * What the browser gets for a file of another version, where a host does the worst that one of them does: a page, and a browser may keep it
 * for a year.
 */
export const isMissing: Sends = (_, response) => {
  response.writeHead(404, {
    "content-type": typeOf("a.html"),
    "cache-control": "public, max-age=31536000, immutable",
  });
  response.end("<!doctype html><title>Not found</title>");
};
/** So much of a sound comes on one line, in bytes, and then no more. So whoever wants to hear what is further behind has to ask for that part. */
const MOST = 1_000_000;
function sendSlowly(response: ServerResponse): void {
  const write = response.write.bind(response) as (part: Buffer) => boolean;
  let sent = 0;
  response.write = (part: Buffer) => {
    sent += part.length;
    // Then a stream waits until there is room again.
    return sent < MOST && write(part);
  };
}
/** An app's own server, with its data. In the middle of a deploy, a page and its files can come from two versions. */
export class Site {
  address = "";
  /** The paths that anybody has asked for, one after the other. What a browser has kept isn't among them. */
  readonly asked: string[] = [];
  pages: Sends;
  files: Sends;
  private readonly server = createServer((request, response) => {
    const [path = "/"] = (request.url ?? "/").split("?");
    this.asked.push(path);
    if (path.endsWith(".wav")) {
      sendSlowly(response);
    }
    const [, dish] = /^\/api\/dish\/(\d+)$/.exec(path) ?? [];
    if (dish === undefined) {
      this[path.startsWith("/assets/") ? "files" : "pages"](request, response);
    } else {
      response.end(`Dish ${dish}`);
    }
  });
  constructor(sends: Sends) {
    [this.pages, this.files] = [sends, sends];
  }
  /** From now on, everything is of this version. */
  deploy(sends: Sends): void {
    [this.pages, this.files] = [sends, sends];
  }
  async start(): Promise<void> {
    this.address = await begin(this.server);
  }
  stop(): void {
    this.server.close();
    this.server.closeAllConnections();
  }
}
