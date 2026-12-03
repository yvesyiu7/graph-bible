import "dotenv/config";
import neo4j from "neo4j-driver";
import { PERSON_ZH_MAP, PLACE_ZH_MAP } from "./zh-glossary";
import { EVENT_ZH_MAP, GROUP_ZH_MAP } from "./zh-events";

async function main() {
  const uri = process.env.NEO4J_URI || "bolt://localhost:7687";
  const user = process.env.NEO4J_USER || "neo4j";
  const password = process.env.NEO4J_PASSWORD || "graphbible123";
  const database = process.env.NEO4J_DATABASE || "neo4j";

  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  await driver.verifyConnectivity();
  const session = driver.session({ database });

  try {
    const personEntries = Object.entries(PERSON_ZH_MAP).map(([name, nameZh]) => ({ name, nameZh }));
    await session.executeWrite((tx) =>
      tx.run(
        `UNWIND $rows AS row
         MATCH (p:Person)
         WHERE p.name = row.name OR p.title = row.name
         SET p.nameZh = row.nameZh`,
        { rows: personEntries }
      )
    );
    console.log(`[sync-zh] Updated Person translations (${personEntries.length} keys)`);

    const placeEntries = Object.entries(PLACE_ZH_MAP).map(([name, nameZh]) => ({ name, nameZh }));
    await session.executeWrite((tx) =>
      tx.run(
        `UNWIND $rows AS row
         MATCH (p:Place)
         WHERE p.name = row.name OR p.kjvName = row.name
         SET p.nameZh = row.nameZh`,
        { rows: placeEntries }
      )
    );
    console.log(`[sync-zh] Updated Place translations (${placeEntries.length} keys)`);

    const eventEntries = Object.entries(EVENT_ZH_MAP).map(([title, nameZh]) => ({ title, nameZh }));
    await session.executeWrite((tx) =>
      tx.run(
        `UNWIND $rows AS row
         MATCH (e:Event {title: row.title})
         SET e.nameZh = row.nameZh`,
        { rows: eventEntries }
      )
    );
    console.log(`[sync-zh] Updated Event translations (${eventEntries.length} keys)`);

    const groupEntries = Object.entries(GROUP_ZH_MAP).map(([name, nameZh]) => ({ name, nameZh }));
    await session.executeWrite((tx) =>
      tx.run(
        `UNWIND $rows AS row
         MATCH (g:PeopleGroup {name: row.name})
         SET g.nameZh = row.nameZh`,
        { rows: groupEntries }
      )
    );
    console.log(`[sync-zh] Updated PeopleGroup translations (${groupEntries.length} keys)`);
  } finally {
    await session.close();
    await driver.close();
  }
}

main().catch((err) => {
  console.error("[sync-zh] Failed:", err);
  process.exit(1);
});
