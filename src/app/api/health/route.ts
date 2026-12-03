import { NextResponse } from "next/server";
import { runRead } from "@/lib/neo4j";

export async function GET() {
  try {
    const rows = await runRead<{
      books: number;
      verses: number;
      people: number;
      places: number;
      events: number;
    }>(
      `RETURN
         count { (:Book) } AS books,
         count { (:Verse) } AS verses,
         count { (:Person) } AS people,
         count { (:Place) } AS places,
         count { (:Event) } AS events`
    );
    const counts = rows[0] ?? { books: 0, verses: 0, people: 0, places: 0, events: 0 };
    return NextResponse.json({
      ok: true,
      ready: counts.books > 0 && counts.verses > 0,
      counts,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Neo4j connection error";
    return NextResponse.json({ ok: false, ready: false, error: message }, { status: 503 });
  }
}
