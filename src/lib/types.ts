export type EntityKind = "Person" | "Place" | "Event" | "PeopleGroup" | "Concept" | "Lemma" | "Verse";

export type LanguageMode = "bilingual" | "zh" | "en";

export interface BookInfo {
  id: string;
  osisRef: string;
  bookOrder: number;
  title: string;
  titleZh: string;
  shortName: string;
  shortNameZh: string;
  testament: string;
  testamentZh: string;
  bookDiv: string;
  bookDivZh: string;
  chapterCount: number;
}

export interface EntityTag {
  id: string;
  kind: EntityKind;
  name: string;
  nameZh: string | null;
  slug?: string | null;
}

export interface VerseLemma {
  id: string;
  surface: string;
  gloss: string | null;
  language: string;
  pos: string | null;
  conceptId: string;
}

export interface VerseItem {
  id: string;
  osisRef: string;
  verseNum: number;
  verseText: string;
  verseTextZh: string;
  verseTextZhSimp: string;
  mdText: string;
  entities: EntityTag[];
  topics: EntityTag[];
  lemmas: VerseLemma[];
}

export interface GraphNodeData {
  id: string;
  label: string;
  labelZh: string | null;
  kind: EntityKind;
  subtitle?: string | null;
  inCurrentScope?: boolean;
}

export interface GraphEdgeData {
  id: string;
  source: string;
  target: string;
  type: string;
  label: string;
}

export interface SubgraphPayload {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
}

export interface ChapterResponse {
  book: BookInfo;
  chapterNum: number;
  chapterOsisRef: string;
  writers: EntityTag[];
  verses: VerseItem[];
  graph: SubgraphPayload;
  frequentLemmas: Array<VerseLemma & { count: number; conceptNameZh: string | null }>;
}

export interface EntityOccurrence {
  verseId: string;
  osisRef: string;
  bookOsis: string;
  bookTitle: string;
  bookTitleZh: string;
  chapterNum: number;
  verseNum: number;
  verseText: string;
  verseTextZh: string;
}

export interface EntityDetailResponse {
  id: string;
  kind: EntityKind;
  name: string;
  nameZh: string | null;
  alsoCalled: string | null;
  gender: string | null;
  birthYear: string | null;
  deathYear: string | null;
  featureType: string | null;
  latitude: number | null;
  longitude: number | null;
  startDate: string | null;
  duration: string | null;
  description: string | null;
  neighbors: {
    relation: string;
    direction: "in" | "out";
    node: EntityTag;
  }[];
  occurrences: EntityOccurrence[];
}

export interface SearchResponse {
  entities: EntityTag[];
  verses: EntityOccurrence[];
}
