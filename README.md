# 新竹縣畜牧業水污染防治措施計畫及許可證（文件）申請審查 P0.8.3

## 審查人員

用電腦版 Edge 或 Chrome 開啟已部署的 HTTPS 網址。首次請保持連線，網站會自動下載約 137 MB 的程式、字型及模型。免安裝 Ollama，無須設定金鑰。拖入同案主表與附件，確認預選主表後按「審查」。系統自動下載可編輯的 Word 報告。可按「設為主表」修正角色，補註後按「下載 Word」另存。預設審查已提供的文件。整案齊備時可在進階設定改選全案。請依機關規定保管檔案。

文件解析、文字辨識、規則檢核與圖像分類均在使用者的瀏覽器執行。網站只向主機讀取靜態資源，不會將選取的案件送至 GitHub 或外部 AI 服務。顯示「離線資源已就緒」後，可用同一瀏覽器開啟原網址離線操作。清除網站資料或瀏覽器移除快取後，需重新連線。

請核對圖面標示、尺寸、管線走向、水錶周圍積水等細節。模型僅輔助分類及提示，無法據此認定合規。若視覺辨識未完成，請依畫面提示確認網路，重新載入後重試，或由人工核對原圖。

## 網站管理人員

1. 解壓縮後將全部內容放入獨立的 GitHub 儲存庫根目錄，例如 livestock-permit。保留 lib、model、runtime、vision 目錄結構。確認 index.html 和 sw.js 位於根目錄。請勿一併上傳案件或審查紀錄。
2. 在 Settings → Pages 選 Deploy from a branch，指定 main 和 /(root)，儲存。請使用 HTTPS。若已有另一套廢水管理計畫網站，請保留原站並分開部署。
3. 等部署完成後，使用 Pages 顯示的網址測試。以無個資的範例確認檔案讀取、圖像辨識和下載，再將網址發給同仁。直接雙擊本機 HTML 會受到瀏覽器限制。
4. 更新時請整套替換網站資源。關閉舊分頁再重新開啟，核對頁面版本。

## 視覺模型

[量化 CLIP ViT-B/32](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523/onnx) 的授權見 vision/LICENSE.txt。vision-0.bin 至 vision-8.bin 依序合併為影像模型。labels.json 為文字編碼器預先計算的通用分類向量。其他元件授權隨附於 lib 等目錄。

- vision_model_quantized.onnx SHA-256 `583FD1110A514667812FEE7D684952AAF82A99B959760C8D7DCA7E0AB9839299`
- text_model_quantized.onnx SHA-256 `73BAAB855D406190DA9FAA498CFEDF65F15CF309F4CC7385B7B032E6D08E5C3A`
