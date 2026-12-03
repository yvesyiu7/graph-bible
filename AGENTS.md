# Graph Bible — agent 指引

中英對照聖經閱讀器。資料在 Neo4j，畫面是單頁 Next.js。進度與已知缺口見 `PROGRESS.md`；給人看的啟動步驟見 `README.md`。

## 技術棧

- Next.js 15 App Router、React 19、TypeScript（`strict`）、Tailwind CSS 4。路徑別名 `@/*` → `src/*`。
- 圖：Cytoscape.js（`cose` 佈局）。圖示：`lucide-react`。
- 資料庫：Neo4j 5，官方 `neo4j-driver`。本機 `docker compose up -d`，Bolt `localhost:7687`。
- 腳本用 `tsx`。環境變數從 `.env` 讀（範本 `.env.example`）。不要把 `.env` 或 `data/raw/` 提交。

```bash
npm install
npm run data:fetch    # clone 上游到 data/raw/
npm run db:import     # 全量匯入（會 MERGE，可重跑）
npm run db:sync-zh    # 只更新 nameZh
npm run dev           # http://localhost:3000
```

改完 UI 要用瀏覽器走一次：開章、點經節、點實體、搜尋中文與英文、上一章／下一章。Neo4j 沒開時，首頁應出現連線說明而不是白屏。

## 目錄

| 路徑 | 職責 |
| --- | --- |
| `src/app/page.tsx` | 唯一頁面，渲染 `GraphBibleApp` |
| `src/app/api/**` | 讀取 API，全部 `runRead` |
| `src/components/GraphBibleApp.tsx` | 閱讀器狀態：書章、語言、搜尋、圖、詳情 |
| `src/components/GraphCanvas.tsx` | Cytoscape。單擊選節點，雙擊展開 |
| `src/components/EntityInspector.tsx` | 實體詳情與出處 |
| `src/lib/neo4j.ts` | driver 單例、`runRead`、關係中文標籤 |
| `src/lib/graph-queries.ts` | 由實體 id 組 1 跳子圖 |
| `src/lib/verse-inline.ts` | 把經文切成可點的實體片段 |
| `src/lib/types.ts` | API 與 UI 共用型別 |
| `scripts/fetch-data.ts` | clone 上游 |
| `scripts/import-neo4j.ts` | 唯一的寫入圖資料腳本 |
| `scripts/zh-glossary.ts` | 書卷、人物、地點中文名 |
| `scripts/zh-events.ts` | 事件、群體中文名 |
| `scripts/sync-zh.ts` | 把對照表補進已匯入的庫 |

API：

- `GET /api/health` — 連線與數量；`ready` 要求至少有書和節
- `GET /api/books`
- `GET /api/chapter?book=&chapter=` — 經文、作者、本章摘要圖
- `GET /api/graph/verse?id=&osisRef=`
- `GET /api/graph/expand?id=`
- `GET /api/entity/[id]`
- `GET /api/search?q=`

## 資料約定

節點標籤：`Testament`、`Division`、`Book`、`Chapter`、`Verse`、`Person`、`Place`、`Event`、`PeopleGroup`、`Dictionary`。

- 主鍵是 Theographic 的 `id`（Airtable record id），不是 OSIS。OSIS 在 `osisRef`（例如 `Gen.1.1`）。
- 顯示名：英文 `name` 或 `title`；繁中 `nameZh`。書卷用 `titleZh` / `shortNameZh`。
- 經文：`verseText`（KJV）、`mdText`（含斜體 `_..._` 與 `/person|place/{slug}` 連結）、`verseTextZh`（和合本繁體）、`verseTextZhSimp`。
- 實體種類由標籤決定，順序固定：Person → Place → Event → 其餘當 PeopleGroup（`pickEntityKind`）。
- 關係中文標籤只維護 `src/lib/neo4j.ts` 的 `RELATION_LABELS`。英文圖上標籤在 `src/lib/ui-helpers.ts` 的 `RELATION_LABELS_EN`。新增關係時兩處一起改，並把類型加進 `graph-queries.ts` 的 `ENTITY_REL_TYPES`，否則展開圖看不到。

中文名是手寫對照，鍵必須與匯入時的英文名完全一致（人物 `name`、地點 `displayTitle`、事件 `title`、群體 `groupName`）。對不到就保持 `nameZh = null`，UI 會退回英文。改譯名優先改對照表再跑 `db:sync-zh`，不要只改資料庫。

`data/raw/` 是上游原文，不要手改。圖結構的變更放在 `import-neo4j.ts`。

## 改程式時

- UI 文案用繁體中文。型別、API、Cypher 識別字維持英文。
- 新的 API 回傳沿用 `src/lib/types.ts`。Neo4j integer 一定經 `toPlainValue`，不要把 driver 物件直接 `NextResponse.json`。
- 查詢維持唯讀。寫入只在 `scripts/`。
- 客戶端已經很大。新互動優先抽元件或 hook，不要繼續把無關狀態堆進 `GraphBibleApp`。
- 圖的顏色與種類標籤以 `ENTITY_META` 為準。
- 本章圖、鄰居、出處、搜尋都有硬上限（40 實體、120 鄰居、60 出處、20 搜尋）。要改行為就改這些上限並在 `PROGRESS.md` 記一筆，不要另做一套靜默截斷。
- 中文標亮跳過事件，而且單字只允許「神」。放寬規則前先用創世記家譜和福音書抽查，避免短詞誤標。
- 預設密碼只作本機 fallback。部署用環境變數，不要把真實密碼寫進程式或文件。

## 不要做的事

- 不要把 Theographic 或和合本資料檔提交進 git。
- 不要為了單頁功能加路由或狀態庫，除非任務就是做可分享網址。
- 不要在 API 裡拼使用者輸入進 Cypher 字串；搜尋字串走參數。
- 不要假設 `nameZh`、詞典說明、座標一定存在。
