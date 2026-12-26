# Combo Game Học Tập — Standalone Rebuild

Dự án dựng lại giao diện và danh mục **26 trò chơi học tập** từ kết quả dịch ngược trang `trochoilophoc.com/danh-muc-san-pham/tro-choi/combo-game-hoc-tap/`.

## Cấu trúc thư mục
- `index.html`: Giao diện Landing Page hoàn chỉnh (Hero, Bộ lọc 26 Game, Kiến trúc kỹ thuật, Modal Chi tiết kỹ thuật từng game) — đã gộp sẵn CSS & JS để mở trực tiếp.
- `styles/main.css`: Design system & responsive layout (desktop 3 cột, tablet 2 cột, mobile 1 cột).
- `data/games.js`: Dữ liệu đầy đủ 26 game (23 game Web HTML5 + 3 bộ Offline) kèm thông số kỹ thuật (`storageKey`, `pluginPath`, `scripts`, `hasCanvas`, `hasSvg`).
- `scripts/app.js`: Logic tìm kiếm không dấu, lọc theo thẻ/nền tảng và modal chi tiết kỹ thuật.

## Cách chạy
- **Mở trực tiếp**: Click đúp vào file `index.html` để mở ngay trên trình duyệt (đã gộp toàn bộ CSS, dữ liệu 26 game và JS vào 1 file duy nhất, không cần server).
- *(Tùy chọn)* Chạy qua server cục bộ: `python -m http.server 8080` rồi mở `http://localhost:8080`.
