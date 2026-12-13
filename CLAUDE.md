# 《斷線者》OFFLINE：給 Claude 的項目規則

- 項目：Cyberpunk 割草／倖存者類網頁遊戲。計劃書在 `docs/計劃書-v0.1.md`，線上版：https://claude.ai/artifact/P7CWQozPjztCbhM4sVu2MX
- 開始工作前，先讀 `PROGRESS_LOG.md` 的「目前狀態」和最近的紀錄。
- 每個工作階段結束前，在 `PROGRESS_LOG.md` 最上面加一條紀錄（完成、決定、下一步、問題／阻塞），並更新「目前狀態」。只寫事實，未完成的就寫未完成。
- 計劃書有改動時，同步更新 `docs/` 裡的版本。
- 計劃書中標為「建議（待確認）」的項目，改動或採用前先問用戶。
- 程式分成邏輯層和畫面層：邏輯層只處理平面 x、y 座標，不要依賴畫面層。
- 遊戲內容要原創，不照搬現有遊戲的角色、美術、名稱或介面。
- 不要把密碼、API key 等機密寫進任何檔案。
- 技術：Vite 8 + Three.js 0.187（npm 安裝），用 JavaScript（不用 TypeScript）。`npm run dev` 開發，`npm run build` 輸出。
- Playwright 在 D:：執行 Python 腳本前設定 `PYTHONPATH=D:\ClaudeCode\pw-lib`、`PLAYWRIGHT_BROWSERS_PATH=D:\ClaudeCode\pw-browsers`、`TMP/TEMP=D:\ClaudeCode\pw-tmp`；無頭 WebGL 要加 `--use-angle=swiftshader --enable-unsafe-swiftshader`。範例見 `tools/smoke.py`。
- 項目 skill 在 `.claude/skills/`（threejs-gameplay-systems、game-ui-designer、debug-profiler、qa-release、aaa-vfx-builder、aaa-graphics-builder）；另開啟 agent-skills 插件。付費 AI 生成類 skill 沒有安裝，要用前先問用戶。
