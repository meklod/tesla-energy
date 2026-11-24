import { mkdir, readFile, writeFile } from "node:fs/promises";

const [page, worker] = await Promise.all([
    readFile(new URL("./app/index.html", import.meta.url), "utf8"),
    readFile(new URL("./worker/index.js", import.meta.url), "utf8"),
]);

const output = new URL("./dist/server/", import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL("index.js", output), `${worker}\nexport default createWorker(${JSON.stringify(page)});\n`);
