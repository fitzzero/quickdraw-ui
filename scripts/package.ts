// What npm gets, into npm/, and a try of it in an empty app. So nobody publishes what nobody has tried.
// .github/workflows/publish.yml sends that folder out with each release: docs/releasing.md has all of it.
import { makePackage } from "./package/make";
import { tryPackage } from "./package/stranger";

const TO = "npm";
const inMb = (bytes: number): string => `${(bytes / 1024 ** 2).toFixed(1)} MB`;

const { name, version } = makePackage(TO);
const { packed, parts, app } = await tryPackage(TO);
const download = `${inMb(packed.size)} to download, ${inMb(packed.unpackedSize)} on the disk`;
console.log(`${TO}/ has ${name} ${version}: ${packed.files.length} files, ${download}.`);
const [first, later] = [app.first, app.later].map(
  ({ compressed }) => `${compressed.toFixed(1)} KB`,
);
console.log(
  `An empty app took it: all ${parts} parts work there. The README's app is ${first}, and ${later} come behind its page.`,
);
