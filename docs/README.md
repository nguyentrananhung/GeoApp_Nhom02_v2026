# docs/ — Tài liệu kỹ thuật GeoApp Nhóm 02 v2026

## Sơ đồ UML (Mermaid — xem bằng VS Code preview hoặc https://mermaid.live)

| File | Nội dung |
| --- | --- |
| `uml/class-diagram.mmd` | **Class Diagram tổng thể** (> 30 lớp/interface thực chất trải qua Core, TV1, TV2, IO, Desktop), thể hiện 6 quan hệ UML: Kế thừa, Hiện thực hóa, Hợp thành (Composition), Tập hợp (Aggregation), Kết hợp (Association), Phụ thuộc (Dependency) |
| `uml/sequence-pipeline-tv1-tv2.mmd` | **Sequence Diagram** luồng dữ liệu TV1 → TV2 qua DTO `DelaunayTriangulation` + `IVoronoiSolver` |
| `uml/sequence-simulation-loop.mmd` | **Sequence Diagram** vòng lặp mô phỏng Desktop (Start/Pause/Step/Reset, Timer → BeginInvoke an toàn luồng) |
| `uml/activity-benchmark.mmd` | **Activity Diagram** luồng chạy Benchmark 6 preset bất đồng bộ, xuất kết quả |
| `uml/activity-step-forward.mmd` | **Activity Diagram** từng bước StepForward (1 Hull → 2 Delaunay → 3 Voronoi-A → 4 Voronoi-B) |

## Báo cáo

| File | Nội dung |
| --- | --- |
| `bao-cao-co-so-toan-hoc.md` | Cơ sở toán học & giải thuật: Convex Hull (Graham Scan / Monotone Chain O(n log n)), Delaunay Bowyer–Watson O(n²), Voronoi (đối ngẫu Delaunay / cắt nửa mặt phẳng), độ phức tạp lý thuyết vs thực nghiệm |
| `phan-cong-cong-viec.md` | Phân công TV1 (Đức Anh) — TV2 (An Hưng), ranh giới giao tiếp TV1↔TV2 qua Interface + DTO |
| `bao-cao-kiem-thu.md` | Báo cáo kiểm thử: 40/40 test PASS, kiểm thử tay Desktop, clean-room |

## Slide & video demo

| File | Nội dung |
| --- | --- |
| `slides/de-cuong-slide-bao-ve.md` | Đề cương 12 slide báo vệ (kiến trúc, cơ sở lý thuyết, demo, kết quả) |
| `video-demo-script.md` | Kịch bản video demo 3–5 phút theo phân cảnh + checklist quay video |

File video kết quả (`demo-video.mp4`) bổ sung vào `docs/` khi hoàn thiện quay.
