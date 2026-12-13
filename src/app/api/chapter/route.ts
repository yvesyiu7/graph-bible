import { NextRequest, NextResponse } from "next/server";
import { runRead } from "@/lib/neo4j";
import { getSubgraphForEntityIds, pickEntityKind } from "@/lib/graph-queries";
import { BookInfo, EntityTag, VerseItem, VerseLemma } from "@/lib/types";

export async function GET(req: NextRequest) {
  const bookParam = req.nextUrl.searchParams.get("book") || "Gen";
  const chapterNum = Number.parseInt(req.nextUrl.searchParams.get("chapter") || "1", 10) || 1;

  try {
    const bookRows = await runRead<BookInfo>(
      `MATCH (b:Book)
       WHERE toLower(b.osisRef) = toLower($book)
          OR toLower(b.slug) = toLower($book)
          OR toLower(b.title) = toLower($book)
       OPTIONAL MATCH (b)-[:CONTAINS]->(ch:Chapter)
       RETURN b.id AS id,
              b.osisRef AS osisRef,
              b.bookOrder AS bookOrder,
              b.title AS title,
              coalesce(b.titleZh, b.title) AS titleZh,
              b.shortName AS shortName,
              coalesce(b.shortNameZh, b.shortName) AS shortNameZh,
              b.testament AS testament,
              coalesce(b.testamentZh, b.testament) AS testamentZh,
              b.bookDiv AS bookDiv,
              coalesce(b.bookDivZh, b.bookDiv) AS bookDivZh,
              count(ch) AS chapterCount
       LIMIT 1`,
      { book: bookParam }
    );

    const book = bookRows[0];
    if (!book) {
      return NextResponse.json({ error: `Book '${bookParam}' not found` }, { status: 404 });
    }

    const chapterRows = await runRead<{
      chapterOsisRef: string;
      writers: { id: string; labels: string[]; name: string; nameZh: string | null; slug: string | null }[];
    }>(
      `MATCH (b:Book {id: $bookId})-[:CONTAINS]->(c:Chapter {chapterNum: $chapterNum})
       OPTIONAL MATCH (w:Person)-[:WROTE]->(c)
       RETURN c.osisRef AS chapterOsisRef,
              collect(DISTINCT CASE WHEN w IS NULL THEN null ELSE {
                id: w.id,
                labels: labels(w),
                name: coalesce(w.name, w.title, w.id),
                nameZh: w.nameZh,
                slug: w.slug
              } END) AS writers
       LIMIT 1`,
      { bookId: book.id, chapterNum }
    );

    if (chapterRows.length === 0) {
      return NextResponse.json(
        { error: `Chapter ${chapterNum} not found in ${book.title}` },
        { status: 404 }
      );
    }

    const verseRows = await runRead<{
      id: string;
      osisRef: string;
      verseNum: number;
      verseText: string;
      verseTextZh: string;
      verseTextZhSimp: string;
      mdText: string;
      rawEntities: {
        id: string;
        labels: string[];
        name: string;
        nameZh: string | null;
        slug: string | null;
      }[];
    }>(
      `MATCH (b:Book {id: $bookId})-[:CONTAINS]->(c:Chapter {chapterNum: $chapterNum})-[:CONTAINS]->(v:Verse)
       OPTIONAL MATCH (v)-[:MENTIONS|DESCRIBES]->(e)
       WHERE e:Person OR e:Place OR e:Event
       WITH v, collect(DISTINCT CASE WHEN e IS NULL THEN null ELSE {
         id: e.id,
         labels: labels(e),
         name: coalesce(e.name, e.title, e.id),
         nameZh: e.nameZh,
         slug: e.slug
       } END) AS rawEntities
       RETURN v.id AS id,
              v.osisRef AS osisRef,
              v.verseNum AS verseNum,
              coalesce(v.verseText, '') AS verseText,
              coalesce(v.verseTextZh, '') AS verseTextZh,
              coalesce(v.verseTextZhSimp, '') AS verseTextZhSimp,
              coalesce(v.mdText, v.verseText, '') AS mdText,
              rawEntities
       ORDER BY v.verseNum ASC`,
      { bookId: book.id, chapterNum }
    );

    const entityFreq = new Map<string, number>();
    const verses: VerseItem[] = verseRows.map((row) => {
      const entities: EntityTag[] = [];
      for (const item of row.rawEntities) {
        if (!item) continue;
        entities.push({
          id: item.id,
          kind: pickEntityKind(item.labels),
          name: item.name,
          nameZh: item.nameZh ?? null,
          slug: item.slug ?? null,
        });
        entityFreq.set(item.id, (entityFreq.get(item.id) ?? 0) + 1);
      }
      return {
        id: row.id,
        osisRef: row.osisRef,
        verseNum: row.verseNum,
        verseText: row.verseText,
        verseTextZh: row.verseTextZh,
        verseTextZhSimp: row.verseTextZhSimp,
        mdText: row.mdText,
        entities,
        topics: [] as EntityTag[],
        lemmas: [] as VerseLemma[],
      };
    });

    const topicRows = await runRead<{
      verseId: string;
      conceptId: string;
      conceptName: string;
      conceptNameZh: string | null;
      lemmaId: string;
      surface: string;
      gloss: string | null;
      language: string;
      pos: string | null;
    }>(
      `MATCH (v:Verse)-[:USES]->(l:Lemma)-[:REALIZES]->(c:Concept)
       WHERE v.id IN $ids
       RETURN v.id AS verseId,
              c.id AS conceptId,
              c.name AS conceptName,
              c.nameZh AS conceptNameZh,
              l.id AS lemmaId,
              l.surface AS surface,
              l.gloss AS gloss,
              l.language AS language,
              l.pos AS pos`,
      { ids: verses.map((verse) => verse.id) }
    );

    const verseById = new Map(verses.map((verse) => [verse.id, verse]));
    const lemmaCounts = new Map<string, VerseLemma & { count: number; conceptNameZh: string | null }>();
    for (const row of topicRows) {
      const verse = verseById.get(row.verseId);
      if (!verse) continue;
      if (!verse.topics.some((topic) => topic.id === row.conceptId)) {
        verse.topics.push({
          id: row.conceptId,
          kind: "Concept",
          name: row.conceptName,
          nameZh: row.conceptNameZh,
        });
      }
      if (!verse.lemmas.some((lemma) => lemma.id === row.lemmaId)) {
        verse.lemmas.push({
          id: row.lemmaId,
          surface: row.surface,
          gloss: row.gloss,
          language: row.language,
          pos: row.pos,
          conceptId: row.conceptId,
        });
      }
      const counted = lemmaCounts.get(row.lemmaId);
      if (counted) counted.count += 1;
      else {
        lemmaCounts.set(row.lemmaId, {
          id: row.lemmaId,
          surface: row.surface,
          gloss: row.gloss,
          language: row.language,
          pos: row.pos,
          conceptId: row.conceptId,
          conceptNameZh: row.conceptNameZh,
          count: 1,
        });
      }
    }
    const frequentLemmas = Array.from(lemmaCounts.values()).sort((a, b) => b.count - a.count);

    // Build readable chapter-level graph (cap to top 40 mentioned entities in chapter)
    const topChapterEntityIds = Array.from(entityFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([id]) => id);

    const graph = await getSubgraphForEntityIds(topChapterEntityIds, topChapterEntityIds.length <= 15);

    const writers: EntityTag[] = (chapterRows[0].writers || [])
      .filter(Boolean)
      .map((w) => ({
        id: w.id,
        kind: "Person",
        name: w.name,
        nameZh: w.nameZh ?? null,
        slug: w.slug ?? null,
      }));

    return NextResponse.json({
      book,
      chapterNum,
      chapterOsisRef: chapterRows[0].chapterOsisRef,
      writers,
      verses,
      graph,
      frequentLemmas,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load chapter";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
