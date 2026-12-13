"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Database,
  Info,
  Loader2,
  Network,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  BookInfo,
  ChapterResponse,
  EntityDetailResponse,
  LanguageMode,
  SearchResponse,
  SubgraphPayload,
} from "@/lib/types";
import { ENTITY_META, formatEntityName } from "@/lib/ui-helpers";
import { segmentChineseVerse, segmentEnglishVerse, VerseSegment } from "@/lib/verse-inline";
import GraphCanvas from "./GraphCanvas";
import EntityInspector from "./EntityInspector";

interface HealthState {
  checked: boolean;
  ok: boolean;
  ready: boolean;
  error?: string;
  counts?: {
    books: number;
    verses: number;
    people: number;
    places: number;
    events: number;
  };
}

function mergeGraphs(base: SubgraphPayload, incoming: SubgraphPayload): SubgraphPayload {
  const nodeMap = new Map(base.nodes.map((n) => [n.id, n]));
  for (const n of incoming.nodes) {
    const existing = nodeMap.get(n.id);
    nodeMap.set(n.id, existing ? { ...existing, inCurrentScope: existing.inCurrentScope || n.inCurrentScope } : n);
  }
  const edgeMap = new Map(base.edges.map((e) => [e.id, e]));
  for (const e of incoming.edges) {
    edgeMap.set(e.id, e);
  }
  return {
    nodes: Array.from(nodeMap.values()),
    edges: Array.from(edgeMap.values()),
  };
}

export default function GraphBibleApp() {
  const [health, setHealth] = useState<HealthState>({
    checked: false,
    ok: false,
    ready: false,
  });
  const [books, setBooks] = useState<BookInfo[]>([]);
  const [currentBook, setCurrentBook] = useState<string>("Gen");
  const [currentChapter, setCurrentChapter] = useState<number>(1);
  const [chapterData, setChapterData] = useState<ChapterResponse | null>(null);
  const [chapterLoading, setChapterLoading] = useState<boolean>(false);

  const [languageMode, setLanguageMode] = useState<LanguageMode>("bilingual");
  const [selectedVerseOsis, setSelectedVerseOsis] = useState<string | null>(null);
  const [pendingScrollOsis, setPendingScrollOsis] = useState<string | null>(null);

  const [graph, setGraph] = useState<SubgraphPayload>({ nodes: [], edges: [] });
  const [graphLabel, setGraphLabel] = useState<string>("本章關聯圖");
  const [graphLoading, setGraphLoading] = useState<boolean>(false);

  const [rightTab, setRightTab] = useState<"graph" | "inspector">("graph");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [entityDetail, setEntityDetail] = useState<EntityDetailResponse | null>(null);
  const [entityLoading, setEntityLoading] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<SearchResponse | null>(null);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  const verseRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const checkHealthAndBooks = useCallback(async () => {
    try {
      const res = await fetch("/api/health");
      const data = await res.json();
      setHealth({
        checked: true,
        ok: Boolean(data.ok),
        ready: Boolean(data.ready),
        error: data.error,
        counts: data.counts,
      });

      if (data.ready) {
        const booksRes = await fetch("/api/books");
        const booksJson = await booksRes.json();
        if (Array.isArray(booksJson.books)) {
          setBooks(booksJson.books);
        }
      }
    } catch (err) {
      setHealth({
        checked: true,
        ok: false,
        ready: false,
        error: err instanceof Error ? err.message : "無法連線伺服器",
      });
    }
  }, []);

  useEffect(() => {
    void checkHealthAndBooks();
  }, [checkHealthAndBooks]);

  const loadChapter = useCallback(
    async (bookOsis: string, chapterNum: number, targetVerseOsis: string | null = null) => {
      setChapterLoading(true);
      try {
        const res = await fetch(
          `/api/chapter?book=${encodeURIComponent(bookOsis)}&chapter=${chapterNum}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as ChapterResponse;
        setChapterData(data);
        setCurrentBook(data.book.osisRef);
        setCurrentChapter(data.chapterNum);
        setSelectedVerseOsis(targetVerseOsis);
        setPendingScrollOsis(targetVerseOsis);

        if (targetVerseOsis) {
          setGraphLoading(true);
          const vRes = await fetch(
            `/api/graph/verse?osisRef=${encodeURIComponent(targetVerseOsis)}`
          );
          if (vRes.ok) {
            const vGraph = (await vRes.json()) as SubgraphPayload;
            setGraph(vGraph);
            setGraphLabel(`經節焦點：${targetVerseOsis}`);
          } else {
            setGraph(data.graph);
            setGraphLabel(`本章關聯：${data.book.titleZh} 第 ${data.chapterNum} 章`);
          }
          setGraphLoading(false);
        } else {
          setGraph(data.graph);
          setGraphLabel(`本章關聯：${data.book.titleZh} 第 ${data.chapterNum} 章`);
        }
      } finally {
        setChapterLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (health.ready) {
      void loadChapter("Gen", 1);
    }
  }, [health.ready, loadChapter]);

  useEffect(() => {
    if (!pendingScrollOsis || chapterLoading) return;
    const el = verseRefs.current[pendingScrollOsis];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setPendingScrollOsis(null);
    }
  }, [pendingScrollOsis, chapterLoading, chapterData]);

  // Debounced search
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      setSearchOpen(false);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      setSearchOpen(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          setSearchResults((await res.json()) as SearchResponse);
        }
      } finally {
        setSearchLoading(false);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectVerse = async (osisRef: string) => {
    setSelectedVerseOsis(osisRef);
    setGraphLoading(true);
    setRightTab("graph");
    try {
      const res = await fetch(`/api/graph/verse?osisRef=${encodeURIComponent(osisRef)}`);
      if (res.ok) {
        const vGraph = (await res.json()) as SubgraphPayload;
        setGraph(vGraph);
        setGraphLabel(`經節焦點：${osisRef}`);
      }
    } finally {
      setGraphLoading(false);
    }
  };

  const handleResetChapterGraph = () => {
    if (!chapterData) return;
    setSelectedVerseOsis(null);
    setGraph(chapterData.graph);
    setGraphLabel(`本章關聯：${chapterData.book.titleZh} 第 ${chapterData.chapterNum} 章`);
    setRightTab("graph");
  };

  const fetchEntityDetail = async (id: string) => {
    setSelectedNodeId(id);
    setEntityLoading(true);
    try {
      const res = await fetch(`/api/entity/${encodeURIComponent(id)}`);
      if (res.ok) {
        const data = (await res.json()) as EntityDetailResponse;
        setEntityDetail(data);
        return data;
      }
      return null;
    } finally {
      setEntityLoading(false);
    }
  };

  const handleSelectNode = async (id: string) => {
    const node = graph.nodes.find((item) => item.id === id);
    if (node?.kind === "Verse" && node.subtitle) {
      const parts = node.subtitle.split(".");
      if (parts.length >= 3) {
        const chapterNum = Number(parts[parts.length - 2]);
        const book = parts.slice(0, -2).join(".");
        if (book && chapterNum) {
          void loadChapter(book, chapterNum, node.subtitle);
          return;
        }
      }
    }
    await fetchEntityDetail(id);
  };

  const handleInspectEntity = async (id: string) => {
    setRightTab("inspector");
    await fetchEntityDetail(id);
  };

  const handleExpandNode = async (id: string, replace = false) => {
    setGraphLoading(true);
    setRightTab("graph");
    try {
      const [expandRes, detail] = await Promise.all([
        fetch(`/api/graph/expand?id=${encodeURIComponent(id)}`),
        fetchEntityDetail(id),
      ]);
      if (expandRes.ok) {
        const expanded = (await expandRes.json()) as SubgraphPayload;
        setGraph((prev) => (replace ? expanded : mergeGraphs(prev, expanded)));
        const labelName = detail
          ? formatEntityName(detail.name, detail.nameZh, languageMode)
          : id;
        setGraphLabel(replace ? `實體視角：${labelName}` : `${graphLabel} + ${labelName}`);
      }
    } finally {
      setGraphLoading(false);
    }
  };

  const currentBookInfo = useMemo(
    () => books.find((b) => b.osisRef === currentBook) ?? chapterData?.book ?? null,
    [books, currentBook, chapterData]
  );

  const otBooks = useMemo(() => books.filter((b) => b.testament === "Old Testament"), [books]);
  const ntBooks = useMemo(() => books.filter((b) => b.testament === "New Testament"), [books]);

  const handlePrevChapter = () => {
    if (!currentBookInfo) return;
    if (currentChapter > 1) {
      void loadChapter(currentBookInfo.osisRef, currentChapter - 1);
      return;
    }
    const idx = books.findIndex((b) => b.osisRef === currentBookInfo.osisRef);
    if (idx > 0) {
      const prevBook = books[idx - 1];
      void loadChapter(prevBook.osisRef, prevBook.chapterCount);
    }
  };

  const handleNextChapter = () => {
    if (!currentBookInfo) return;
    if (currentChapter < currentBookInfo.chapterCount) {
      void loadChapter(currentBookInfo.osisRef, currentChapter + 1);
      return;
    }
    const idx = books.findIndex((b) => b.osisRef === currentBookInfo.osisRef);
    if (idx >= 0 && idx < books.length - 1) {
      const nextBook = books[idx + 1];
      void loadChapter(nextBook.osisRef, 1);
    }
  };

  if (health.checked && !health.ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 p-6">
        <div className="w-full max-w-xl rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
          <div className="flex items-center gap-3 text-amber-700">
            <Database className="h-7 w-7" />
            <h1 className="text-xl font-bold text-stone-900">Graph Bible 尚未連接到資料庫</h1>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-stone-600">
            {!health.ok
              ? `目前無法連接 Neo4j (${health.error ?? "連線失敗"})。請先啟動 Docker Neo4j 並匯入聖經資料：`
              : "Neo4j 已連線，但資料庫尚未匯入聖經圖譜資料。請執行以下指令："}
          </p>
          <pre className="mt-4 overflow-x-auto rounded-xl bg-stone-900 p-4 text-xs leading-6 text-stone-100">
{`# 1. 啟動本地 Neo4j (Docker Desktop 需先開啟)
docker compose up -d

# 2. 匯入 Theographic 知識圖譜 + 和合本中文經文
npm run db:import`}
          </pre>
          <div className="mt-5 flex items-center justify-between">
            <span className="text-xs text-stone-500">
              匯入完成後（約 1–2 分鐘），點擊右側按鈕即可開始閱讀。
            </span>
            <button
              type="button"
              onClick={() => void checkHealthAndBooks()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800"
            >
              <RefreshCw className="h-4 w-4" />
              重新檢查資料庫
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-stone-50">
      {/* Top Header */}
      <header className="z-20 flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-2.5 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-700 text-white">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-stone-900">
                Graph Bible 聖經圖譜
              </h1>
              <p className="text-[11px] text-stone-500">邊讀經 · 邊探索人物地點事件關聯</p>
            </div>
          </div>

          {/* Book & Chapter Navigation */}
          <div className="ml-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevChapter}
              className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100"
              title="上一章"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <select
              value={currentBook}
              onChange={(e) => void loadChapter(e.target.value, 1)}
              className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-sm font-medium text-stone-800 focus:border-amber-500 focus:outline-none"
            >
              <optgroup label="舊約 Old Testament">
                {otBooks.map((b) => (
                  <option key={b.id} value={b.osisRef}>
                    {b.titleZh} ({b.shortName})
                  </option>
                ))}
              </optgroup>
              <optgroup label="新約 New Testament">
                {ntBooks.map((b) => (
                  <option key={b.id} value={b.osisRef}>
                    {b.titleZh} ({b.shortName})
                  </option>
                ))}
              </optgroup>
            </select>

            <select
              value={currentChapter}
              onChange={(e) => void loadChapter(currentBook, Number(e.target.value))}
              className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-sm font-medium text-stone-800 focus:border-amber-500 focus:outline-none"
            >
              {Array.from({ length: currentBookInfo?.chapterCount ?? 1 }, (_, i) => i + 1).map(
                (ch) => (
                  <option key={ch} value={ch}>
                    第 {ch} 章
                  </option>
                )
              )}
            </select>

            <button
              type="button"
              onClick={handleNextChapter}
              className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100"
              title="下一章"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search & Language Mode */}
        <div className="flex items-center gap-3">
          <div className="relative w-64 sm:w-80">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchResults && setSearchOpen(true)}
              placeholder="搜尋人物、地名、經文 (中/英)..."
              className="w-full rounded-lg border border-stone-200 bg-stone-50 py-1.5 pl-8 pr-7 text-sm text-stone-800 placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSearchOpen(false);
                }}
                className="absolute right-2 top-2 text-stone-400 hover:text-stone-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {/* Search Dropdown */}
            {searchOpen && (
              <div className="absolute right-0 top-10 z-50 max-h-96 w-96 overflow-y-auto rounded-xl border border-stone-200 bg-white p-2 shadow-xl">
                {searchLoading ? (
                  <div className="flex items-center justify-center py-6 text-xs text-stone-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    搜尋中...
                  </div>
                ) : (
                  <>
                    {searchResults && searchResults.entities.length > 0 && (
                      <div className="mb-2">
                        <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                          人物 / 地點 / 事件
                        </div>
                        {searchResults.entities.map((ent) => {
                          const meta = ENTITY_META[ent.kind] ?? ENTITY_META.Person;
                          return (
                            <button
                              key={ent.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                void handleExpandNode(ent.id, true);
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-stone-100"
                            >
                              <span className="font-medium text-stone-800">
                                {formatEntityName(ent.name, ent.nameZh, languageMode)}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] ${meta.badgeClass}`}
                              >
                                {meta.labelZh}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {searchResults && searchResults.verses.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                          符合經文
                        </div>
                        {searchResults.verses.map((v) => (
                          <button
                            key={v.verseId}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              void loadChapter(v.bookOsis, v.chapterNum, v.osisRef);
                            }}
                            className="block w-full rounded-lg px-2.5 py-2 text-left hover:bg-amber-50/70"
                          >
                            <div className="text-xs font-semibold text-amber-800">
                              {v.bookTitleZh} {v.chapterNum}:{v.verseNum}
                            </div>
                            <div className="line-clamp-2 text-xs text-stone-600">
                              {v.verseTextZh || v.verseText}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults &&
                      searchResults.entities.length === 0 &&
                      searchResults.verses.length === 0 && (
                        <div className="py-6 text-center text-xs text-stone-500">
                          找不到符合「{searchQuery}」的結果
                        </div>
                      )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Language Mode Switcher */}
          <div className="flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-xs font-medium">
            {(
              [
                { id: "bilingual", label: "中英對照" },
                { id: "zh", label: "繁中" },
                { id: "en", label: "EN" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLanguageMode(opt.id)}
                className={`rounded-md px-2.5 py-1 transition ${
                  languageMode === opt.id
                    ? "bg-white text-stone-900 shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Left: Scripture Reader */}
        <section className="flex min-h-0 flex-col border-r border-stone-200 bg-white lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-6 py-3.5">
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                {chapterData
                  ? `${chapterData.book.titleZh} 第 ${chapterData.chapterNum} 章 · ${chapterData.book.title} ${chapterData.chapterNum}`
                  : "載入經文中..."}
              </h2>
              {chapterData && chapterData.frequentLemmas.length > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                  <span>本章原文：</span>
                  {chapterData.frequentLemmas.map((lemma) => (
                    <button
                      key={lemma.id}
                      type="button"
                      title={`${lemma.conceptNameZh ?? ""} ${lemma.gloss ?? ""}`.trim()}
                      onClick={() => void handleExpandNode(lemma.id, true)}
                      className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-medium text-sky-800 hover:bg-sky-100"
                    >
                      {lemma.surface}
                      <span className="ml-1 text-[10px] text-sky-600">{lemma.count}</span>
                    </button>
                  ))}
                </div>
              )}
              {chapterData && chapterData.writers.length > 0 && (
                <div className="mt-1 flex items-center gap-1.5 text-xs text-stone-500">
                  <span>作者：</span>
                  {chapterData.writers.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => void handleInspectEntity(w.id)}
                      className="rounded bg-indigo-50 px-1.5 py-0.5 font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      {formatEntityName(w.name, w.nameZh, languageMode)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selectedVerseOsis && (
              <button
                type="button"
                onClick={handleResetChapterGraph}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
              >
                <Network className="h-3.5 w-3.5" />
                顯示本章全圖
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
            {chapterLoading || !chapterData ? (
              <div className="flex h-48 items-center justify-center text-sm text-stone-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                讀取經文與實體關聯中...
              </div>
            ) : (
              chapterData.verses.map((verse) => {
                const isSelected = selectedVerseOsis === verse.osisRef;
                const zhParsed = segmentChineseVerse(verse.verseTextZh, verse.entities);
                const enParsed = segmentEnglishVerse(verse.mdText, verse.verseText, verse.entities);

                const unmatchedIds =
                  languageMode === "zh"
                    ? new Set(zhParsed.unmatched.map((e) => e.id))
                    : languageMode === "en"
                      ? new Set(enParsed.unmatched.map((e) => e.id))
                      : (() => {
                          const enSet = new Set(enParsed.unmatched.map((e) => e.id));
                          return new Set(
                            zhParsed.unmatched.filter((e) => enSet.has(e.id)).map((e) => e.id)
                          );
                        })();

                const remainingPills = verse.entities.filter((e) => unmatchedIds.has(e.id));

                const renderInlineSegments = (segments: VerseSegment[]) =>
                  segments.map((seg, idx) => {
                    if (!seg.entity) {
                      return seg.italic ? (
                        <em key={idx} className="italic">
                          {seg.text}
                        </em>
                      ) : (
                        <React.Fragment key={idx}>{seg.text}</React.Fragment>
                      );
                    }
                    const meta = ENTITY_META[seg.entity.kind] ?? ENTITY_META.Person;
                    const ent = seg.entity;
                    return (
                      <button
                        key={`${idx}-${ent.id}`}
                        type="button"
                        title={`${meta.labelZh}: ${formatEntityName(ent.name, ent.nameZh, languageMode)}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleExpandNode(ent.id, true);
                        }}
                        className={`mx-0.5 inline rounded px-1 py-0.2 font-medium transition cursor-pointer ${meta.inlineClass}`}
                      >
                        {seg.text}
                      </button>
                    );
                  });

                return (
                  <div
                    key={verse.id}
                    ref={(el) => {
                      verseRefs.current[verse.osisRef] = el;
                    }}
                    onClick={() => void handleSelectVerse(verse.osisRef)}
                    className={`cursor-pointer rounded-xl border p-3.5 transition ${
                      isSelected
                        ? "border-amber-400 bg-amber-50/50 ring-2 ring-amber-200"
                        : "border-stone-100 bg-stone-50/40 hover:border-stone-200 hover:bg-stone-50"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md px-1.5 text-xs font-bold ${
                          isSelected
                            ? "bg-amber-600 text-white"
                            : "bg-stone-200/80 text-stone-700"
                        }`}
                      >
                        {verse.verseNum}
                      </span>

                      <div className="flex-1 space-y-1.5">
                        {languageMode !== "en" && (
                          <p className="text-[16px] leading-relaxed text-stone-900">
                            {zhParsed.segments.length > 0
                              ? renderInlineSegments(zhParsed.segments)
                              : verse.verseTextZh || verse.verseText}
                          </p>
                        )}
                        {languageMode !== "zh" && (
                          <p
                            className={`leading-relaxed ${
                              languageMode === "bilingual"
                                ? "text-[13px] text-stone-500"
                                : "text-[15px] text-stone-800"
                            }`}
                          >
                            {enParsed.segments.length > 0
                              ? renderInlineSegments(enParsed.segments)
                              : verse.verseText}
                          </p>
                        )}

                        {remainingPills.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {remainingPills.map((ent) => {
                              const meta = ENTITY_META[ent.kind] ?? ENTITY_META.Person;
                              return (
                                <button
                                  key={`${verse.id}-${ent.id}`}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleExpandNode(ent.id, true);
                                  }}
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${meta.badgeClass}`}
                                >
                                  <span className="opacity-65">{meta.labelZh}</span>
                                  <span>{formatEntityName(ent.name, ent.nameZh, languageMode)}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {(verse.topics.length > 0 || verse.lemmas.length > 0) && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {verse.topics.map((topic) => (
                              <button
                                key={`${verse.id}-topic-${topic.id}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleExpandNode(topic.id, true);
                                }}
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${ENTITY_META.Concept.badgeClass}`}
                              >
                                <span className="opacity-65">概念</span>
                                <span>{formatEntityName(topic.name, topic.nameZh, languageMode)}</span>
                              </button>
                            ))}
                            {verse.lemmas.map((lemma) => (
                              <button
                                key={`${verse.id}-lemma-${lemma.id}`}
                                type="button"
                                title={lemma.gloss ?? undefined}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleExpandNode(lemma.id, true);
                                }}
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${ENTITY_META.Lemma.badgeClass}`}
                              >
                                <span>{lemma.surface}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Interactive Knowledge Graph & Inspector */}
        <section className="flex min-h-0 flex-col bg-stone-50 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-white px-4 py-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRightTab("graph")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  rightTab === "graph"
                    ? "bg-stone-900 text-white"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                <Network className="h-3.5 w-3.5" />
                關聯圖譜 ({graph.nodes.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab("inspector")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  rightTab === "inspector"
                    ? "bg-stone-900 text-white"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                <Info className="h-3.5 w-3.5" />
                實體詳情與出處
              </button>
            </div>

            {/* Legend */}
            <div className="flex items-center gap-2.5 text-[11px] text-stone-600">
              {(["Person", "Place", "Event", "PeopleGroup", "Concept", "Lemma"] as const).map((k) => (
                <span key={k} className="inline-flex items-center gap-1">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: ENTITY_META[k].colorHex }}
                  />
                  {ENTITY_META[k].labelZh}
                </span>
              ))}
            </div>
          </div>

          {/* Scope Bar */}
          <div className="flex items-center justify-between border-b border-stone-200 bg-stone-100/70 px-4 py-1.5 text-xs text-stone-600">
            <div className="flex items-center gap-1.5 truncate">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span className="truncate font-medium">{graphLabel}</span>
              {graphLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-stone-500" />}
            </div>
            {chapterData && (
              <button
                type="button"
                onClick={handleResetChapterGraph}
                className="shrink-0 text-[11px] font-medium text-amber-800 hover:underline"
              >
                重設為本章
              </button>
            )}
          </div>

          {/* Body */}
          <div className="relative min-h-0 flex-1">
            {rightTab === "graph" ? (
              <>
                <GraphCanvas
                  graph={graph}
                  languageMode={languageMode}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={(id) => void handleSelectNode(id)}
                  onExpandNode={(id) => void handleExpandNode(id, false)}
                />
                {entityDetail && selectedNodeId && (
                  <div className="absolute bottom-3 right-3 z-10 w-72 rounded-xl border border-stone-200 bg-white/95 p-3 shadow-lg backdrop-blur-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                            ENTITY_META[entityDetail.kind]?.badgeClass ?? ""
                          }`}
                        >
                          {ENTITY_META[entityDetail.kind]?.labelZh}
                        </span>
                        <div className="mt-1 text-sm font-bold text-stone-900">
                          {formatEntityName(entityDetail.name, entityDetail.nameZh, languageMode)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(null)}
                        className="text-stone-400 hover:text-stone-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {entityDetail.description && (
                      <p className="mt-1.5 line-clamp-2 text-xs text-stone-600">
                        {entityDetail.description}
                      </p>
                    )}
                    <div className="mt-2.5 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRightTab("inspector")}
                        className="flex-1 rounded-lg bg-stone-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-stone-700"
                      >
                        查看詳情與經文 ({entityDetail.occurrences.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExpandNode(entityDetail.id, false)}
                        className="rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                      >
                        +1 跳
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <EntityInspector
                detail={entityDetail}
                loading={entityLoading}
                languageMode={languageMode}
                onSelectEntity={(id) => void handleInspectEntity(id)}
                onExpandInGraph={(id) => void handleExpandNode(id, true)}
                onJumpToVerse={(bookOsis, chapNum, osisRef) => {
                  void loadChapter(bookOsis, chapNum, osisRef);
                }}
              />
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
