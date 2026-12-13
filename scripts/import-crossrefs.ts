import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import neo4j from "neo4j-driver";

/**
 * Separate from concept import. Loads verse-to-verse CROSS_REF weights from
 * the OpenBible cross-reference list vendored by trekhleb/bible-cross-references.
 * Sharing a concept does not create these edges.
 */

function findCrossRefFile(): string | null {
  const dir = path.resolve(process.cwd(), "data/raw/crossrefs");
  if (!fs.existsSync(dir)) return null;
  const text = fs.readdirSync(dir).find((name) => name.endsWith(".txt"));
  if (text) return path.join(dir, text);
  const zip = fs.readdirSync(dir).find((name) => name.endsWith(".zip"));
  if (!zip) return null;
  execFileSync("tar", ["-xf", path.join(dir, zip), "-C", dir], { stdio: "inherit" });
  const extracted = fs.readdirSync(dir).find((name) => name.endsWith(".txt"));
  return extracted ? path.join(dir, extracted) : null;
}

function expandRef(ref: string): string[] {
  const sameChapter = ref.match(/^((?:[1-3])?[A-Za-z]+\.\d+)\.(\d+)-\1\.(\d+)$/);
  if (sameChapter) {
    const start = Number(sameChapter[2]);
    const end = Number(sameChapter[3]);
    if (end < start || end - start > 80) return [];
    const verses: string[] = [];
    for (let verse = start; verse <= end; verse += 1) {
      verses.push(`${sameChapter[1]}.${verse}`);
    }
    return verses;
  }
  if (ref.includes("-")) return [];
  return [ref];
}

async function main() {
  const file = findCrossRefFile();
  if (!file) {
    throw new Error("Missing cross-reference file. Run `npm run data:fetch` first.");
  }

  const raw = fs.readFileSync(file, "utf8");
  const rows: { source: string; target: string; weight: number }[] = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.startsWith("From")) continue;
    const [source, target, votes] = line.split("\t");
    if (!source || !target || !source.includes(".")) continue;
    const weight = Number.parseInt(votes ?? "", 10);
    const sources = expandRef(source);
    const targets = expandRef(target);
    for (const from of sources) {
      for (const to of targets) {
        if (from === to) continue;
        rows.push({ source: from, target: to, weight: Number.isFinite(weight) ? weight : 0 });
      }
    }
  }
  console.log(`[crossrefs] Parsed ${rows.length} rows from ${path.basename(file)}`);

  const uri = process.env.NEO4J_URI || "bolt://localhost:7687";
  const user = process.env.NEO4J_USER || "neo4j";
  const password = process.env.NEO4J_PASSWORD || "graphbible123";
  const database = process.env.NEO4J_DATABASE || "neo4j";
  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  await driver.verifyConnectivity();

  const session = driver.session({ database });
  try {
    await session.executeWrite((tx) => tx.run(`MATCH ()-[r:CROSS_REF]->() DELETE r`));
  } finally {
    await session.close();
  }

  const batchSize = 2000;
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    const batch = driver.session({ database });
    try {
      await batch.executeWrite((tx) =>
        tx.run(
          `UNWIND $rows AS row
           MATCH (a:Verse {osisRef: row.source})
           MATCH (b:Verse {osisRef: row.target})
           MERGE (a)-[r:CROSS_REF]->(b)
           SET r.weight = row.weight`,
          { rows: chunk }
        )
      );
    } finally {
      await batch.close();
    }
    const done = Math.min(i + batchSize, rows.length);
    if (done === rows.length || done % 20000 === 0) {
      console.log(`  [CROSS_REF] ${done}/${rows.length}`);
    }
  }

  await driver.close();
  console.log("[crossrefs] Done");
}

main().catch((err) => {
  console.error("[crossrefs] Failed:", err);
  process.exit(1);
});
