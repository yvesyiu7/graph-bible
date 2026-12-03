import { RELATION_LABELS, runRead } from "./neo4j";
import { EntityKind, GraphEdgeData, GraphNodeData, SubgraphPayload } from "./types";

const ENTITY_REL_TYPES = [
  "PARENT_OF",
  "PARTNER_OF",
  "BORN_IN",
  "DIED_IN",
  "PART_OF",
  "NEAR",
  "PARTICIPATED_IN",
  "OCCURRED_IN",
  "PRECEDES",
  "MEMBER_OF",
];

const ENTITY_REL_PATTERN = ENTITY_REL_TYPES.join("|");

interface RawEntityRow {
  id: string;
  labels: string[];
  name: string;
  nameZh: string | null;
  subtitle: string | null;
}

interface RawEdgeRow {
  source: string;
  target: string;
  type: string;
}

export function pickEntityKind(labels: string[]): EntityKind {
  if (labels.includes("Person")) return "Person";
  if (labels.includes("Place")) return "Place";
  if (labels.includes("Event")) return "Event";
  return "PeopleGroup";
}

export function toGraphNode(row: RawEntityRow, inCurrentScope = false): GraphNodeData {
  return {
    id: row.id,
    label: row.name,
    labelZh: row.nameZh ?? null,
    kind: pickEntityKind(row.labels),
    subtitle: row.subtitle ?? null,
    inCurrentScope,
  };
}

export function toGraphEdges(rows: RawEdgeRow[]): GraphEdgeData[] {
  const seen = new Set<string>();
  const edges: GraphEdgeData[] = [];
  for (const r of rows) {
    const id = `${r.source}__${r.type}__${r.target}`;
    if (seen.has(id) || r.source === r.target) continue;
    seen.add(id);
    edges.push({
      id,
      source: r.source,
      target: r.target,
      type: r.type,
      label: RELATION_LABELS[r.type] ?? r.type,
    });
  }
  return edges;
}

export async function getSubgraphForEntityIds(
  seedIds: string[],
  includeOneHopNeighbors = true
): Promise<SubgraphPayload> {
  if (seedIds.length === 0) {
    return { nodes: [], edges: [] };
  }

  const seedSet = new Set(seedIds);
  const seedRows = await runRead<RawEntityRow>(
    `MATCH (n)
     WHERE n.id IN $ids AND (n:Person OR n:Place OR n:Event OR n:PeopleGroup)
     RETURN n.id AS id,
            labels(n) AS labels,
            coalesce(n.name, n.title, n.id) AS name,
            n.nameZh AS nameZh,
            coalesce(n.featureType, n.startDate, n.gender) AS subtitle`,
    { ids: seedIds }
  );

  const nodeMap = new Map<string, GraphNodeData>();
  for (const r of seedRows) {
    nodeMap.set(r.id, toGraphNode(r, true));
  }

  if (includeOneHopNeighbors) {
    const neighborRows = await runRead<RawEntityRow & { relType: string; src: string; tgt: string }>(
      `MATCH (s)-[r:${ENTITY_REL_PATTERN}]-(nb)
       WHERE s.id IN $ids AND (nb:Person OR nb:Place OR nb:Event OR nb:PeopleGroup)
       WITH s, r, nb
       LIMIT 120
       RETURN nb.id AS id,
              labels(nb) AS labels,
              coalesce(nb.name, nb.title, nb.id) AS name,
              nb.nameZh AS nameZh,
              coalesce(nb.featureType, nb.startDate, nb.gender) AS subtitle,
              type(r) AS relType,
              startNode(r).id AS src,
              endNode(r).id AS tgt`,
      { ids: seedIds }
    );

    const rawEdges: RawEdgeRow[] = [];
    for (const r of neighborRows) {
      if (!nodeMap.has(r.id)) {
        nodeMap.set(r.id, toGraphNode(r, seedSet.has(r.id)));
      }
      rawEdges.push({ source: r.src, target: r.tgt, type: r.relType });
    }

    // Also fetch internal edges among seed nodes
    const internalEdges = await runRead<RawEdgeRow>(
      `MATCH (a)-[r:${ENTITY_REL_PATTERN}]->(b)
       WHERE a.id IN $ids AND b.id IN $ids
       RETURN a.id AS source, b.id AS target, type(r) AS type`,
      { ids: seedIds }
    );

    return {
      nodes: Array.from(nodeMap.values()),
      edges: toGraphEdges([...rawEdges, ...internalEdges]),
    };
  }

  const allIds = Array.from(nodeMap.keys());
  const internalEdges = await runRead<RawEdgeRow>(
    `MATCH (a)-[r:${ENTITY_REL_PATTERN}]->(b)
     WHERE a.id IN $ids AND b.id IN $ids
     RETURN a.id AS source, b.id AS target, type(r) AS type`,
    { ids: allIds }
  );

  return {
    nodes: Array.from(nodeMap.values()),
    edges: toGraphEdges(internalEdges),
  };
}
