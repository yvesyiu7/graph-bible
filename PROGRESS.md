# Graph Bible 進度

快照日期：2026-12-04。版本 `0.1.0`。程式已在 GitHub `main`（`a775636`）：https://github.com/yvesyiu7/graph-bible

本機讀經與圖譜已用瀏覽器看過。網站還沒上線，也還沒有測試與部署設定檔。

## 現在能做的事

單一頁面（`/`）的閱讀器已經接上 Neo4j：

- 66 卷書、章節切換，可跨書上一章／下一章。
- 語言模式：中英對照、繁中、English (KJV)。經文是 KJV（Theographic `verseText` / `mdText`）加上 1919 和合本繁體與簡體。
- 點經節，右側換成該節的 1 跳關聯圖；可回到「本章全圖」。
- 中文經文用 `nameZh` 做最長匹配標亮人物與地點；英文用 Theographic markdown 裡的 `/person/`、`/place/` 連結。對不上的實體改以標籤列在節文下方。
- 點標籤或雙擊圖譜節點，以該實體為中心重畫圖。單擊節點開詳情。
- 詳情含別名、年代、座標（連到 OpenStreetMap）、Easton / 詞典英文說明、鄰居、最多 60 處出處，出處可跳回經文。
- 搜尋人物、地點、事件、群體（名稱、中文名、別名）與經文（繁中、簡中、英文、精確 OSIS），各最多 20 筆。
- Neo4j 沒開或還沒匯入時，首頁顯示啟動與匯入指令。

資料管線：

- `npm run data:fetch` clone Theographic 與 `bible-cuv-dataset` 到 `data/raw/`（已 gitignore）。
- `npm run db:import` 建唯一約束與索引，寫入書卷、章、節、人物、地點、事件、群體、詞典節點，以及下面的關係。
- `npm run db:sync-zh` 用同一套對照表，只更新已存在節點的 `nameZh`，不必整庫重匯。
- 約翰三書 KJV 1:14 對應和合本 1:14＋1:15，匯入時已合併。

圖譜關係（已匯入）：

| 關係 | 意義 |
| --- | --- |
| `CONTAINS` | 約 → 部類／書；書 → 章；章 → 節 |
| `WROTE` | 人物著寫章 |
| `MENTIONS` | 節提到人物或地點 |
| `DESCRIBES` | 節描述事件 |
| `PARENT_OF` / `PARTNER_OF` | 父母、配偶 |
| `BORN_IN` / `DIED_IN` | 出生地、逝世地 |
| `PART_OF` / `NEAR` | 地點從屬、鄰近 |
| `PARTICIPATED_IN` | 人物參與事件 |
| `OCCURRED_IN` | 事件發生地 |
| `PRECEDES` | 事件先後 |
| `MEMBER_OF` | 人物屬於群體 |

中文名對照（精確鍵，對不到就留英文）：

- 書卷 66 卷、約與部類：`scripts/zh-glossary.ts`
- 人物約 362 筆、地點約 233 筆：同檔
- 事件約 501 筆、群體 24 筆：`scripts/zh-events.ts`

## 2026-12-04 已驗證

Docker Desktop 的 `graph-bible-neo4j`（Neo4j 5 community）為 healthy。`/api/health` 回傳：

| 書卷 | 經節 | 人物 | 地點 | 事件 |
| --- | --- | --- | --- | --- |
| 66 | 31,102 | 3,068 | 1,296 | 501 |

`npm run dev` 曾開在 http://localhost:3000。創世記第 1 章為中英對照，作者顯示摩西，右側本章圖有 33 個節點。該開發伺服器後來已停止；Neo4j 容器不受影響。

網站不是 Docker 容器。Docker 只跑資料庫。`.env` 沒有進 git。

## 做了一半

- **本章圖是摘要，不是全圖。** 一章只取出現次數最高的 40 個實體。實體數 ≤ 15 才再拉 1 跳鄰居；鄰居查詢再 `LIMIT 120`。人多的章（家譜、使徒行傳）會被裁掉。
- **搜尋沒有用已建立的全文索引。** 匯入會建 `entity_search`、`verse_search`，API 仍用 `CONTAINS`。中文子字串能命中，長經文與大量資料時會變慢。
- **詞典節點是孤立的。** `easton.json` 寫成 `Dictionary`，但 `personLookup` / `placeLookup` 沒有建成關係。畫面上的說明來自人物 `dictionaryText`、地點 `dictText`，而且是英文。
- **經文內嵌標亮不完整。** 中文略過 `Event`（事件名通常不出現在經文裡）。`PeopleGroup` 不在章節查詢的 `MENTIONS|DESCRIBES` 裡，所以不會出現在節文標籤。英文只認 markdown 連結，純文字別名對不到。
- **部分來源欄位沒進圖。** `siblings`、地點 `canonicalPlace` 有型別、沒有關係。`PARTNER_OF` 可能雙向各一條。
- **還沒部署。** 程式已在 GitHub。目標是 Vercel（Next.js）加 Neo4j Aura 免費實例；匯入要在本機對 Aura 的 Bolt URI 跑 `npm run db:import`。Railway 上自架 Neo4j 需要約 1.5–2GB RAM，不作為免費方案。沒有 `railway.toml`、網站 Dockerfile 或 CI。
- **`npm run lint` 還沒有設定。** `package.json` 有 `next lint`，專案裡沒有 ESLint 設定檔。沒有測試。

## 還沒做

- 地圖（座標只外連 OSM）、時間軸、書籤、筆記、帳號。
- 實體獨立網址（現在全在 `GraphBibleApp` 客戶端狀態）。
- 群體與經文的直接連結、詞典條目接到人物／地點。
- 和合本以外的譯本，或詞典中文化。
- 自動化測試、正式環境的密碼與連線管理（預設密碼寫在 compose 與程式 fallback：`graphbible123`）。

## 建議的下一步

1. 建立 Neo4j Aura 免費實例，本機把 `.env` 指過去並執行 `npm run db:import`。
2. 用現有 GitHub repo 在 Vercel 部署，填入同一組 `NEO4J_URI` / `NEO4J_USER` / `NEO4J_PASSWORD` / `NEO4J_DATABASE`。Aura 要用 `neo4j+s://`。
3. 上線後再處理：搜尋改走全文索引、Easton 詞典接到人物與地點、本章圖不要被 40／120 的上限悄悄截掉。
