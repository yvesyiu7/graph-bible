import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import neo4j, { Driver } from "neo4j-driver";
import {
  BOOK_ZH_MAP,
  DIVISION_ZH_MAP,
  TESTAMENT_ZH_MAP,
  translatePersonName,
  translatePlaceName,
} from "./zh-glossary";
import { translateEventTitle, translateGroupName } from "./zh-events";

type RawRecord<T> = {
  id: string;
  fields: T;
};

interface BookFields {
  osisName: string;
  bookOrder: number;
  bookName: string;
  bookDiv: string;
  testament: string;
  shortName: string;
  slug: string;
  chapters?: string[];
}

interface ChapterFields {
  osisRef: string;
  book?: string[];
  chapterNum: number;
  slug?: string;
  verses?: string[];
  writer?: string[];
}

interface VerseFields {
  osisRef: string;
  book?: string[];
  chapter?: string[];
  verseNum: string;
  verseText: string;
  mdText?: string;
  verseID: string;
  yearNum?: number;
}

interface PersonFields {
  personID?: number;
  name?: string;
  displayTitle?: string;
  alsoCalled?: string;
  slug?: string;
  gender?: string;
  dictionaryText?: string | string[];
  status?: string;
  birthYear?: string;
  deathYear?: string;
  verses?: string[];
  birthPlace?: string[];
  deathPlace?: string[];
  mother?: string[];
  father?: string[];
  partners?: string[];
  children?: string[];
  siblings?: string[];
}

interface PlaceFields {
  placeID?: number;
  displayTitle?: string;
  kjvName?: string;
  esvName?: string;
  slug?: string;
  featureType?: string;
  featureSubType?: string;
  latitude?: string;
  longitude?: string;
  precision?: string;
  dictText?: string | string[];
  comment?: string;
  recogitoUri?: string;
  openBibleUri?: string;
  verses?: string[];
  eventsHere?: string[];
  peopleBorn?: string[];
  peopleDied?: string[];
  canonicalPlace?: string[];
  partOf?: string[];
  near?: string[];
}

interface EventFields {
  eventID?: number;
  title?: string;
  startDate?: string;
  duration?: string;
  sortKey?: number;
  lagType?: string;
  lag?: number;
  verses?: string[];
  participants?: string[];
  "places (from verses)"?: string[];
  predecessor?: string[];
}

interface PeopleGroupFields {
  groupName?: string;
  members?: string[];
}

interface EastonFields {
  termID?: string;
  termLabel?: string;
  dictText?: string;
  matchType?: string;
  personLookup?: string[];
  placeLookup?: string[];
}

interface CuvVerseLine {
  book_en: string;
  chapter: number;
  verse: number;
  text: string;
  text_trad: string;
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

function asText(val: string | string[] | undefined): string | null {
  if (!val) return null;
  return Array.isArray(val) ? val.join("\n\n") : val;
}

function asFloat(val: string | undefined): number | null {
  if (!val) return null;
  const n = Number.parseFloat(val);
  return Number.isFinite(n) ? n : null;
}

async function runBatched<T>(
  driver: Driver,
  database: string,
  items: T[],
  batchSize: number,
  cypher: string,
  label: string
) {
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const session = driver.session({ database });
    try {
      await session.executeWrite((tx) => tx.run(cypher, { rows: chunk }));
    } finally {
      await session.close();
    }
    const done = Math.min(i + batchSize, items.length);
    if (done === items.length || done % (batchSize * 5) === 0) {
      console.log(`  [${label}] ${done}/${items.length}`);
    }
  }
}

async function main() {
  const uri = process.env.NEO4J_URI || "bolt://localhost:7687";
  const user = process.env.NEO4J_USER || "neo4j";
  const password = process.env.NEO4J_PASSWORD || "graphbible123";
  const database = process.env.NEO4J_DATABASE || "neo4j";

  const theographicDir = path.resolve(process.cwd(), "data/raw/theographic/json");
  const cuvFile = path.resolve(process.cwd(), "data/raw/cuv/data/cuv-all.jsonl");

  if (!fs.existsSync(theographicDir) || !fs.existsSync(cuvFile)) {
    throw new Error("Raw data missing. Run `npm run data:fetch` first.");
  }

  console.log("[import] Loading JSON & CUV datasets...");
  const books = readJson<RawRecord<BookFields>[]>(path.join(theographicDir, "books.json"));
  const chapters = readJson<RawRecord<ChapterFields>[]>(path.join(theographicDir, "chapters.json"));
  const verses = readJson<RawRecord<VerseFields>[]>(path.join(theographicDir, "verses.json"));
  const people = readJson<RawRecord<PersonFields>[]>(path.join(theographicDir, "people.json"));
  const places = readJson<RawRecord<PlaceFields>[]>(path.join(theographicDir, "places.json"));
  const events = readJson<RawRecord<EventFields>[]>(path.join(theographicDir, "events.json"));
  const peopleGroups = readJson<RawRecord<PeopleGroupFields>[]>(
    path.join(theographicDir, "peopleGroups.json")
  );
  const eastons = readJson<RawRecord<EastonFields>[]>(path.join(theographicDir, "easton.json"));

  // Build CUV verse lookup keyed by `${book_en}:${chapter}:${verse}`
  const cuvLines = fs
    .readFileSync(cuvFile, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as CuvVerseLine);

  const cuvMap = new Map<string, { trad: string; simp: string }>();
  for (const row of cuvLines) {
    const key = `${row.book_en}:${row.chapter}:${row.verse}`;
    cuvMap.set(key, { trad: row.text_trad, simp: row.text });
  }
  // CUV splits 3 John 1:14 (KJV) into 1:14 and 1:15 (the single verse count difference across all 1,189 chapters)
  const john3v14 = cuvMap.get("3 John:1:14");
  const john3v15 = cuvMap.get("3 John:1:15");
  if (john3v14 && john3v15) {
    cuvMap.set("3 John:1:14", {
      trad: `${john3v14.trad} ${john3v15.trad}`,
      simp: `${john3v14.simp} ${john3v15.simp}`,
    });
  }

  const bookIdToName = new Map<string, string>(books.map((b) => [b.id, b.fields.bookName]));
  const chapterIdToNum = new Map<string, number>(chapters.map((c) => [c.id, c.fields.chapterNum]));

  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  await driver.verifyConnectivity();
  console.log(`[import] Connected to Neo4j at ${uri}`);

  try {
    // 1. Constraints & Indexes
    console.log("[import] Creating indexes & constraints...");
    const indexStatements = [
      "CREATE CONSTRAINT book_id IF NOT EXISTS FOR (b:Book) REQUIRE b.id IS UNIQUE",
      "CREATE CONSTRAINT chapter_id IF NOT EXISTS FOR (c:Chapter) REQUIRE c.id IS UNIQUE",
      "CREATE CONSTRAINT verse_id IF NOT EXISTS FOR (v:Verse) REQUIRE v.id IS UNIQUE",
      "CREATE CONSTRAINT person_id IF NOT EXISTS FOR (p:Person) REQUIRE p.id IS UNIQUE",
      "CREATE CONSTRAINT place_id IF NOT EXISTS FOR (p:Place) REQUIRE p.id IS UNIQUE",
      "CREATE CONSTRAINT event_id IF NOT EXISTS FOR (e:Event) REQUIRE e.id IS UNIQUE",
      "CREATE CONSTRAINT group_id IF NOT EXISTS FOR (g:PeopleGroup) REQUIRE g.id IS UNIQUE",
      "CREATE CONSTRAINT dict_id IF NOT EXISTS FOR (d:Dictionary) REQUIRE d.id IS UNIQUE",
      "CREATE INDEX verse_osis IF NOT EXISTS FOR (v:Verse) ON (v.osisRef)",
      "CREATE INDEX chapter_osis IF NOT EXISTS FOR (c:Chapter) ON (c.osisRef)",
      "CREATE INDEX book_order IF NOT EXISTS FOR (b:Book) ON (b.bookOrder)",
      "CREATE FULLTEXT INDEX entity_search IF NOT EXISTS FOR (n:Person|Place|Event|Book) ON EACH [n.name, n.nameZh, n.title, n.titleZh, n.alsoCalled]",
      "CREATE FULLTEXT INDEX verse_search IF NOT EXISTS FOR (v:Verse) ON EACH [v.verseText, v.verseTextZh, v.osisRef]",
    ];
    for (const stmt of indexStatements) {
      const session = driver.session({ database });
      try {
        await session.run(stmt);
      } finally {
        await session.close();
      }
    }

    // 2. Import Nodes
    console.log("[import] Importing nodes...");
    const bookRows = books.map((b) => {
      const zh = BOOK_ZH_MAP[b.fields.bookName];
      return {
        id: b.id,
        osisRef: b.fields.osisName,
        bookOrder: b.fields.bookOrder,
        title: b.fields.bookName,
        titleZh: zh?.titleZh ?? b.fields.bookName,
        shortName: b.fields.shortName,
        shortNameZh: zh?.shortZh ?? b.fields.shortName,
        slug: b.fields.slug,
        testament: b.fields.testament,
        testamentZh: TESTAMENT_ZH_MAP[b.fields.testament] ?? b.fields.testament,
        bookDiv: b.fields.bookDiv,
        bookDivZh: DIVISION_ZH_MAP[b.fields.bookDiv] ?? b.fields.bookDiv,
      };
    });

    await runBatched(
      driver,
      database,
      bookRows,
      100,
      `UNWIND $rows AS row
       MERGE (t:Testament {title: row.testament})
       SET t.titleZh = row.testamentZh
       MERGE (d:Division {title: row.bookDiv})
       SET d.titleZh = row.bookDivZh
       MERGE (b:Book {id: row.id})
       SET b.osisRef = row.osisRef,
           b.bookOrder = row.bookOrder,
           b.title = row.title,
           b.titleZh = row.titleZh,
           b.shortName = row.shortName,
           b.shortNameZh = row.shortNameZh,
           b.slug = row.slug,
           b.testament = row.testament,
           b.testamentZh = row.testamentZh,
           b.bookDiv = row.bookDiv,
           b.bookDivZh = row.bookDivZh
       MERGE (t)-[:CONTAINS]->(d)
       MERGE (t)-[:CONTAINS]->(b)
       MERGE (d)-[:CONTAINS]->(b)`,
      "Book"
    );

    const chapterRows = chapters.map((c) => ({
      id: c.id,
      osisRef: c.fields.osisRef,
      chapterNum: c.fields.chapterNum,
      slug: c.fields.slug ?? c.fields.osisRef.toLowerCase(),
    }));
    await runBatched(
      driver,
      database,
      chapterRows,
      500,
      `UNWIND $rows AS row
       MERGE (c:Chapter {id: row.id})
       SET c.osisRef = row.osisRef,
           c.chapterNum = row.chapterNum,
           c.slug = row.slug`,
      "Chapter"
    );

    const verseRows = verses.map((v) => {
      const bookName = v.fields.book?.[0] ? bookIdToName.get(v.fields.book[0]) : undefined;
      const chapNum = v.fields.chapter?.[0] ? chapterIdToNum.get(v.fields.chapter[0]) : undefined;
      const cuv = bookName && chapNum ? cuvMap.get(`${bookName}:${chapNum}:${v.fields.verseNum}`) : undefined;
      return {
        id: v.id,
        osisRef: v.fields.osisRef,
        verseNum: Number.parseInt(v.fields.verseNum, 10) || 0,
        verseId: v.fields.verseID,
        verseText: v.fields.verseText,
        verseTextZh: cuv?.trad ?? "",
        verseTextZhSimp: cuv?.simp ?? "",
        mdText: v.fields.mdText ?? v.fields.verseText,
        yearNum: v.fields.yearNum ?? null,
      };
    });
    await runBatched(
      driver,
      database,
      verseRows,
      2000,
      `UNWIND $rows AS row
       MERGE (v:Verse {id: row.id})
       SET v.osisRef = row.osisRef,
           v.verseNum = row.verseNum,
           v.verseId = row.verseId,
           v.verseText = row.verseText,
           v.verseTextZh = row.verseTextZh,
           v.verseTextZhSimp = row.verseTextZhSimp,
           v.mdText = row.mdText,
           v.yearNum = row.yearNum`,
      "Verse"
    );

    const personRows = people.map((p) => {
      const name = p.fields.name ?? p.fields.displayTitle ?? p.id;
      return {
        id: p.id,
        personId: p.fields.personID ?? null,
        name,
        nameZh: translatePersonName(name),
        title: p.fields.displayTitle ?? name,
        alsoCalled: p.fields.alsoCalled ?? null,
        slug: p.fields.slug ?? p.id,
        gender: p.fields.gender ?? null,
        description: asText(p.fields.dictionaryText),
        status: p.fields.status ?? null,
        birthYear: p.fields.birthYear ?? null,
        deathYear: p.fields.deathYear ?? null,
      };
    });
    await runBatched(
      driver,
      database,
      personRows,
      1000,
      `UNWIND $rows AS row
       MERGE (p:Person {id: row.id})
       SET p.personId = row.personId,
           p.name = row.name,
           p.nameZh = row.nameZh,
           p.title = row.title,
           p.alsoCalled = row.alsoCalled,
           p.slug = row.slug,
           p.gender = row.gender,
           p.description = row.description,
           p.status = row.status,
           p.birthYear = row.birthYear,
           p.deathYear = row.deathYear`,
      "Person"
    );

    const placeRows = places.map((p) => {
      const name = p.fields.displayTitle ?? p.fields.kjvName ?? p.id;
      return {
        id: p.id,
        placeId: p.fields.placeID ?? null,
        name,
        nameZh: translatePlaceName(name),
        kjvName: p.fields.kjvName ?? null,
        esvName: p.fields.esvName ?? null,
        slug: p.fields.slug ?? p.id,
        featureType: p.fields.featureType ?? null,
        featureSubType: p.fields.featureSubType ?? null,
        latitude: asFloat(p.fields.latitude),
        longitude: asFloat(p.fields.longitude),
        precision: p.fields.precision ?? null,
        description: asText(p.fields.dictText),
        comment: p.fields.comment ?? null,
        source: p.fields.recogitoUri ?? p.fields.openBibleUri ?? null,
      };
    });
    await runBatched(
      driver,
      database,
      placeRows,
      1000,
      `UNWIND $rows AS row
       MERGE (p:Place {id: row.id})
       SET p.placeId = row.placeId,
           p.name = row.name,
           p.nameZh = row.nameZh,
           p.kjvName = row.kjvName,
           p.esvName = row.esvName,
           p.slug = row.slug,
           p.featureType = row.featureType,
           p.featureSubType = row.featureSubType,
           p.latitude = row.latitude,
           p.longitude = row.longitude,
           p.precision = row.precision,
           p.description = row.description,
           p.comment = row.comment,
           p.source = row.source`,
      "Place"
    );

    const eventRows = events.map((e) => ({
      id: e.id,
      eventID: e.fields.eventID ?? null,
      title: e.fields.title ?? e.id,
      nameZh: translateEventTitle(e.fields.title),
      startDate: e.fields.startDate ?? null,
      duration: e.fields.duration ?? null,
      sortKey: e.fields.sortKey ?? null,
    }));
    await runBatched(
      driver,
      database,
      eventRows,
      500,
      `UNWIND $rows AS row
       MERGE (e:Event {id: row.id})
       SET e.eventID = row.eventID,
           e.title = row.title,
           e.nameZh = row.nameZh,
           e.startDate = row.startDate,
           e.duration = row.duration,
           e.sortKey = row.sortKey`,
      "Event"
    );

    const groupRows = peopleGroups.map((g) => ({
      id: g.id,
      name: g.fields.groupName ?? g.id,
      nameZh: translateGroupName(g.fields.groupName),
    }));
    await runBatched(
      driver,
      database,
      groupRows,
      200,
      `UNWIND $rows AS row
       MERGE (g:PeopleGroup {id: row.id})
       SET g.name = row.name,
           g.nameZh = row.nameZh`,
      "PeopleGroup"
    );

    const eastonRows = eastons.map((d) => ({
      id: d.id,
      termId: d.fields.termID ?? d.id,
      term: d.fields.termLabel ?? "",
      dictText: d.fields.dictText ?? "",
    }));
    await runBatched(
      driver,
      database,
      eastonRows,
      1000,
      `UNWIND $rows AS row
       MERGE (d:Dictionary {id: row.id})
       SET d.termId = row.termId,
           d.term = row.term,
           d.dictText = row.dictText`,
      "Dictionary"
    );

    // 3. Import Relationships
    console.log("[import] Importing relationships...");

    const bookChapterRels = books.flatMap((b) =>
      (b.fields.chapters ?? []).map((chapterId) => ({ bookId: b.id, chapterId }))
    );
    await runBatched(
      driver,
      database,
      bookChapterRels,
      1000,
      `UNWIND $rows AS row
       MATCH (b:Book {id: row.bookId})
       MATCH (c:Chapter {id: row.chapterId})
       MERGE (b)-[:CONTAINS]->(c)`,
      "Book->Chapter"
    );

    const chapterVerseRels = chapters.flatMap((c) =>
      (c.fields.verses ?? []).map((verseId) => ({ chapterId: c.id, verseId }))
    );
    await runBatched(
      driver,
      database,
      chapterVerseRels,
      3000,
      `UNWIND $rows AS row
       MATCH (c:Chapter {id: row.chapterId})
       MATCH (v:Verse {id: row.verseId})
       MERGE (c)-[:CONTAINS]->(v)`,
      "Chapter->Verse"
    );

    const writerRels = chapters.flatMap((c) =>
      (c.fields.writer ?? []).map((personId) => ({ chapterId: c.id, personId }))
    );
    await runBatched(
      driver,
      database,
      writerRels,
      1000,
      `UNWIND $rows AS row
       MATCH (p:Person {id: row.personId})
       MATCH (c:Chapter {id: row.chapterId})
       MERGE (p)-[:WROTE]->(c)`,
      "Person-WROTE->Chapter"
    );

    const versePersonRels = people.flatMap((p) =>
      (p.fields.verses ?? []).map((verseId) => ({ verseId, personId: p.id }))
    );
    await runBatched(
      driver,
      database,
      versePersonRels,
      3000,
      `UNWIND $rows AS row
       MATCH (v:Verse {id: row.verseId})
       MATCH (p:Person {id: row.personId})
       MERGE (v)-[:MENTIONS]->(p)`,
      "Verse-MENTIONS->Person"
    );

    const bornRels = people.flatMap((p) =>
      (p.fields.birthPlace ?? []).map((placeId) => ({ personId: p.id, placeId }))
    );
    await runBatched(
      driver,
      database,
      bornRels,
      1000,
      `UNWIND $rows AS row
       MATCH (p:Person {id: row.personId})
       MATCH (l:Place {id: row.placeId})
       MERGE (p)-[:BORN_IN]->(l)`,
      "Person-BORN_IN->Place"
    );

    const diedRels = people.flatMap((p) =>
      (p.fields.deathPlace ?? []).map((placeId) => ({ personId: p.id, placeId }))
    );
    await runBatched(
      driver,
      database,
      diedRels,
      1000,
      `UNWIND $rows AS row
       MATCH (p:Person {id: row.personId})
       MATCH (l:Place {id: row.placeId})
       MERGE (p)-[:DIED_IN]->(l)`,
      "Person-DIED_IN->Place"
    );

    const parentRels: { parentId: string; childId: string }[] = [];
    for (const p of people) {
      for (const motherId of p.fields.mother ?? []) {
        parentRels.push({ parentId: motherId, childId: p.id });
      }
      for (const fatherId of p.fields.father ?? []) {
        parentRels.push({ parentId: fatherId, childId: p.id });
      }
      for (const childId of p.fields.children ?? []) {
        parentRels.push({ parentId: p.id, childId });
      }
    }
    await runBatched(
      driver,
      database,
      parentRels,
      2000,
      `UNWIND $rows AS row
       MATCH (parent:Person {id: row.parentId})
       MATCH (child:Person {id: row.childId})
       MERGE (parent)-[:PARENT_OF]->(child)`,
      "Person-PARENT_OF->Person"
    );

    const partnerRels = people.flatMap((p) =>
      (p.fields.partners ?? []).map((partnerId) => ({ a: p.id, b: partnerId }))
    );
    await runBatched(
      driver,
      database,
      partnerRels,
      1000,
      `UNWIND $rows AS row
       MATCH (a:Person {id: row.a})
       MATCH (b:Person {id: row.b})
       MERGE (a)-[:PARTNER_OF]->(b)`,
      "Person-PARTNER_OF->Person"
    );

    const versePlaceRels = places.flatMap((p) =>
      (p.fields.verses ?? []).map((verseId) => ({ verseId, placeId: p.id }))
    );
    await runBatched(
      driver,
      database,
      versePlaceRels,
      3000,
      `UNWIND $rows AS row
       MATCH (v:Verse {id: row.verseId})
       MATCH (l:Place {id: row.placeId})
       MERGE (v)-[:MENTIONS]->(l)`,
      "Verse-MENTIONS->Place"
    );

    const partOfRels = places.flatMap((p) =>
      (p.fields.partOf ?? []).map((parentId) => ({ childId: p.id, parentId }))
    );
    await runBatched(
      driver,
      database,
      partOfRels,
      1000,
      `UNWIND $rows AS row
       MATCH (c:Place {id: row.childId})
       MATCH (p:Place {id: row.parentId})
       MERGE (c)-[:PART_OF]->(p)`,
      "Place-PART_OF->Place"
    );

    const nearRels = places.flatMap((p) =>
      (p.fields.near ?? []).map((otherId) => ({ a: p.id, b: otherId }))
    );
    await runBatched(
      driver,
      database,
      nearRels,
      1000,
      `UNWIND $rows AS row
       MATCH (a:Place {id: row.a})
       MATCH (b:Place {id: row.b})
       MERGE (a)-[:NEAR]->(b)`,
      "Place-NEAR->Place"
    );

    const eventVerseRels = events.flatMap((e) =>
      (e.fields.verses ?? []).map((verseId) => ({ verseId, eventId: e.id }))
    );
    await runBatched(
      driver,
      database,
      eventVerseRels,
      2000,
      `UNWIND $rows AS row
       MATCH (v:Verse {id: row.verseId})
       MATCH (e:Event {id: row.eventId})
       MERGE (v)-[:DESCRIBES]->(e)`,
      "Verse-DESCRIBES->Event"
    );

    const eventParticipantRels = events.flatMap((e) =>
      (e.fields.participants ?? []).map((personId) => ({ personId, eventId: e.id }))
    );
    await runBatched(
      driver,
      database,
      eventParticipantRels,
      1000,
      `UNWIND $rows AS row
       MATCH (p:Person {id: row.personId})
       MATCH (e:Event {id: row.eventId})
       MERGE (p)-[:PARTICIPATED_IN]->(e)`,
      "Person-PARTICIPATED_IN->Event"
    );

    const eventPlaceRels = events.flatMap((e) =>
      (e.fields["places (from verses)"] ?? []).map((placeId) => ({ eventId: e.id, placeId }))
    );
    await runBatched(
      driver,
      database,
      eventPlaceRels,
      1000,
      `UNWIND $rows AS row
       MATCH (e:Event {id: row.eventId})
       MATCH (l:Place {id: row.placeId})
       MERGE (e)-[:OCCURRED_IN]->(l)`,
      "Event-OCCURRED_IN->Place"
    );

    const eventSeqRels = events.flatMap((e) =>
      (e.fields.predecessor ?? []).map((prevId) => ({ prevId, eventId: e.id }))
    );
    await runBatched(
      driver,
      database,
      eventSeqRels,
      500,
      `UNWIND $rows AS row
       MATCH (prev:Event {id: row.prevId})
       MATCH (curr:Event {id: row.eventId})
       MERGE (prev)-[:PRECEDES]->(curr)`,
      "Event-PRECEDES->Event"
    );

    const groupMemberRels = peopleGroups.flatMap((g) =>
      (g.fields.members ?? []).map((personId) => ({ personId, groupId: g.id }))
    );
    await runBatched(
      driver,
      database,
      groupMemberRels,
      1000,
      `UNWIND $rows AS row
       MATCH (p:Person {id: row.personId})
       MATCH (g:PeopleGroup {id: row.groupId})
       MERGE (p)-[:MEMBER_OF]->(g)`,
      "Person-MEMBER_OF->PeopleGroup"
    );

    console.log("[import] Complete! All bilingual Bible nodes and graph relationships loaded into Neo4j.");
  } finally {
    await driver.close();
  }
}

main().catch((err) => {
  console.error("[import] Failed:", err);
  process.exit(1);
});
