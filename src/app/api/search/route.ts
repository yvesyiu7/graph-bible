import { NextRequest, NextResponse } from "next/server";
import { runRead } from "@/lib/neo4j";
import { pickEntityKind } from "@/lib/graph-queries";
import { EntityOccurrence } from "@/lib/types";

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!q) {
    return NextResponse.json({ entities: [], verses: [] });
  }

  try {
    const qLower = q.toLowerCase();

    const entityRows = await runRead<{
      id: string;
      labels: string[];
      name: string;
      nameZh: string | null;
      slug: string | null;
    }>(
      `MATCH (n)
       WHERE (n:Person OR n:Place OR n:Event OR n:PeopleGroup OR n:Concept OR n:Lemma)
         AND (
           toLower(coalesce(n.name, '')) CONTAINS $qLower
           OR toLower(coalesce(n.title, '')) CONTAINS $qLower
           OR coalesce(n.nameZh, '') CONTAINS $q
           OR toLower(coalesce(n.alsoCalled, '')) CONTAINS $qLower
           OR toLower(coalesce(n.gloss, '')) CONTAINS $qLower
           OR toLower(coalesce(n.surface, '')) CONTAINS $qLower
           OR toLower(coalesce(n.strong, '')) = $qLower
         )
       RETURN n.id AS id,
              labels(n) AS labels,
              coalesce(n.name, n.title, n.surface, n.id) AS name,
              n.nameZh AS nameZh,
              coalesce(n.slug, n.strong) AS slug
       ORDER BY CASE WHEN n:Concept THEN 0 WHEN n:Lemma THEN 1 ELSE 2 END, name
       LIMIT 20`,
      { q, qLower }
    );

    const verseRows = await runRead<EntityOccurrence>(
      `MATCH (b:Book)-[:CONTAINS]->(c:Chapter)-[:CONTAINS]->(v:Verse)
       WHERE coalesce(v.verseTextZh, '') CONTAINS $q
          OR coalesce(v.verseTextZhSimp, '') CONTAINS $q
          OR toLower(coalesce(v.verseText, '')) CONTAINS $qLower
          OR toLower(coalesce(v.osisRef, '')) = $qLower
       RETURN v.id AS verseId,
              v.osisRef AS osisRef,
              b.osisRef AS bookOsis,
              b.title AS bookTitle,
              coalesce(b.titleZh, b.title) AS bookTitleZh,
              c.chapterNum AS chapterNum,
              v.verseNum AS verseNum,
              coalesce(v.verseText, '') AS verseText,
              coalesce(v.verseTextZh, '') AS verseTextZh
       ORDER BY v.verseId ASC
       LIMIT 20`,
      { q, qLower }
    );

    return NextResponse.json({
      entities: entityRows.map((e) => ({
        id: e.id,
        kind: pickEntityKind(e.labels),
        name: e.name,
        nameZh: e.nameZh ?? null,
        slug: e.slug ?? null,
      })),
      verses: verseRows,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Search failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
