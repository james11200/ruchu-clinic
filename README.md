# 如初本然官網

[品牌開場](docs/previews/opening.png) · [桌機全頁](docs/previews/desktop.jpg) · [手機全頁](docs/previews/mobile.jpg)

[查看 GitHub Pages 網站](https://james11200.github.io/ruchu-clinic/) 或雙擊 [site/index.html](site/index.html) 即可查看已匯入的版本。要在本機預覽，請於專案根目錄執行以下指令。

```sh
npm start
```

瀏覽 [http://127.0.0.1:4173](http://127.0.0.1:4173)。若該埠已在使用，可以改用 `PORT=4180 npm start`。預覽、建置與素材測試只需 Node.js 20 以上，沒有第三方相依套件。

## 正式內容如何接上網站

把獲准使用的素材放到原本的分類資料夾，在該區的 `section.json` 依顯示順序列出要公開的圖片和文字。執行 `npm run build` 後重新整理即可。**沒有列出的相片與草稿不會匯入。** [素材指南](docs/materials.md) 有 12 個資料夾對照、圖文範例、預約設定與撤下方式。

原始資料夾目前皆空。暫用英文名稱、花形標誌、品牌文案與三篇諮詢準備短文需由診所確認。圖片為 [imagegen 生成的情境示意](docs/image-prompts.md)。醫師、儀器、證書、案例、見證、實際地址與官方連結均未虛構。現階段只能整理與複製諮詢問題，網站不收件。設定第一個官方連結後可轉往該管道預約。

## 開發與驗收

- [開發分工、網站結構與上線檢查](docs/orchestration.md) 記錄各模組邊界與交付順序。
- `npm test` 執行 5 組匯入測試，涵蓋空目錄、替換、撤下、路徑與網址驗證。
- [tests/ui.mjs](tests/ui.mjs) 是額外的背景瀏覽器驗收。需要 Google Chrome 和可供 Node 載入的 `playwright-core`，本次使用 1.62.1。若環境未提供，可在開發機執行 `npm install --no-save --package-lock=false playwright-core@1.62.1`，再執行 `node tests/ui.mjs`。這項測試會建立暫存副本，使用假資料，不會改動原始素材或系統剪貼簿。

## 更新 GitHub Pages

公開儲存庫的 `main` 分支保留專案、文件與測試。[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) 使用 `gh-pages` 分支的根目錄，只部署 [site/](site/) 的內容。

原始素材包與 ZIP 由 `.gitignore` 排除。**兩個分支的提交紀錄都會公開**，提交前務必確認圖文與中繼資料可供公開。確認本機更新已提交至 `main` 後，執行以下指令。

```sh
npm test
git push origin main
git subtree push --prefix=site origin gh-pages
```
