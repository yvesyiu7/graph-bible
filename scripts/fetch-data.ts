import { execFileSync } from "node:child_process";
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
  execFileSync("git", ["clone", "--depth", "1", repoUrl, target], { stdio: "inherit" });
}

function download(url: string, dest: string) {
  if (fs.existsSync(dest)) {
    console.log(`[fetch-data] already exists ${dest}`);
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  console.log(`[fetch-data] Downloading ${url}`);
  execFileSync("curl.exe", ["-fsSL", "-o", dest, url], { stdio: "inherit" });
}

ensureRepo("theographic", "https://github.com/robertrouse/theographic-bible-metadata.git");
ensureRepo("cuv", "https://github.com/Ezra-Zhao/bible-cuv-dataset.git");

const stepDir = path.join(rawDir, "stepbible");
const stepBase =
  "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/Translators%20Amalgamated%20OT%2BNT";
const stepFiles = [
  "TAGNT Act-Rev - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt",
  "TAGNT Mat-Jhn - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt",
  "TAHOT Gen-Deu - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
  "TAHOT Isa-Mal - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
  "TAHOT Job-Sng - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
  "TAHOT Jos-Est - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
];
for (const name of stepFiles) {
  download(`${stepBase}/${encodeURIComponent(name)}`, path.join(stepDir, name));
}

download(
  "https://raw.githubusercontent.com/trekhleb/bible-cross-references/main/data/raw/openbible-cross-references.zip",
  path.join(rawDir, "crossrefs", "openbible-cross-references.zip")
);

console.log("[fetch-data] Done.");
