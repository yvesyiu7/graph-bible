import { NextRequest, NextResponse } from "next/server";
import { runRead } from "@/lib/neo4j";
import { getSubgraphForEntityIds } from "@/lib/graph-queries";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const osisRef = req.nextUrl.searchParams.get("osisRef");

  if (!id && !osisRef) {
    return NextResponse.json({ error: "Missing `id` or `osisRef`" }, { status: 400 });
  }

  try {
    const rows = await runRead<{ entityIds: string[] }>(
      `MATCH (v:Verse)
       WHERE ($id IS NOT NULL AND v.id = $id) OR ($osisRef IS NOT NULL AND v.osisRef = $osisRef)
       OPTIONAL MATCH (v)-[:MENTIONS|DESCRIBES]->(e)
       WHERE e:Person OR e:Place OR e:Event
       RETURN collect(DISTINCT e.id) AS entityIds
       LIMIT 1`,
      { id, osisRef }
    );

    const entityIds = (rows[0]?.entityIds ?? []).filter(Boolean);
    const graph = await getSubgraphForEntityIds(entityIds, true);
    return NextResponse.json(graph);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load verse graph";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
