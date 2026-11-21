import { readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { join, relative } from "node:path";

async function findJavaScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => findJavaScriptFiles(join(directory, entry.name))),
  );
  return [
    ...entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
      .map((entry) => join(directory, entry.name)),
    ...nested.flat(),
  ];
}

const files = [
  ...(await findJavaScriptFiles("src")),
  ...(await findJavaScriptFiles("test")),
];
let hasErrors = false;

for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    hasErrors = true;
    process.stderr.write(result.stderr || `Syntax check failed: ${relative(".", file)}\n`);
  }
}

if (hasErrors) {
  process.exitCode = 1;
} else {
  console.info(`[stagepass-api] Syntax valid in ${files.length} JavaScript files`);
}
