import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rawDir = path.resolve(process.cwd(), "data/raw");
fs.mkdirSync(rawDir, { recursive: true });

function ensureRepo(dirName: string, repoUrl: string) {
  const target = path.join(rawDir, dirName);
  if (fs.existsSync(target)) {
    console.log(`[fetch-data] ${dirName} already exists at ${target}`);
    return;
  }
  console.log(`[fetch-data] Cloning ${repoUrl} -> ${target}`);
  execSync(`git clone --depth 1 ${repoUrl} "${target}"`, { stdio: "inherit" });
}

ensureRepo("theographic", "https://github.com/robertrouse/theographic-bible-metadata.git");
ensureRepo("cuv", "https://github.com/Ezra-Zhao/bible-cuv-dataset.git");

console.log("[fetch-data] Done.");
