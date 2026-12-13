import "dotenv/config";
import neo4j from "neo4j-driver";
import { rebuildVerseLinks, syncConceptGlossary } from "./concept-store";

async function main() {
  const uri = process.env.NEO4J_URI || "bolt://localhost:7687";
  const user = process.env.NEO4J_USER || "neo4j";
  const password = process.env.NEO4J_PASSWORD || "graphbible123";
  const database = process.env.NEO4J_DATABASE || "neo4j";
  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  await driver.verifyConnectivity();
  try {
    await syncConceptGlossary(driver, database);
    await rebuildVerseLinks(driver, database);
  } finally {
    await driver.close();
  }
}

main().catch((err) => {
  console.error("[import-concepts] Failed:", err);
  process.exit(1);
});
