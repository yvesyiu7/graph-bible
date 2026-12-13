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
  if (labels.includes("Concept")) return "Concept";
  if (labels.includes("Lemma")) return "Lemma";
  if (labels.includes("Verse")) return "Verse";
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

    // Edges among every node already on this graph, not only spokes from the seeds.
    const visibleIds = Array.from(nodeMap.keys());
    const internalEdges = await runRead<RawEdgeRow>(
      `MATCH (a)-[r:${ENTITY_REL_PATTERN}]->(b)
       WHERE a.id IN $ids AND b.id IN $ids
       RETURN a.id AS source, b.id AS target, type(r) AS type`,
      { ids: visibleIds }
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

/** Verses drawn on a concept or lemma graph. Change this and note it in PROGRESS.md. */
export const CONCEPT_VERSE_LIMIT = 60;

/** Concept, its lemmas, verses that use those lemmas, plus co-occurrence and contrast. */
export async function getConceptSubgraph(id: string): Promise<SubgraphPayload | null> {
  const roots = await runRead<RawEntityRow>(
    `MATCH (n {id: $id})
     WHERE n:Concept OR n:Lemma
     RETURN n.id AS id,
            labels(n) AS labels,
            coalesce(n.name, n.id) AS name,
            n.nameZh AS nameZh,
            coalesce(n.gloss, n.pos) AS subtitle
     LIMIT 1`,
    { id }
  );
  const root = roots[0];
  if (!root) return null;

  const isConcept = root.labels.includes("Concept");
  const lemmaRows = await runRead<RawEntityRow>(
    isConcept
      ? `MATCH (l:Lemma)-[:REALIZES]->(:Concept {id: $id})
         RETURN l.id AS id,
                labels(l) AS labels,
                l.name AS name,
                l.nameZh AS nameZh,
                l.gloss AS subtitle`
      : `MATCH (l:Lemma {id: $id})
         RETURN l.id AS id,
                labels(l) AS labels,
                l.name AS name,
                l.nameZh AS nameZh,
                l.gloss AS subtitle`,
    { id }
  );

  const conceptRows = await runRead<RawEntityRow & { relType: string; src: string; tgt: string }>(
    isConcept
      ? `MATCH (:Concept {id: $id})-[r:CO_OCCURS|CONTRASTS]-(other:Concept)
         RETURN other.id AS id,
                labels(other) AS labels,
                other.name AS name,
                other.nameZh AS nameZh,
                null AS subtitle,
                type(r) AS relType,
                startNode(r).id AS src,
                endNode(r).id AS tgt`
      : `MATCH (l:Lemma {id: $id})-[r:REALIZES]->(c:Concept)
         RETURN c.id AS id,
                labels(c) AS labels,
                c.name AS name,
                c.nameZh AS nameZh,
                null AS subtitle,
                type(r) AS relType,
                startNode(r).id AS src,
                endNode(r).id AS tgt`,
    { id }
  );

  const lemmaIds = lemmaRows.map((row) => row.id);
  const verseRows =
    lemmaIds.length === 0
      ? []
      : await runRead<RawEntityRow & { lemmaId: string }>(
          `MATCH (v:Verse)-[:USES]->(l:Lemma)
           WHERE l.id IN $lemmaIds
           WITH DISTINCT v
           ORDER BY v.verseId ASC
           LIMIT ${CONCEPT_VERSE_LIMIT}
           MATCH (v)-[:USES]->(l:Lemma)
           WHERE l.id IN $lemmaIds
           RETURN v.id AS id,
                  labels(v) AS labels,
                  v.osisRef AS name,
                  null AS nameZh,
                  v.osisRef AS subtitle,
                  l.id AS lemmaId`,
          { lemmaIds }
        );

  const nodeMap = new Map<string, GraphNodeData>();
  nodeMap.set(root.id, toGraphNode(root, true));
  for (const row of lemmaRows) nodeMap.set(row.id, toGraphNode(row, true));
  for (const row of conceptRows) {
    if (!nodeMap.has(row.id)) nodeMap.set(row.id, toGraphNode(row, false));
  }
  for (const row of verseRows) {
    if (!nodeMap.has(row.id)) nodeMap.set(row.id, toGraphNode(row, false));
  }

  const rawEdges: RawEdgeRow[] = [];
  if (isConcept) {
    for (const lemma of lemmaRows) {
      rawEdges.push({ source: lemma.id, target: root.id, type: "REALIZES" });
    }
  }
  for (const row of conceptRows) {
    if (row.src && row.tgt && row.relType) {
      rawEdges.push({ source: row.src, target: row.tgt, type: row.relType });
    }
  }
  for (const row of verseRows) {
    rawEdges.push({ source: row.id, target: row.lemmaId, type: "USES" });
  }

  return {
    nodes: Array.from(nodeMap.values()),
    edges: toGraphEdges(rawEdges),
  };
}
