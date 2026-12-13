import { NextRequest, NextResponse } from "next/server";
import { RELATION_LABELS, runRead } from "@/lib/neo4j";
import { pickEntityKind } from "@/lib/graph-queries";
import { EntityOccurrence } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const entityRows = await runRead<{
      id: string;
      labels: string[];
      name: string;
      nameZh: string | null;
      alsoCalled: string | null;
      gender: string | null;
      birthYear: string | null;
      deathYear: string | null;
      featureType: string | null;
      latitude: number | null;
      longitude: number | null;
      startDate: string | null;
      duration: string | null;
      description: string | null;
    }>(
      `MATCH (n {id: $id})
       WHERE n:Person OR n:Place OR n:Event OR n:PeopleGroup OR n:Concept OR n:Lemma
       RETURN n.id AS id,
              labels(n) AS labels,
              coalesce(n.name, n.title, n.id) AS name,
              n.nameZh AS nameZh,
              n.alsoCalled AS alsoCalled,
              n.gender AS gender,
              n.birthYear AS birthYear,
              n.deathYear AS deathYear,
              n.featureType AS featureType,
              n.latitude AS latitude,
              n.longitude AS longitude,
              n.startDate AS startDate,
              n.duration AS duration,
              n.description AS description
       LIMIT 1`,
      { id }
    );

    const entity = entityRows[0];
    if (!entity) {
      return NextResponse.json({ error: "Entity not found" }, { status: 404 });
    }

    const neighborRows = await runRead<{
      relType: string;
      direction: "in" | "out";
      nodeId: string;
      labels: string[];
      name: string;
      nameZh: string | null;
      slug: string | null;
    }>(
      `MATCH (n {id: $id})-[r]-(m)
       WHERE (m:Person OR m:Place OR m:Event OR m:PeopleGroup OR m:Concept OR m:Lemma)
         AND NOT type(r) IN ['MENTIONS', 'DESCRIBES', 'WROTE', 'USES', 'CROSS_REF']
       RETURN type(r) AS relType,
              CASE WHEN startNode(r).id = $id THEN 'out' ELSE 'in' END AS direction,
              m.id AS nodeId,
              labels(m) AS labels,
              coalesce(m.name, m.title, m.id) AS name,
              m.nameZh AS nameZh,
              m.slug AS slug
       LIMIT 80`,
      { id }
    );

    const occurrences = await runRead<EntityOccurrence>(
      `MATCH (n {id: $id})
       MATCH (v:Verse)-[:MENTIONS|DESCRIBES|USES]->(target)
       WHERE target = n OR (n:Concept AND (target)-[:REALIZES]->(n))
       MATCH (c:Chapter)-[:CONTAINS]->(v)
       MATCH (b:Book)-[:CONTAINS]->(c)
       RETURN DISTINCT v.id AS verseId,
              v.osisRef AS osisRef,
              b.osisRef AS bookOsis,
              b.title AS bookTitle,
              coalesce(b.titleZh, b.title) AS bookTitleZh,
              c.chapterNum AS chapterNum,
              v.verseNum AS verseNum,
              coalesce(v.verseText, '') AS verseText,
              coalesce(v.verseTextZh, '') AS verseTextZh
       ORDER BY v.verseId ASC
       LIMIT 60`,
      { id }
    );

    return NextResponse.json({
      id: entity.id,
      kind: pickEntityKind(entity.labels),
      name: entity.name,
      nameZh: entity.nameZh ?? null,
      alsoCalled: entity.alsoCalled ?? null,
      gender: entity.gender ?? null,
      birthYear: entity.birthYear ?? null,
      deathYear: entity.deathYear ?? null,
      featureType: entity.featureType ?? null,
      latitude: entity.latitude ?? null,
      longitude: entity.longitude ?? null,
      startDate: entity.startDate ?? null,
      duration: entity.duration ?? null,
      description: entity.description ?? null,
      neighbors: neighborRows.map((nb) => ({
        relation: RELATION_LABELS[nb.relType] ?? nb.relType,
        direction: nb.direction,
        node: {
          id: nb.nodeId,
          kind: pickEntityKind(nb.labels),
          name: nb.name,
          nameZh: nb.nameZh ?? null,
          slug: nb.slug ?? null,
        },
      })),
      occurrences,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load entity";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
