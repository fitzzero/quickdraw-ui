// A host for plain files, as many are: what isn't there gets the 404.html. And one rule leads /api to somebody's own server.
import { once } from "node:events";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { typeOf } from "#node/types";

export async function begin(server: Server): Promise<string> {
  await once(server.listen(0, "localhost"), "listening");
  return `http://localhost:${(server.address() as AddressInfo).port}`;
}
/** An address that nobody has right now. */
export async function freeAddress(): Promise<string> {
  const server = createServer();
  const address = await begin(server);
  await once(server.close(), "close");
  return address;
}

export class Host {
  site = "";
  private readonly folder: string;
  private readonly api: string;
  private readonly server = createServer(({ url = "/" }, response) => {
    void this.answer(url).then(([status, name, body]) =>
      response.writeHead(status, { "content-type": typeOf(name) }).end(body),
    );
  });
  constructor(folder: string, api: string) {
    [this.folder, this.api] = [folder, api];
  }
  private async answer(url: string): Promise<readonly [number, string, string | Buffer]> {
    if (url.startsWith("/api/")) {
      const heard = await fetch(this.api + url);
      return [heard.status, "a.json", await heard.text()];
    }
    const isThere = (file: string): boolean => existsSync(file) && statSync(file).isFile();
    const file = join(this.folder, url === "/" ? "index.html" : url);
    if (isThere(file)) {
      return [200, file, readFileSync(file)];
    }
    // An app with one page has none, and a browser may ask for an icon that it doesn't have.
    const instead = join(this.folder, "404.html");
    return [404, instead, isThere(instead) ? readFileSync(instead) : ""];
  }
  async start(): Promise<void> {
    this.site = await begin(this.server);
  }
  stop(): void {
    this.server.close();
    this.server.closeAllConnections();
  }
}
