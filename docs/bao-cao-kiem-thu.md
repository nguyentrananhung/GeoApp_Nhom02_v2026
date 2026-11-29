# Báo cáo kiểm thử — GeoApp Nhóm 02 v2026

Báo cáo này ghi lại kết quả kiểm thử của bản .NET cũ. Xem lệnh kiểm thử hiện hành trong [README của Electron](../README.md#kiểm-thử-và-build).

## 1. Unit / Integration test (headless, không cần UI)

Lệnh: `dotnet test GeoApp.slnx`

Kết quả (2026-11-26): **Passed: 40/40, Failed: 0, Skipped: 0**.

| File test | Số test | Nội dung |
| --- | --- | --- |
| `Point2DTests.cs` | 2 | Value Object bất biến, phép toán, dung sai |
| `GeometryTests.cs` | 4 | Segment/Triangle/Circle/BoundingBox |
| `ConvexHullSolverTests.cs` | 8 | Graham Scan vs Monotone Chain: đúng bao lồi, collinear, điểm trùng |
| `DelaunayVoronoiSolverTests.cs` | 8 | Delaunay hợp lệ (empty circumcircle), 2 thuật toán Voronoi, biên TV1→TV2 |
| `IntegrationTests.cs` | 8 | Pipeline TV1→TV2 end-to-end, cùng seed → kết quả trùng 100%, benchmark 6 preset |
| `MockTests.cs` | 4 | Mock/Stub `IPointSetSource`/`ISolver` kiểm thử phân hệ cô lập, không cần UI |
| `PointGeneratorTests.cs` | 3 | Sinh điểm theo seed (reproducible), các distribution |
| `PointSetCsvIOTests.cs` | 3 | Đọc/ghi CSV, file hỏng → `GeometryException` |

Quy ước test: chuẩn AAA, so sánh số thực bằng dung sai (|a−b| ≤ ε), **cấm dùng `==` cho số thực**.

## 2. Kiểm thử giao diện Blazor trên Chromium

- Chọn preset, phát, tạm dừng, tiếp tục, chạy từng bước và đặt lại. Bộ dữ liệu đều 50 điểm hiển thị đủ bốn lớp kết quả hình học.
- Preset thẳng hàng vẫn hiển thị tập điểm và báo lỗi ở bước dựng bao lồi. Benchmark trả về 25 bản ghi từ năm preset và báo riêng preset thẳng hàng.
- Tải ảnh PNG (1760 × 1040) của lớp đang xem và tải kết quả benchmark dạng CSV/JSON.
- Kiểm tra bố cục ở chiều rộng 390 px và tùy chọn giảm chuyển động của trình duyệt.

## 3. Dữ liệu khi chạy độc lập

Dữ liệu trong `data/` được sao chép vào đầu ra build của GeoApp.Desktop và GeoApp.UI.
