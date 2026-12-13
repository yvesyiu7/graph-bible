import { EntityKind, LanguageMode } from "./types";

export const ENTITY_META: Record<
  EntityKind,
  {
    labelZh: string;
    labelEn: string;
    badgeClass: string;
    inlineClass: string;
    colorHex: string;
    borderHex: string;
  }
> = {
  Person: {
    labelZh: "人物",
    labelEn: "Person",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100",
    inlineClass:
      "text-indigo-700 bg-indigo-50/90 border-b-2 border-indigo-300 hover:bg-indigo-100 hover:border-indigo-500",
    colorHex: "#4f46e5",
    borderHex: "#312e81",
  },
  Place: {
    labelZh: "地點",
    labelEn: "Place",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100",
    inlineClass:
      "text-emerald-700 bg-emerald-50/90 border-b-2 border-emerald-300 hover:bg-emerald-100 hover:border-emerald-500",
    colorHex: "#059669",
    borderHex: "#064e3b",
  },
  Event: {
    labelZh: "事件",
    labelEn: "Event",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100",
    inlineClass:
      "text-amber-800 bg-amber-50/90 border-b-2 border-amber-300 hover:bg-amber-100 hover:border-amber-500",
    colorHex: "#d97706",
    borderHex: "#78350f",
  },
  PeopleGroup: {
    labelZh: "群體",
    labelEn: "Group",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100",
    inlineClass:
      "text-purple-700 bg-purple-50/90 border-b-2 border-purple-300 hover:bg-purple-100 hover:border-purple-500",
    colorHex: "#7c3aed",
    borderHex: "#4c1d95",
  },
  Concept: {
    labelZh: "概念",
    labelEn: "Concept",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100",
    inlineClass:
      "text-rose-700 bg-rose-50/90 border-b-2 border-rose-300 hover:bg-rose-100 hover:border-rose-500",
    colorHex: "#e11d48",
    borderHex: "#881337",
  },
  Lemma: {
    labelZh: "詞條",
    labelEn: "Lemma",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100",
    inlineClass:
      "text-sky-800 bg-sky-50/90 border-b-2 border-sky-300 hover:bg-sky-100 hover:border-sky-500",
    colorHex: "#0284c7",
    borderHex: "#0c4a6e",
  },
  Verse: {
    labelZh: "經節",
    labelEn: "Verse",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200 hover:bg-stone-200",
    inlineClass: "text-stone-700",
    colorHex: "#78716c",
    borderHex: "#44403c",
  },
};

export function formatEntityName(
  name: string,
  nameZh?: string | null,
  mode: LanguageMode = "bilingual"
): string {
  if (mode === "en") return name;
  if (mode === "zh") return nameZh || name;
  if (nameZh && nameZh !== name) {
    return `${nameZh} (${name})`;
  }
  return name;
}

export function formatGraphNodeLabel(
  name: string,
  nameZh: string | null | undefined,
  mode: LanguageMode
): string {
  if (mode === "en") return name;
  if (mode === "zh") return nameZh || name;
  if (nameZh && nameZh !== name) {
    return `${nameZh}\n${name}`;
  }
  return name;
}

const RELATION_LABELS_EN: Record<string, string> = {
  PARENT_OF: "parent of",
  PARTNER_OF: "partner of",
  BORN_IN: "born in",
  DIED_IN: "died in",
  PART_OF: "part of",
  NEAR: "near",
  PARTICIPATED_IN: "participated in",
  OCCURRED_IN: "occurred in",
  PRECEDES: "precedes",
  MEMBER_OF: "member of",
  WROTE: "wrote",
  USES: "uses",
  REALIZES: "realizes",
  CO_OCCURS: "co-occurs",
  CONTRASTS: "contrasts",
  CROSS_REF: "cross reference",
};

export function formatEdgeLabel(
  relType: string,
  zhLabel: string,
  mode: LanguageMode
): string {
  if (mode === "en") {
    return RELATION_LABELS_EN[relType] ?? relType.toLowerCase().replace(/_/g, " ");
  }
  return zhLabel;
}
