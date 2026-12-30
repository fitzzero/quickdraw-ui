// The app's own server, behind `quickdraw-ui dev`: who somebody is, the names of the dishes, and a socket.
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export class Theirs {
  private server: Server | undefined;
  private port = 0;
  get address(): string {
    return `http://localhost:${this.port}`;
  }
  async start(): Promise<void> {
    const server = createServer((request, response) => {
      const { method, url = "", headers } = request;
      const [, id] = /^\/api\/dish\/(\d+)$/.exec(url) ?? [];
      if (id !== undefined) {
        response.writeHead(Number(id) > 60 ? 404 : 200).end(`Dish ${id}`);
      } else if (url === "/auth/sign-in" && method === "POST") {
        // As servers do that keep others from signing somebody in: only a page at the same address may ask.
        const isOwn = headers.origin === `http://${headers.host}`;
        response.writeHead(isOwn ? 204 : 403, { "set-cookie": "me=Ada; Path=/; HttpOnly" }).end();
      } else if (url === "/api/me") {
        response.end(/me=(\w+)/.exec(headers.cookie ?? "")?.[1] ?? "nobody");
      } else {
        response.writeHead(404).end("theirs");
      }
    });
    server.on("upgrade", ({ headers }, socket) => {
      const key = `${headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`;
      const accept = createHash("sha1").update(key).digest("base64");
      socket.on("error", () => undefined);
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
      );
      // One word that somebody sends comes back. It's short, so its length is one number, and four hide what is in it.
      socket.on("data", (frame: Buffer) => {
        const words = frame.subarray(6).map((letter, k) => letter ^ (frame[2 + (k % 4)] ?? 0));
        socket.write(Buffer.concat([Buffer.from([0x81, words.length]), words]));
      });
    });
    await once(server.listen(this.port, "localhost"), "listening");
    this.port = (server.address() as AddressInfo).port;
    this.server = server;
  }
  stop(): void {
    this.server?.close();
    this.server?.closeAllConnections();
  }
}
