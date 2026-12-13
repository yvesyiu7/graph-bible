import { NextRequest, NextResponse } from "next/server";
import { getConceptSubgraph, getSubgraphForEntityIds } from "@/lib/graph-queries";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing `id`" }, { status: 400 });
  }

  try {
    const conceptGraph = await getConceptSubgraph(id);
    if (conceptGraph) {
      return NextResponse.json(conceptGraph);
    }
    const graph = await getSubgraphForEntityIds([id], true);
    return NextResponse.json(graph);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to expand entity graph";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
