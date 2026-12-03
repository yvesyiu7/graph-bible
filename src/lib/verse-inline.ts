import { EntityTag } from "./types";

export interface VerseSegment {
  text: string;
  entity?: EntityTag;
  italic?: boolean;
}

const SINGLE_CHAR_ALLOWED = new Set(["神"]);

function extractChineseTerms(nameZh: string): string[] {
  const cleaned = nameZh.replace(/（[^）]*）/g, "").replace(/\([^)]*\)/g, "");
  const parts = cleaned
    .split(/[/／、]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const expanded = new Set<string>();
  for (const part of parts) {
    expanded.add(part);
    if (part === "耶穌基督") {
      expanded.add("耶穌");
      expanded.add("基督");
    } else if (part === "施洗約翰") {
      expanded.add("約翰");
    } else if (part === "本丟彼拉多") {
      expanded.add("彼拉多");
    } else if (part === "抹大拉的馬利亞") {
      expanded.add("馬利亞");
    } else if (part === "希律安提帕" || part === "希律亞基帕一世") {
      expanded.add("希律");
    } else if (part === "西門彼得") {
      expanded.add("彼得");
      expanded.add("西門");
    }
  }

  return Array.from(expanded).filter((t) => t.length >= 2 || SINGLE_CHAR_ALLOWED.has(t));
}

export function segmentChineseVerse(
  textZh: string,
  entities: EntityTag[]
): { segments: VerseSegment[]; unmatched: EntityTag[] } {
  if (!textZh) {
    return { segments: [], unmatched: entities };
  }

  const candidates: { term: string; entity: EntityTag }[] = [];
  for (const ent of entities) {
    if (ent.kind === "Event" || !ent.nameZh) continue;
    for (const term of extractChineseTerms(ent.nameZh)) {
      candidates.push({ term, entity: ent });
    }
  }

  // Prefer longest term matches first
  candidates.sort((a, b) => b.term.length - a.term.length);

  // Find non-overlapping matches
  const matches: { start: number; end: number; entity: EntityTag }[] = [];
  const occupied = new Array<boolean>(textZh.length).fill(false);

  for (const cand of candidates) {
    let searchFrom = 0;
    while (searchFrom < textZh.length) {
      const idx = textZh.indexOf(cand.term, searchFrom);
      if (idx === -1) break;
      const end = idx + cand.term.length;
      let overlaps = false;
      for (let i = idx; i < end; i++) {
        if (occupied[i]) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) {
        for (let i = idx; i < end; i++) {
          occupied[i] = true;
        }
        matches.push({ start: idx, end, entity: cand.entity });
      }
      searchFrom = end;
    }
  }

  matches.sort((a, b) => a.start - b.start);

  const segments: VerseSegment[] = [];
  const matchedIds = new Set<string>();
  let cursor = 0;

  for (const m of matches) {
    if (m.start > cursor) {
      segments.push({ text: textZh.slice(cursor, m.start) });
    }
    segments.push({
      text: textZh.slice(m.start, m.end),
      entity: m.entity,
    });
    matchedIds.add(m.entity.id);
    cursor = m.end;
  }

  if (cursor < textZh.length) {
    segments.push({ text: textZh.slice(cursor) });
  }

  const unmatched = entities.filter((e) => !matchedIds.has(e.id));
  return { segments, unmatched };
}

function pushPlainWithItalics(segments: VerseSegment[], raw: string) {
  const italicRegex = /_([^_]+)_/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = italicRegex.exec(raw)) !== null) {
    if (m.index > last) {
      segments.push({ text: raw.slice(last, m.index) });
    }
    segments.push({ text: m[1], italic: true });
    last = m.index + m[0].length;
  }
  if (last < raw.length) {
    segments.push({ text: raw.slice(last) });
  }
}

export function segmentEnglishVerse(
  mdText: string,
  plainText: string,
  entities: EntityTag[]
): { segments: VerseSegment[]; unmatched: EntityTag[] } {
  const source = mdText || plainText;
  if (!source) {
    return { segments: [], unmatched: entities };
  }

  const slugMap = new Map<string, EntityTag>();
  for (const ent of entities) {
    if (ent.slug) {
      slugMap.set(ent.slug, ent);
    }
  }

  const linkRegex = /\[([^\]]+)\]\(\/(?:person|place)\/([^)]+)\)/g;
  const segments: VerseSegment[] = [];
  const matchedIds = new Set<string>();
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = linkRegex.exec(source)) !== null) {
    if (match.index > cursor) {
      pushPlainWithItalics(segments, source.slice(cursor, match.index));
    }
    const label = match[1];
    const slug = match[2];
    const entity = slugMap.get(slug);
    if (entity) {
      matchedIds.add(entity.id);
      segments.push({ text: label, entity });
    } else {
      segments.push({ text: label });
    }
    cursor = match.index + match[0].length;
  }

  if (cursor < source.length) {
    pushPlainWithItalics(segments, source.slice(cursor));
  }

  const unmatched = entities.filter((e) => !matchedIds.has(e.id));
  return { segments, unmatched };
}
