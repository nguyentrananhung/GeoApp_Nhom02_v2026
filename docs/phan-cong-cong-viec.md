# Phân công công việc — Nhóm 02 (GeoApp_Nhom02_v2026)

Tài liệu này ghi lại phân công của bản .NET ban đầu. Xem [cấu trúc mã Electron](../README.md#cấu-trúc-mã-nguồn) để biết vị trí mã hiện hành.

| Thành viên | Vai trò | Phụ trách chính |
| --- | --- | --- |
| **TV1 — Đức Anh** | Phân hệ TV1 | Convex Hull 2 thuật toán (`GrahamScanSolver`, `MonotoneChainSolver`), Delaunay Bowyer–Watson (`DelaunaySolver`) xuất DTO `DelaunayTriangulation`; 2 Unit Test có Mock/Stub phân hệ mình |
| **TV2 — An Hưng** | Phân hệ TV2 | Voronoi 2 thuật toán nhận DTO từ TV1 (`VoronoiFromDelaunaySolver`, `VoronoiHalfPlaneSolver`) + `VoronoiSolver` giao diện chung; 2 Unit Test có Mock/Stub phân hệ mình |

## Dùng chung cả nhóm (không trùng lặp)

- `GeoApp.Core`: Value Object bất biến (`Point2D`, `Vector2D`, `Segment`, `Triangle`, `Circle`, `BoundingBox`...), 4 interface (`ISolver`, `ITriangulationSolver`, `IVoronoiSolver`, `IPointSetSource`), DTO (`DelaunayTriangulation`, `VoronoiDiagram`, `SolverResult`, `BenchmarkRecord`, `ExperimentConfig`), cây `GeometryException`, `SolverPipeline` + `BenchmarkRunner`.
- `GeoApp.IO`: `ConfigLoader`, `PointGenerator`, `PointSetCsvIO` (schema `config.json` chung, seed chung).
- `GeoApp.Desktop` / `GeoApp.UI`: Shell chung 1 giao diện — Start/Pause/Step/Reset, canvas 2D + biểu đồ, xuất CSV/PNG/JSON.
- 6 preset trong `data/Presets/`, 40 unit/integration test trong `tests/GeoApp.Core.Tests/`.

## Ranh giới TV1 ↔ TV2

Giao tiếp duy nhất qua **Interface + DTO bất biến**: TV1 trả `DelaunayTriangulation` (readonly), TV2 nhận qua `IVoronoiSolver.BuildVoronoi(DelaunayTriangulation, config)` — sửa ở TV2 không làm vỡ code TV1 và ngược lại (DIP + Cross-Module LSP, không dùng `is/as`/downcast).
