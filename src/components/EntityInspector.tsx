"use client";

import React from "react";
import { BookOpen, ExternalLink, GitFork, Loader2, MapPin } from "lucide-react";
import { EntityDetailResponse, LanguageMode } from "@/lib/types";
import { ENTITY_META, formatEntityName } from "@/lib/ui-helpers";

interface EntityInspectorProps {
  detail: EntityDetailResponse | null;
  loading: boolean;
  languageMode: LanguageMode;
  onSelectEntity: (id: string) => void;
  onExpandInGraph: (id: string) => void;
  onJumpToVerse: (bookOsis: string, chapterNum: number, osisRef: string) => void;
}

export default function EntityInspector({
  detail,
  loading,
  languageMode,
  onSelectEntity,
  onExpandInGraph,
  onJumpToVerse,
}: EntityInspectorProps) {
  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-stone-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        載入實體詳情中...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center text-sm text-stone-500">
        <p className="mb-1 font-medium text-stone-700">尚未選擇實體</p>
        <p>點擊經文標籤或右側圖譜中的節點，即可檢視百科介紹、關係網路與出現章節。</p>
      </div>
    );
  }

  const meta = ENTITY_META[detail.kind] ?? ENTITY_META.Person;

  return (
    <div className="h-full overflow-y-auto p-5 space-y-5">
      {/* Header */}
      <div className="border-b border-stone-200 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span
              className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
            >
              {meta.labelZh} · {detail.kind}
            </span>
            <h3 className="mt-2 text-xl font-bold text-stone-900">
              {formatEntityName(detail.name, detail.nameZh, languageMode)}
            </h3>
            {detail.alsoCalled && (
              <p className="mt-0.5 text-xs text-stone-500">別名：{detail.alsoCalled}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onExpandInGraph(detail.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-700"
          >
            <GitFork className="h-3.5 w-3.5" />
            在圖譜展開關聯
          </button>
        </div>

        {/* Metadata chips */}
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-stone-600">
          {detail.gender && (
            <span className="rounded bg-stone-100 px-2 py-0.5">性別：{detail.gender}</span>
          )}
          {(detail.birthYear || detail.deathYear) && (
            <span className="rounded bg-stone-100 px-2 py-0.5">
              年代：{detail.birthYear ?? "?"} ~ {detail.deathYear ?? "?"}
            </span>
          )}
          {detail.featureType && (
            <span className="rounded bg-stone-100 px-2 py-0.5">類型：{detail.featureType}</span>
          )}
          {detail.startDate && (
            <span className="rounded bg-stone-100 px-2 py-0.5">發生時間：{detail.startDate}</span>
          )}
          {detail.duration && (
            <span className="rounded bg-stone-100 px-2 py-0.5">持續：{detail.duration}</span>
          )}
          {detail.latitude !== null && detail.longitude !== null && (
            <a
              href={`https://www.openstreetmap.org/?mlat=${detail.latitude}&mlon=${detail.longitude}#map=9/${detail.latitude}/${detail.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-emerald-700 hover:bg-emerald-100"
            >
              <MapPin className="h-3 w-3" />
              {detail.latitude.toFixed(3)}, {detail.longitude.toFixed(3)}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      {/* Dictionary description */}
      {detail.description && (
        <div>
          <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Easton&apos;s Bible Dictionary 說明
          </h4>
          <p className="whitespace-pre-line text-sm leading-relaxed text-stone-700">
            {detail.description}
          </p>
        </div>
      )}

      {/* Relationships */}
      {detail.neighbors.length > 0 && (
        <div>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
            直接關聯 ({detail.neighbors.length})
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {detail.neighbors.map((nb, idx) => {
              const nbMeta = ENTITY_META[nb.node.kind] ?? ENTITY_META.Person;
              return (
                <button
                  key={`${nb.node.id}-${idx}`}
                  type="button"
                  onClick={() => onSelectEntity(nb.node.id)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition ${nbMeta.badgeClass}`}
                >
                  <span className="opacity-70">{nb.relation}:</span>
                  <span className="font-medium">
                    {formatEntityName(nb.node.name, nb.node.nameZh, languageMode)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Occurrences */}
      <div>
        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
          <BookOpen className="h-3.5 w-3.5" />
          出現經文 ({detail.occurrences.length}
          {detail.occurrences.length >= 60 ? "+" : ""})
        </h4>
        <div className="space-y-2">
          {detail.occurrences.map((occ) => (
            <button
              key={occ.verseId}
              type="button"
              onClick={() => onJumpToVerse(occ.bookOsis, occ.chapterNum, occ.osisRef)}
              className="block w-full rounded-lg border border-stone-200 bg-white p-3 text-left transition hover:border-amber-300 hover:bg-amber-50/40"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
                <span>
                  {occ.bookTitleZh} {occ.chapterNum}:{occ.verseNum} ({occ.osisRef})
                </span>
                <span className="text-[11px] font-normal text-stone-400">跳轉閱讀 →</span>
              </div>
              {languageMode !== "en" && occ.verseTextZh && (
                <p className="mt-1 text-sm text-stone-800">{occ.verseTextZh}</p>
              )}
              {languageMode !== "zh" && occ.verseText && (
                <p className="mt-1 text-xs text-stone-500">{occ.verseText}</p>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
