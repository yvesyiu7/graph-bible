import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import neo4j, { Driver } from "neo4j-driver";
import { CONCEPT_SOURCE, CONCEPTS, allLemmas, lemmaConceptId } from "./concepts";
import { scanStepFile } from "./step-scan";

function env() {
  return {
    uri: process.env.NEO4J_URI || "bolt://localhost:7687",
    user: process.env.NEO4J_USER || "neo4j",
    password: process.env.NEO4J_PASSWORD || "graphbible123",
    database: process.env.NEO4J_DATABASE || "neo4j",
  };
}

async function connect() {
  const { uri, user, password, database } = env();
  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  await driver.verifyConnectivity();
  return { driver, database };
}

async function writeBatch(
  driver: Driver,
  database: string,
  cypher: string,
  rows: Record<string, unknown>[],
  label: string
) {
  const batchSize = 2000;
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    const session = driver.session({ database });
    try {
      await session.executeWrite((tx) => tx.run(cypher, { rows: chunk }));
    } finally {
      await session.close();
    }
    const done = Math.min(i + batchSize, rows.length);
    if (done === rows.length || done % 10000 === 0) {
      console.log(`  [${label}] ${done}/${rows.length}`);
    }
  }
}

/** Refresh Concept, Lemma wording, REALIZES, and CONTRASTS from scripts/concepts.ts. */
export async function syncConceptGlossary(driver: Driver, database: string) {
  const lemmas = allLemmas();
  const lemmaIds = lemmas.map((lemma) => lemma.strong);
  const conceptIds = CONCEPTS.map((concept) => concept.id);
  const session = driver.session({ database });
  try {
    await session.executeWrite((tx) =>
      tx.run(
        `CREATE CONSTRAINT concept_id IF NOT EXISTS FOR (c:Concept) REQUIRE c.id IS UNIQUE`
      )
    );
    await session.executeWrite((tx) =>
      tx.run(`CREATE CONSTRAINT lemma_id IF NOT EXISTS FOR (l:Lemma) REQUIRE l.id IS UNIQUE`)
    );

    await session.executeWrite((tx) =>
      tx.run(
        `UNWIND $rows AS row
         MERGE (c:Concept {id: row.id})
         SET c.name = row.name,
             c.nameZh = row.nameZh,
             c.description = $source`,
        {
          rows: CONCEPTS.map((concept) => ({
            id: concept.id,
            name: concept.name,
            nameZh: concept.nameZh,
          })),
          source: CONCEPT_SOURCE,
        }
      )
    );

    await session.executeWrite((tx) =>
      tx.run(
        `UNWIND $rows AS row
         MERGE (l:Lemma {id: row.strong})
         SET l.name = row.surface,
             l.surface = row.surface,
             l.strong = row.strong,
             l.language = row.language,
             l.pos = row.pos,
             l.gloss = row.gloss,
             l.nameZh = null,
             l.description = row.gloss + ' · ' + $source`,
        {
          rows: lemmas.map((lemma) => ({
            strong: lemma.strong,
            surface: lemma.surface,
            language: lemma.language,
            pos: lemma.pos,
            gloss: lemma.gloss,
          })),
          source: CONCEPT_SOURCE,
        }
      )
    );

    await session.executeWrite((tx) =>
      tx.run(
        `MATCH (l:Lemma) WHERE NOT l.id IN $ids DETACH DELETE l`,
        { ids: lemmaIds }
      )
    );
    await session.executeWrite((tx) =>
      tx.run(
        `MATCH (c:Concept) WHERE NOT c.id IN $ids DETACH DELETE c`,
        { ids: conceptIds }
      )
    );
    await session.executeWrite((tx) => tx.run(`MATCH ()-[r:REALIZES]->() DELETE r`));
    await session.executeWrite((tx) => tx.run(`MATCH ()-[r:CONTRASTS]->() DELETE r`));

    await session.executeWrite((tx) =>
      tx.run(
        `UNWIND $rows AS row
         MATCH (l:Lemma {id: row.strong})
         MATCH (c:Concept {id: row.conceptId})
         MERGE (l)-[:REALIZES]->(c)`,
        {
          rows: lemmas.map((lemma) => ({
            strong: lemma.strong,
            conceptId: lemma.conceptId,
          })),
        }
      )
    );

    const contrasts = CONCEPTS.flatMap((concept) =>
      concept.contrasts.map((target) => ({ source: concept.id, target }))
    );
    await session.executeWrite((tx) =>
      tx.run(
        `UNWIND $rows AS row
         MATCH (a:Concept {id: row.source})
         MATCH (b:Concept {id: row.target})
         MERGE (a)-[:CONTRASTS]->(b)`,
        { rows: contrasts }
      )
    );
  } finally {
    await session.close();
  }

  console.log(
    `[concepts] Glossary synced: ${CONCEPTS.length} concepts, ${lemmas.length} lemmas, ${CONCEPTS.reduce((n, c) => n + c.contrasts.length, 0)} contrasts`
  );
}

export function stepTextFiles(): string[] {
  const dir = path.resolve(process.cwd(), "data/raw/stepbible");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".txt"))
    .map((name) => path.join(dir, name));
}

/** Rebuild USES from STEP tagged texts, then CO_OCCURS for concepts sharing a verse. */
export async function rebuildVerseLinks(driver: Driver, database: string) {
  const files = stepTextFiles();
  if (files.length === 0) {
    console.log("[concepts] No STEP texts in data/raw/stepbible. USES left unchanged. Run npm run data:fetch.");
    return;
  }

  const uses: { osisRef: string; strong: string }[] = [];
  const verseConcepts = new Map<string, Set<string>>();

  for (const file of files) {
    console.log(`[concepts] Scanning ${path.basename(file)}`);
    const rows = await scanStepFile(file);
    console.log(`  [scan] ${rows.length} concept-lemma hits`);
    for (const row of rows) {
      uses.push(row);
      const conceptId = lemmaConceptId(row.strong);
      if (!conceptId) continue;
      const set = verseConcepts.get(row.osisRef) ?? new Set<string>();
      set.add(conceptId);
      verseConcepts.set(row.osisRef, set);
    }
  }

  const session = driver.session({ database });
  try {
    await session.executeWrite((tx) => tx.run(`MATCH ()-[r:USES]->() DELETE r`));
    await session.executeWrite((tx) => tx.run(`MATCH ()-[r:CO_OCCURS]->() DELETE r`));
  } finally {
    await session.close();
  }

  await writeBatch(
    driver,
    database,
    `UNWIND $rows AS row
     MATCH (v:Verse {osisRef: row.osisRef})
     MATCH (l:Lemma {id: row.strong})
     MERGE (v)-[:USES]->(l)`,
    uses,
    "USES"
  );

  const pairCounts = new Map<string, { source: string; target: string; verseCount: number }>();
  for (const concepts of verseConcepts.values()) {
    const ids = Array.from(concepts).sort();
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const key = `${ids[i]}|${ids[j]}`;
        const existing = pairCounts.get(key);
        if (existing) existing.verseCount += 1;
        else pairCounts.set(key, { source: ids[i], target: ids[j], verseCount: 1 });
      }
    }
  }

  const pairs = Array.from(pairCounts.values());
  await writeBatch(
    driver,
    database,
    `UNWIND $rows AS row
     MATCH (a:Concept {id: row.source})
     MATCH (b:Concept {id: row.target})
     MERGE (a)-[r:CO_OCCURS]->(b)
     SET r.verseCount = row.verseCount`,
    pairs,
    "CO_OCCURS"
  );
  console.log(`[concepts] USES rows scanned: ${uses.length}. CO_OCCURS pairs: ${pairs.length}`);
}
