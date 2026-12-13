/**
 * Hand-maintained concept list. Lemma keys are simple Strong numbers
 * (no leading zeros). Edit this file, then run `npm run db:sync-concepts`.
 * That refreshes Concept, Lemma text, REALIZES, and CONTRASTS.
 * Verse links (USES) stay until `npm run db:import-concepts`.
 *
 * Lemma text and glosses follow STEP Bible (CC BY 4.0): https://www.stepbible.org/
 */

export type LemmaLanguage = "hbo" | "grc";

export interface ConceptLemma {
  /** Simple Strong number, e.g. G26 or H157. */
  strong: string;
  surface: string;
  language: LemmaLanguage;
  pos: "noun" | "verb" | "adjective";
  gloss: string;
}

export interface ConceptEntry {
  id: string;
  name: string;
  nameZh: string;
  lemmas: ConceptLemma[];
  /** Other concept ids. Not inferred from co-occurrence. */
  contrasts: string[];
}

export const CONCEPT_SOURCE =
  "概念名單是手寫對照。詞條與經節用詞來自 STEP Bible（CC BY 4.0），https://www.stepbible.org/";

export const CONCEPTS: ConceptEntry[] = [
  {
    id: "concept-faith",
    name: "Faith",
    nameZh: "信",
    contrasts: [],
    lemmas: [
      { strong: "G4102", surface: "πίστις", language: "grc", pos: "noun", gloss: "faith, trust" },
      { strong: "G4100", surface: "πιστεύω", language: "grc", pos: "verb", gloss: "believe, trust" },
      { strong: "H530", surface: "אֱמוּנָה", language: "hbo", pos: "noun", gloss: "firmness, faithfulness" },
      { strong: "H539", surface: "אָמַן", language: "hbo", pos: "verb", gloss: "confirm, believe" },
    ],
  },
  {
    id: "concept-hope",
    name: "Hope",
    nameZh: "望",
    contrasts: [],
    lemmas: [
      { strong: "G1680", surface: "ἐλπίς", language: "grc", pos: "noun", gloss: "hope, expectation" },
      { strong: "G1679", surface: "ἐλπίζω", language: "grc", pos: "verb", gloss: "hope, expect" },
      { strong: "H8615", surface: "תִּקְוָה", language: "hbo", pos: "noun", gloss: "hope, cord" },
      { strong: "H3176", surface: "יָחַל", language: "hbo", pos: "verb", gloss: "wait, hope" },
    ],
  },
  {
    id: "concept-love",
    name: "Love",
    nameZh: "愛",
    contrasts: [],
    lemmas: [
      { strong: "G26", surface: "ἀγάπη", language: "grc", pos: "noun", gloss: "love" },
      { strong: "G25", surface: "ἀγαπάω", language: "grc", pos: "verb", gloss: "love" },
      { strong: "G5368", surface: "φιλέω", language: "grc", pos: "verb", gloss: "love, kiss, befriend" },
      { strong: "H157", surface: "אָהַב", language: "hbo", pos: "verb", gloss: "love" },
      { strong: "H160", surface: "אַהֲבָה", language: "hbo", pos: "noun", gloss: "love" },
    ],
  },
  {
    id: "concept-sin",
    name: "Sin",
    nameZh: "罪",
    contrasts: ["concept-righteousness"],
    lemmas: [
      { strong: "G266", surface: "ἁμαρτία", language: "grc", pos: "noun", gloss: "sin" },
      { strong: "G264", surface: "ἁμαρτάνω", language: "grc", pos: "verb", gloss: "sin" },
      { strong: "G458", surface: "ἀνομία", language: "grc", pos: "noun", gloss: "lawlessness" },
      { strong: "G3900", surface: "παράπτωμα", language: "grc", pos: "noun", gloss: "trespass" },
      { strong: "H2403", surface: "חַטָּאת", language: "hbo", pos: "noun", gloss: "sin, sin-offering" },
      { strong: "H5771", surface: "עָוֹן", language: "hbo", pos: "noun", gloss: "iniquity, guilt" },
      { strong: "H6588", surface: "פֶּשַׁע", language: "hbo", pos: "noun", gloss: "transgression" },
    ],
  },
  {
    id: "concept-righteousness",
    name: "Righteousness",
    nameZh: "義",
    contrasts: ["concept-sin"],
    lemmas: [
      { strong: "G1343", surface: "δικαιοσύνη", language: "grc", pos: "noun", gloss: "righteousness" },
      { strong: "G1342", surface: "δίκαιος", language: "grc", pos: "adjective", gloss: "righteous, just" },
      { strong: "H6666", surface: "צְדָקָה", language: "hbo", pos: "noun", gloss: "righteousness" },
      { strong: "H6664", surface: "צֶדֶק", language: "hbo", pos: "noun", gloss: "rightness, justice" },
    ],
  },
  {
    id: "concept-grace",
    name: "Grace",
    nameZh: "恩典",
    contrasts: [],
    lemmas: [
      { strong: "G5485", surface: "χάρις", language: "grc", pos: "noun", gloss: "grace, favor" },
      { strong: "H2580", surface: "חֵן", language: "hbo", pos: "noun", gloss: "favor, grace" },
    ],
  },
];

export function lemmaConceptId(strong: string): string | null {
  for (const concept of CONCEPTS) {
    if (concept.lemmas.some((lemma) => lemma.strong === strong)) return concept.id;
  }
  return null;
}

export function allLemmas(): Array<ConceptLemma & { conceptId: string }> {
  return CONCEPTS.flatMap((concept) =>
    concept.lemmas.map((lemma) => ({ ...lemma, conceptId: concept.id }))
  );
}
