# 《斷線者》OFFLINE（代號）

Cyberpunk 割草／倖存者類網頁遊戲。玩家只控制移動，角色自動開火，在 15 分鐘內打穿成千上萬的義體暴走者。手機直向優先，同時支援鍵盤。

- 計劃書（線上版，可以留言和修改）：https://claude.ai/artifact/P7CWQozPjztCbhM4sVu2MX
- **試玩**：https://b82243887-tech.github.io/offline-game/ （手機直接打開）
- 進度：見 `PROGRESS_LOG.md`（只在本機，不上傳）

## 資料夾

| 路徑 | 內容 |
| --- | --- |
| `PROGRESS_LOG.md` | 進度紀錄和目前狀態，每次工作後更新（只在本機） |
| `CLAUDE.md` | 給 Claude 的項目規則 |
| `docs/計劃書-v0.1.md` | 計劃書文字版（可編輯；只在本機，不上傳 GitHub） |
| `docs/計劃書-v0.1.pdf` | 計劃書附圖版（時間線、架構圖、路線圖） |
| `design/style-samples/` | 3 張畫風樣本（只在本機） |
| `index.html`、`src/` | 遊戲程式（Vite + Three.js） |
| `tools/` | 開發用腳本（例如 `smoke.py` 自動開頁截圖） |
| `.claude/skills/` | 這個項目專用的 Claude skill（Three.js 遊戲開發，見 `SOURCE.txt`） |

## 開發指令

```bash
cd /d/Claude_Project/offline-game
npm install        # 第一次
npm run dev        # 開發伺服器；同一 Wi-Fi 的手機可用電腦 IP:5173 連入
npm run build      # 輸出靜態網頁到 dist/
```
