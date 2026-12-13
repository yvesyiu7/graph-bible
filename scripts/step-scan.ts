import fs from "node:fs";
import readline from "node:readline";
import { lemmaConceptId } from "./concepts";

/** STEP Bible book codes to Theographic OSIS book codes. */
const STEP_TO_OSIS: Record<string, string> = {
  Gen: "Gen",
  Exo: "Exod",
  Lev: "Lev",
  Num: "Num",
  Deu: "Deut",
  Jos: "Josh",
  Jdg: "Judg",
  Rut: "Ruth",
  "1Sa": "1Sam",
  "2Sa": "2Sam",
  "1Ki": "1Kgs",
  "2Ki": "2Kgs",
  "1Ch": "1Chr",
  "2Ch": "2Chr",
  Ezr: "Ezra",
  Neh: "Neh",
  Est: "Esth",
  Job: "Job",
  Psa: "Ps",
  Pro: "Prov",
  Ecc: "Eccl",
  Sng: "Song",
  Isa: "Isa",
  Jer: "Jer",
  Lam: "Lam",
  Ezk: "Ezek",
  Dan: "Dan",
  Hos: "Hos",
  Jol: "Joel",
  Amo: "Amos",
  Oba: "Obad",
  Jon: "Jonah",
  Mic: "Mic",
  Nam: "Nah",
  Hab: "Hab",
  Zep: "Zeph",
  Hag: "Hag",
  Zec: "Zech",
  Mal: "Mal",
  Mat: "Matt",
  Mrk: "Mark",
  Luk: "Luke",
  Jhn: "John",
  Act: "Acts",
  Rom: "Rom",
  "1Co": "1Cor",
  "2Co": "2Cor",
  Gal: "Gal",
  Eph: "Eph",
  Php: "Phil",
  Col: "Col",
  "1Th": "1Thess",
  "2Th": "2Thess",
  "1Ti": "1Tim",
  "2Ti": "2Tim",
  Tit: "Titus",
  Phm: "Phlm",
  Heb: "Heb",
  Jas: "Jas",
  "1Pe": "1Pet",
  "2Pe": "2Pet",
  "1Jn": "1John",
  "2Jn": "2John",
  "3Jn": "3John",
  Jud: "Jude",
  Rev: "Rev",
};

const REF_RE = /^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)/;
const STRONG_RE = /([GH])0*(\d+)/gi;

export function stepRefToOsis(raw: string): string | null {
  const match = REF_RE.exec(raw);
  if (!match) return null;
  const book = STEP_TO_OSIS[match[1]];
  if (!book) return null;
  return `${book}.${match[2]}.${match[3]}`;
}

export function normalizeStrong(raw: string): string | null {
  const match = /([GH])0*(\d+)/i.exec(raw);
  if (!match) return null;
  return `${match[1].toUpperCase()}${Number(match[2])}`;
}

export interface VerseLemmaUse {
  osisRef: string;
  strong: string;
}

/** Scan a STEP tagged text for Strong numbers that belong to the concept list. */
export async function scanStepFile(filePath: string): Promise<VerseLemmaUse[]> {
  const found: VerseLemmaUse[] = [];
  const seen = new Set<string>();
  const stream = fs.createReadStream(filePath, { encoding: "utf8" });
  const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });

  for await (const line of lines) {
    if (!REF_RE.test(line)) continue;
    const fields = line.split("\t");
    const osisRef = stepRefToOsis(fields[0] ?? "");
    if (!osisRef) continue;
    const strongs = new Set<string>();
    for (const field of fields) {
      STRONG_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = STRONG_RE.exec(field)) !== null) {
        const strong = `${match[1].toUpperCase()}${Number(match[2])}`;
        if (lemmaConceptId(strong)) strongs.add(strong);
      }
    }
    for (const strong of strongs) {
      const key = `${osisRef}|${strong}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ osisRef, strong });
    }
  }

  return found;
}
