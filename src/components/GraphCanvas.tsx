"use client";

import React, { useEffect, useRef } from "react";
import cytoscape, { Core } from "cytoscape";
import { Maximize2, RefreshCw } from "lucide-react";
import { LanguageMode, SubgraphPayload } from "@/lib/types";
import { ENTITY_META, formatEdgeLabel, formatGraphNodeLabel } from "@/lib/ui-helpers";

interface GraphCanvasProps {
  graph: SubgraphPayload;
  languageMode: LanguageMode;
  selectedNodeId: string | null;
  onSelectNode: (id: string) => void;
  onExpandNode: (id: string) => void;
}

function resolveLabelOverlaps(cy: Core) {
  const nodes = cy.nodes();
  if (nodes.length <= 1) return;

  const margin = 18;
  for (let pass = 0; pass < 30; pass++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const boxA = a.boundingBox({ includeNodes: true, includeLabels: true });
        const boxB = b.boundingBox({ includeNodes: true, includeLabels: true });

        const overlapX =
          Math.min(boxA.x2 + margin, boxB.x2 + margin) -
          Math.max(boxA.x1 - margin, boxB.x1 - margin);
        const overlapY =
          Math.min(boxA.y2 + margin, boxB.y2 + margin) -
          Math.max(boxA.y1 - margin, boxB.y1 - margin);

        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          const posA = a.position();
          const posB = b.position();
          let dx = posB.x - posA.x;
          let dy = posB.y - posA.y;
          if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
            dx = (i % 2 === 0 ? 1 : -1) * 12;
            dy = (j % 2 === 0 ? -1 : 1) * 12;
          }

          if (overlapX < overlapY) {
            const shift = (overlapX / 2 + 2) * (dx >= 0 ? 1 : -1);
            a.position({ x: posA.x - shift, y: posA.y });
            b.position({ x: posB.x + shift, y: posB.y });
          } else {
            const shift = (overlapY / 2 + 2) * (dy >= 0 ? 1 : -1);
            a.position({ x: posA.x, y: posA.y - shift });
            b.position({ x: posB.x, y: posB.y + shift });
          }
        }
      }
    }
    if (!moved) break;
  }
}

function runSpaciousLayout(cy: Core, animate = false) {
  if (cy.nodes().length === 0) return;
  cy.layout({
    name: "cose",
    animate,
    animationDuration: animate ? 350 : 0,
    nodeDimensionsIncludeLabels: true,
    padding: 48,
    nodeRepulsion: () => 50000,
    idealEdgeLength: () => 185,
    edgeElasticity: () => 100,
    componentSpacing: 140,
    gravity: 0.15,
    numIter: 1800,
  }).run();
  if (!animate) {
    resolveLabelOverlaps(cy);
  }
  cy.fit(undefined, 40);
}

export default function GraphCanvas({
  graph,
  languageMode,
  selectedNodeId,
  onSelectNode,
  onExpandNode,
}: GraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const onSelectRef = useRef(onSelectNode);
  const onExpandRef = useRef(onExpandNode);
  onSelectRef.current = onSelectNode;
  onExpandRef.current = onExpandNode;

  useEffect(() => {
    if (!containerRef.current) return;

    const cy = cytoscape({
      container: containerRef.current,
      elements: [],
      style: [
        {
          selector: "node",
          style: {
            "background-color": "data(color)",
            "border-color": "data(borderColor)",
            "border-width": 2,
            label: "data(displayLabel)",
            color: "#1c1917",
            "font-size": "11px",
            "font-weight": 600,
            "text-valign": "bottom",
            "text-halign": "center",
            "text-margin-y": 6,
            "text-wrap": "wrap",
            "text-max-width": "130px",
            "text-background-color": "#ffffff",
            "text-background-opacity": 0.92,
            "text-background-padding": "3px",
            "text-background-shape": "roundrectangle",
            width: "data(size)",
            height: "data(size)",
          },
        },
        {
          selector: "node.selected-node",
          style: {
            "border-width": 4,
            "border-color": "#f59e0b",
            "overlay-opacity": 0.15,
            "overlay-color": "#f59e0b",
          },
        },
        {
          selector: "edge",
          style: {
            width: 1.6,
            "line-color": "#cbd5e1",
            "target-arrow-color": "#94a3b8",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            label: "data(label)",
            "font-size": "9px",
            color: "#64748b",
            "text-rotation": "autorotate",
            "text-background-color": "#fafaf9",
            "text-background-opacity": 0.92,
            "text-background-padding": "2px",
          },
        },
      ],
      minZoom: 0.2,
      maxZoom: 2.5,
      wheelSensitivity: 0.25,
    });

    cy.on("tap", "node", (evt) => {
      onSelectRef.current(evt.target.id());
    });

    cy.on("dbltap", "node", (evt) => {
      onExpandRef.current(evt.target.id());
    });

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, []);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    const elements = [
      ...graph.nodes.map((node) => {
        const meta = ENTITY_META[node.kind] ?? ENTITY_META.Person;
        return {
          data: {
            id: node.id,
            displayLabel: formatGraphNodeLabel(node.label, node.labelZh, languageMode),
            color: meta.colorHex,
            borderColor: meta.borderHex,
            size: node.inCurrentScope ? 28 : 20,
          },
          classes: node.id === selectedNodeId ? "selected-node" : "",
        };
      }),
      ...graph.edges.map((edge) => ({
        data: {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          label: formatEdgeLabel(edge.type, edge.label, languageMode),
        },
      })),
    ];

    cy.elements().remove();
    cy.add(elements);
    runSpaciousLayout(cy, false);
  }, [graph, languageMode]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.nodes().removeClass("selected-node");
    if (selectedNodeId) {
      cy.getElementById(selectedNodeId).addClass("selected-node");
    }
  }, [selectedNodeId]);

  return (
    <div className="relative h-full w-full bg-stone-50/70">
      <div ref={containerRef} className="h-full w-full" />

      {graph.nodes.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-stone-500">
          目前選取範圍沒有關聯實體。試著點選另一節經文或搜尋人物／地點。
        </div>
      ) : (
        <div className="absolute right-3 top-3 flex gap-1.5">
          <button
            type="button"
            onClick={() => cyRef.current && runSpaciousLayout(cyRef.current, false)}
            title="重新排列圖譜"
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs font-medium text-stone-700 shadow-sm hover:bg-stone-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重排
          </button>
          <button
            type="button"
            onClick={() => cyRef.current?.fit(undefined, 40)}
            title="縮放至全圖"
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs font-medium text-stone-700 shadow-sm hover:bg-stone-100"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            適應畫面
          </button>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-2.5 left-3 rounded-md bg-white/90 px-2.5 py-1 text-[11px] text-stone-500 shadow-sm">
        點擊節點查看詳情 · 雙擊節點展開 +1 跳關聯
      </div>
    </div>
  );
}
