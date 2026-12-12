import { cp, mkdir, rm } from "node:fs/promises";

const output = new URL("./dist/", import.meta.url);
const publicFiles = [
  "index.html",
  "app.css",
  "app.js",
  "app-icon.svg",
  "i18n.js",
  "manifest.webmanifest",
  "service-catalog.js",
  "service-worker.js",
  "icons",
  "push",
];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of publicFiles) {
  await cp(new URL(`./${file}`, import.meta.url), new URL(`./dist/${file}`, import.meta.url), { recursive: true });
}
