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
- 概念（信、望、愛、罪、義、恩典）與原文詞條。搜尋、經節旁、以及概念視角圖。本章圖的 40 個實體名額不含概念。概念圖最多 60 節。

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

## 計畫：概念、原文詞條、經節互指

記於 2026-12-11。人物、地點、事件、群體蓋不住「信、望、愛、罪」這類貫穿許多經節的主題。Theographic 沒有希伯來文或希臘文經文，不能從現有節點長出這一層。

三層，不把概念做成另一種人物：

| 層 | 節點 | 例子 |
| --- | --- | --- |
| 概念 | `Concept` | 信、望、愛、罪、義、恩典 |
| 詞條 | `Lemma` | 愛 → ἀγάπη、ἀγαπάω、φιλέω、אָהַב；罪 → ἁμαρτία、ἀνομία、παράπτωμα、חַטָּאת、עָוֹן、פֶּשַׁע |
| 經節 | 既有 `Verse` | 該節使用某個詞條 |

關係：

| 關係 | 意義 |
| --- | --- |
| `USES` | 經節使用詞條 |
| `REALIZES` | 詞條屬於概念 |
| `CO_OCCURS` | 概念在同一節或同一段同時出現（例如林前 13:13 的信、望、愛） |
| `CONTRASTS` | 概念成對對比（罪／義、恩典／行為）。兩詞都出現過不算對比 |
| `CROSS_REF` | 經節到經節。主題相同只表示都掛在同一個概念上，不併進這條邊 |

同一詞族（ἁμαρτία 與 ἁμαρτάνω）留在同一個概念下的名詞和動詞，不升成兩個概念。

資料：

- 詞條與詞法：`STEPBible/STEPBible-Data`，或 `openscriptures/morphhb`（舊約）、`eliranwong/OpenGNT`（新約）。
- 舊約和合本對到希伯來文：`eliranwong/OpenHebrewBible`。新約的 OpenGNT 有整節希臘文，沒有中文詞對詞對齊；沒有對齊時只整節並列原文，不把畫面上的某一個「愛」標成某個希臘詞。
- 詞義範疇、子句、施事／受事：`Clear-Bible/macula-hebrew`、`macula-greek`（Louw-Nida／SDBH）。用來選詞和看「誰對誰」，本身還不是神學主題。
- 概念清單先手寫，每個概念列它涵蓋的原文詞。第一批就是上表那六個。
- 經節互指：`trekhleb/bible-cross-references`（約 34 萬條，多數只有權重，沒有「引用／影射」類型）。

畫面：

- 概念不進本章圖的 40 個實體名額。「神」「愛」幾乎章章都在，會把人物擠掉。
- 概念出現在搜尋、經節旁的主題，以及指定概念時展開的圖。概念圖最多畫 60 節（`CONCEPT_VERSE_LIMIT`），其餘出處仍在詳情裡，上限同樣是 60。
- 常出現的詞先拿掉功能詞（אֵת、καί、的）。第一版只匯入這六個概念涵蓋的詞條，所以本章原文列的是這些詞，不是全部實詞。
- `CROSS_REF` 用 `npm run db:import-crossrefs` 單獨匯入，不畫進概念圖。兩節都掛著「愛」不會變成交叉引用。
- 經節用詞對齊的是 STEP Bible 的英文節次（接近 KJV）。少數節次和 KJV 不同的地方，`USES` 會對不上。

授權多為 CC BY 或 CC BY-SA。詞條畫面說明保留 STEP Bible 出處。BY-SA 的衍生資料集維持同一授權。

### 做出來的格式

不是 Obsidian 筆記，也不是獨立 JSON 檔。三份，都接在現有閱讀器上。

1. **手改對照。** `scripts/concepts.ts`。每筆有 `id`、繁中名、英文名、Strong 編號、可選的對比概念。改完跑 `npm run db:sync-concepts`。第一批只有信、望、愛、罪、義、恩典。
2. **Neo4j。** 新標籤 `Concept`（`id`、`name`、`nameZh`）與 `Lemma`（原文、`hbo`／`grc`、詞性、詞條鍵、簡短英文釋義）。關係是 `USES`、`REALIZES`、`CO_OCCURS`、`CONTRASTS`、`CROSS_REF`（只留權重）。經文節點仍是現有的 KJV 與和合本；原文在 `Lemma` 上。人物、地點、事件不改。
3. **畫面 JSON。** 沿用 `src/lib/types.ts` 的 `SubgraphPayload`。`EntityKind` 加上 `Concept` 與 `Lemma`。經節旁多主題與詞條。點「愛」時圖是概念、它的詞條、用過這些詞的經節（另設上限，改上限要在本檔記一筆）。

### 以後改什麼

- 概念名單、詞條歸屬、對比、繁中名：改 `scripts/concepts.ts`，跑 `npm run db:sync-concepts`。`USES` 與經文不動。
- 畫面怎麼畫、上限、要不要顯示詞性：只改 API 與元件。概念圖節數是 `CONCEPT_VERSE_LIMIT`（60）。
- 詞條出現在哪些經節：`npm run db:import-concepts`。交叉引用：`npm run db:import-crossrefs`。上游語料留在 `data/raw/`，不手改。
- 功能詞過濾寫在匯入或查詢裡，調整清單不用重下語料。

MACULA 的詞義範疇與施事／受事不在第一版。若要在 Obsidian 看同一張圖，是事後從這些節點匯出筆記，不是存放格式。

## 建議的下一步

1. 建立 Neo4j Aura 免費實例，本機把 `.env` 指過去並執行 `npm run db:import`。
2. 用現有 GitHub repo 在 Vercel 部署，填入同一組 `NEO4J_URI` / `NEO4J_USER` / `NEO4J_PASSWORD` / `NEO4J_DATABASE`。Aura 要用 `neo4j+s://`。
3. 上線後再處理：搜尋改走全文索引、Easton 詞典接到人物與地點、本章圖不要被 40／120 的上限悄悄截掉。
