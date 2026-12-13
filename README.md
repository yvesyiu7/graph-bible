# Graph Bible 聖經知識圖譜閱讀器

**邊讀經邊看關聯**：結合 [Theographic Bible Metadata](https://github.com/robertrouse/theographic-bible-metadata)（人物、地點、事件、家族樹、Easton's Bible Dictionary）與 1919 繁中和合本（[Ezra-Zhao/bible-cuv-dataset](https://github.com/Ezra-Zhao/bible-cuv-dataset)）的雙語互動式聖經 Web 應用。

## 功能特色

- **中英雙語讀經**：支援「中英對照 / 繁中 / English (KJV)」，依 66 卷書、1,189 章與 31,102 節導覽。
- **即時關聯圖譜（Cytoscape.js）**：點選任一節經文或實體標籤，右側即時呈現人物、地點、事件與 1 跳鄰居關聯（父母、配偶、出生地、參與事件、所屬地區等），雙擊節點可持續向外展開。
- **實體詳情與出處跳轉**：檢視 Easton's 詞典釋義、座標連結與在聖經中所有出現過的章節，點擊即可跳轉閱讀。
- **中英文快速搜尋**：同時支援中文或英文搜尋人物、地點、事件與經文內容。

## 本機開發啟動

### 1. 安裝相依套件並準備資料
```bash
npm install
npm run data:fetch
```

### 2. 啟動本地 Neo4j (Docker)
先確認 Docker Desktop 已啟動，接著執行：
```bash
cp .env.example .env
docker compose up -d
```

### 3. 匯入中英雙語聖經知識圖譜到 Neo4j
```bash
npm run db:import
npm run db:import-concepts
npm run db:import-crossrefs
```
*(完整匯入 31,102 節經文與全部人物/地點/事件關聯約需 1–2 分鐘。概念與交叉引用是另外兩步。)*

### 4. 啟動 Web 應用
```bash
npm run dev
```
打開 http://localhost:3000 即可開始使用。

## Railway 部署建議

1. **Web Service**：將本 repo 連上 Railway，Railway 會自動偵測 Next.js 並執行 `npm run build` 與 `npm run start`。
2. **Neo4j 資料庫（二選一）**：
   - **選項 A（Neo4j AuraDB Free）**：建立 AuraDB 免費實例，在本機設定好 `.env` 的 `NEO4J_URI` / `NEO4J_USER` / `NEO4J_PASSWORD` 跑一次 `npm run db:import`，再把相同的環境變數填進 Railway Web Service。
   - **選項 B（Railway Neo4j Docker Service）**：在同一個 Railway Project 新增 Neo4j Service（掛載 `/data` Volume，建議配 1.5–2GB RAM），將連線資訊透過環境變數注入 Web Service，並從本機連入該 Bolt URI 執行 `npm run db:import`。
