import neo4j, { Driver, Integer } from "neo4j-driver";

const globalForNeo4j = globalThis as unknown as {
  neo4jDriver?: Driver;
};

export function getNeo4jDriver(): Driver {
  if (!globalForNeo4j.neo4jDriver) {
    const uri = process.env.NEO4J_URI || "bolt://localhost:7687";
    const user = process.env.NEO4J_USER || "neo4j";
    const password = process.env.NEO4J_PASSWORD || "graphbible123";
    globalForNeo4j.neo4jDriver = neo4j.driver(uri, neo4j.auth.basic(user, password), {
      maxConnectionPoolSize: 20,
    });
  }
  return globalForNeo4j.neo4jDriver;
}

export function toPlainValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (neo4j.isInt(val)) {
    return (val as Integer).toNumber();
  }
  if (Array.isArray(val)) {
    return val.map(toPlainValue);
  }
  if (typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = toPlainValue(v);
    }
    return out;
  }
  return val;
}

export async function runRead<T = Record<string, unknown>>(
  cypher: string,
  params: Record<string, unknown> = {}
): Promise<T[]> {
  const driver = getNeo4jDriver();
  const database = process.env.NEO4J_DATABASE || "neo4j";
  const session = driver.session({ database, defaultAccessMode: neo4j.session.READ });
  try {
    const res = await session.run(cypher, params);
    return res.records.map((record) => {
      const obj: Record<string, unknown> = {};
      for (const key of record.keys) {
        obj[String(key)] = toPlainValue(record.get(key));
      }
      return obj as T;
    });
  } finally {
    await session.close();
  }
}

export const RELATION_LABELS: Record<string, string> = {
  PARENT_OF: "父母 / 子女",
  PARTNER_OF: "配偶",
  BORN_IN: "出生於",
  DIED_IN: "逝世於",
  PART_OF: "屬於地區",
  NEAR: "鄰近",
  PARTICIPATED_IN: "參與事件",
  OCCURRED_IN: "發生於",
  PRECEDES: "早於事件",
  MEMBER_OF: "屬於群體",
  WROTE: "著寫",
  USES: "使用詞條",
  REALIZES: "表達概念",
  CO_OCCURS: "同現",
  CONTRASTS: "對比",
  CROSS_REF: "交叉引用",
};
