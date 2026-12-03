import { NextResponse } from "next/server";
import { runRead } from "@/lib/neo4j";
import { BookInfo } from "@/lib/types";

export async function GET() {
  try {
    const books = await runRead<BookInfo>(
      `MATCH (b:Book)
       OPTIONAL MATCH (b)-[:CONTAINS]->(c:Chapter)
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
              count(c) AS chapterCount
       ORDER BY b.bookOrder ASC`
    );
    return NextResponse.json({ books });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load books";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
