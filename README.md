# 📖 News Reader - English to Vietnamese

Chrome Extension giúp bạn đọc tin tức tiếng Anh dễ dàng hơn.
Hover lên bất kỳ từ tiếng Anh nào → hiện nghĩa tiếng Việt ngay lập tức.

## ✨ Tính năng

- **Hover dịch từ** — Di chuột qua từ tiếng Anh, hiện nghĩa tiếng Việt
- **Lưu từ vựng** — Bấm "+ Lưu" để lưu từ mới vào danh sách
- **Thống kê** — Theo dõi số từ đã học mỗi ngày
- **Xuất CSV** — Export danh sách từ vựng để ôn tập
- **Bật/Tắt** — Toggle nhanh từ popup

## 🚀 Cách cài đặt

1. Mở Chrome, vào `chrome://extensions/`
2. Bật **Developer mode** (góc trên phải)
3. Bấm **"Load unpacked"**
4. Chọn thư mục `news-reader-ext` này
5. Done! Icon "V" xanh sẽ xuất hiện trên toolbar

## 📝 Cách sử dụng

1. Mở bất kỳ trang tin tức tiếng Anh nào (BBC, CNN, TechCrunch...)
2. Di chuột qua từ bạn không biết → tooltip hiện nghĩa
3. Bấm **"+ Lưu"** để lưu từ vào danh sách
4. Bấm icon extension để xem danh sách từ đã lưu
5. Bấm **"Xuất danh sách"** để download CSV ôn tập

## 🔧 API

Sử dụng MyMemory Translation API (miễn phí, không cần API key).
Giới hạn: ~5000 từ/ngày. Đủ dùng cho việc đọc tin hàng ngày.

## 📂 Cấu trúc

```
news-reader-ext/
├── manifest.json    # Extension config (Manifest V3)
├── content.js       # Content script - hover detection + translation
├── styles.css       # Tooltip styling
├── popup.html       # Extension popup UI
├── popup.js         # Popup logic
├── background.js    # Service worker
└── icons/           # Extension icons
```
