# Đề cương slide báo vệ — GeoApp Nhóm 02 v2026

Thời lượng thuyết trình: ~15 phút + hỏi đáp. File này là đề cương nội dung từng slide. **Bộ slide hoàn chỉnh đã dựng sẵn tại `index.html`** (cùng thư mục) — mở bằng trình duyệt, điều hướng bằng phím ← → hoặc click; cũng có thể dựng lại bằng PowerPoint/Google Slides hoặc Marp (markdown → slide).

## Danh sách slide gợi ý

1. **Tiêu đề** — GeoApp: Mô phỏng hình học tính toán & Smart Hospital Finder. Nhóm 02, năm học 2026.
2. **Đặt vấn đề** — Bài toán: cho tập điểm 2D, tính bao lồi, tam giác hóa Delaunay, sơ đồ Voronoi; ứng dụng thực tế: xác định bệnh viện gần nhất theo chuyên khoa và đường đi.
3. **Cơ sở lý thuyết** — Bao lồi (Graham Scan / Monotone Chain, O(n log n)); Delaunay Bowyer–Watson (O(n²) worst-case, điều kiện đường tròn rỗng); Voronoi (đối ngẫu Delaunay + cắt nửa mặt phẳng Sutherland–Hodgman).
4. **Kiến trúc tổng thể** — Sơ đồ khối: `GeoApp.Core` (geometry thuần) ← `GeoApp.Core.TV1` (Hull/Delaunay) → DTO → `GeoApp.Core.TV2` (Voronoi); `GeoApp.IO` nạp dữ liệu; 3 đầu ra Web/Desktop/CLI. Xem `docs/uml/class-diagram.mmd`.
5. **Giao tiếp TV1 ↔ TV2** — Interface `ITriangulationSolver`/`IVoronoiSolver` + DTO `DelaunayTriangulation`; Sequence diagram `docs/uml/sequence-pipeline-tv1-tv2.mmd`.
6. **Demo 1 — Web từng bước** — Bao lồi (ngăn xếp, điểm bị loại), Delaunay Bowyer–Watson (đường tròn ngoại tiếp, biên vùng trống), Voronoi đối ngẫu & nửa mặt phẳng (xem kịch bản `docs/video-demo-script.md`).
7. **Demo 2 — Benchmark** — Bảng thời gian 4 thuật toán × 6 bộ dữ liệu (50–500 điểm), xuất CSV/JSON; nhận xét độ phức tạp thực nghiệm khớp lý thuyết.
8. **Demo 3 — Desktop: Hospital Finder** — Lọc bệnh viện theo chuyên khoa/cấp cứu → Voronoi xác định ô chứa người dùng → RoadGraph (OSM Overpass, fallback lưới ngoại tuyến) → Dijkstra/A* tìm đường ngắn nhất/nhanh nhất.
9. **Kết quả kiểm thử** — 77/77 test C# pass, 11/11 test web pass; xem `docs/bao-cao-kiem-thu.md`.
10. **Phân công công việc** — TV1 (Đức Anh), TV2 (An Hưng), xem `docs/phan-cong-cong-viec.md`.
11. **Kết luận & hướng phát triển** — Mở rộng: Dijkstra/A* trên đồ thị lớn bằng heap Fibonacci, Voronoi có trọng số (Laguerre), bản đồ thực tế toàn Việt Nam.
12. **Q&A** — Cảm ơn.

## Ghi chú trình bày

- Mỗi slide ≤ 6 ý, dùng hình minh họa từ app (nút **Xuất PNG** trong cả Web và Desktop).
- Video demo 3–5 phút xem kịch bản tại `docs/video-demo-script.md`.
