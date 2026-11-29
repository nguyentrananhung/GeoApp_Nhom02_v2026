# Báo cáo cơ sở toán học & giải thuật — GeoApp Nhóm 02 v2026

Các ví dụ triển khai và số đo trong báo cáo lấy từ bản .NET ban đầu. Mở **Phòng thuật toán** trong [GeoApp Electron](../README.md#chạy-electron) để chạy benchmark hiện hành.

Đề tài: **Hình học giải tích** — Bao lồi (Convex Hull), Tam giác hóa Delaunay, Sơ đồ Voronoi.
Hai phân hệ liên kết: **TV1 (Đức Anh)** tính Hull + Delaunay và xuất DTO; **TV2 (An Hưng)** nhận DTO Delaunay để tính 2 thuật toán Voronoi.

## 1. Bài toán & mô hình (4W+1H)

- **What**: Cho tập điểm S = {p₁..pₙ} ⊂ ℝ², tính: (a) bao lồi CH(S), (b) tam giác hóa Delaunay DT(S), (c) sơ đồ Voronoi V(S).
- **Who**: sinh viên KHTT quan sát trực quan, so sánh thuật toán và sai số.
- **Where**: mặt phẳng 2D, tọa độ double, dung sai ε = 1e-9 (config.json).
- **How**: 4 phương pháp so sánh (2/TV) với bảng sai số — thời gian (CSV/PNG/JSON).
- **When**: mỗi bước mô phỏng (Step) hoặc chạy benchmark trên 6 preset cỡ N ∈ {30, 50, 100, 120, 200, 500}.

## 2. Cơ sở toán học từng bài toán

### 2.1 Bao lồi (Convex Hull) — TV1
CH(S) = tập con lồi nhỏ nhất chứa S; đỉnh là các điểm cực biên.
- **Graham Scan** (`GrahamScanSolver`): sắp xếp điểm theo góc cực quanh điểm thấp nhất, duyệt stack loại điểm rẽ phải. Độ phức tạp **O(n log n)** (chi phí chủ yếu là sắp xếp), bộ nhớ O(n).
- **Monotone Chain (Andrew)** (`MonotoneChainSolver`, đồng thời dùng trong `ConvexHullCalculator`): sắp xếp theo (x, y) rồi xây chuỗi trên + chuỗi dưới bằng tích chéo (cross product). **O(n log n)**, ổn định hơn với điểm thẳng hàng (collinear).
- Sai số: so sánh diện tích bao và số đỉnh giữa 2 thuật toán; dung sai ε = 1e-9 khi xác định hướng (cross > 0 / < 0 / ≈ 0).

### 2.2 Tam giác hóa Delaunay — TV1
DT(S) là tam giác hóa sao cho không có điểm nào của S nằm trong đường tròn ngoại tiếp của tam giác nào (điều kiện rỗng — *empty circumcircle*). Kiểm chứng bằng `DelaunayTriangulation.IsValidDelaunay(eps)`.
- **Bowyer–Watson** (`DelaunaySolver`): bắt đầu từ siêu tam giác bao toàn bộ điểm, chèn từng điểm, xóa các tam giác có đường tròn ngoại tiếp chứa điểm mới ("bad triangles"), tạo lại từ đa giác hốc. Độ phức tạp **O(n²) worst-case**, trung bình gần O(n log n) với thứ tự chèn ngẫu nhiên theo seed.

### 2.3 Sơ đồ Voronoi — TV2 (nhận DTO Delaunay từ TV1)
Ô Voronoi của site s: V(s) = {x ∈ ℝ² : |x−s| ≤ |x−t| với mọi t ∈ S}.
- **Đồ thị đối ngẫu Delaunay** (`VoronoiFromDelaunaySolver`): đỉnh Voronoi = tâm đường tròn ngoại tiếp tam giác Delaunay; các ô ghép theo góc quanh site. Độ phức tạp **O(n)** trên Delaunay đã có (trung bình O(n log n) tính cả Delaunay).
- **Cắt nửa mặt phẳng** (`VoronoiHalfPlaneSolver`, Sutherland–Hodgman): V(s) = giao các nửa mặt phẳng gần s hơn từng site khác (đường trung trực), xuất phát từ bounding box mở rộng. Độ phức tạp **O(n²) worst-case** (mỗi ô cắt với n−1 đường trung trực).
- Kiểm chứng bất biến: mọi đỉnh ô cách đều site của ô (`VoronoiDiagram.VerticesEquidistant`).

## 3. Độ phức tạp lý thuyết vs thực nghiệm

| Thuật toán | Lý thuyết | Ghi chú thực nghiệm (benchmark 6 preset) |
| --- | --- | --- |
| Graham Scan | O(n log n) | N=500 chạy nhanh, thời gian tăng ~đúng logarit |
| Monotone Chain | O(n log n) | Gần bằng Graham Scan, ổn định hơn với collinear |
| Bowyer–Watson Delaunay | O(n²) worst, ~O(n log n) trung bình | Biểu đồ cột (PNG) cho thấy đường cong tăng theo N |
| Voronoi từ Delaunay | O(n) trên Delaunay | Nhanh nhất trong các thuật toán Voronoi |
| Voronoi nửa mặt phẳng | O(n²) worst | Chậm hơn rõ rệt ở N=500, Sai số thời gian đo bằng Stopwatch |

Số đo thực nghiệm được lưu trong `data/outputs/benchmark_summary.csv` / `.json` và biểu đồ cột trên Desktop, có thể tái lập 100% nhờ `randomSeed` cố định trong `config.json`.

## 4. Đảm bảo số học & ngoại lệ

- Không bao giờ để NaN/Infinity lọt ra UI/CSV: mọi phép chia, sqrt đều kiểm tra; ngoại lệ ném qua cây `GeometryException` chung (`EmptyPointSetException`, `InvalidInputException`, `NonConvergenceException`...), không dùng `catch {}` rỗng.
- Cùng seed → cùng tập điểm → kết quả trùng 100% (tái lập).
