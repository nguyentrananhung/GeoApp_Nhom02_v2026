# Hướng dẫn làm việc với GeoApp

GeoApp là dự án học thuật của Nhóm 02 về bao lồi, Delaunay và Voronoi. Các demo trên bản đồ giúp giải thích đầu vào, cách thuật toán xử lý điểm và ý nghĩa của kết quả. Giao diện và tài liệu hướng dẫn người dùng dùng tiếng Việt.

## Vị trí mã nguồn

- `web/geometry.js` và `web/trace.js` xử lý hình học và mô phỏng. `web/benchmark.worker.js` chạy benchmark Web.
- `web/MapAnalysis.jsx`, `web/mapAnalysis.js` và `web/spatialData.js` phụ trách demo bản đồ, phân tích không gian và nhập xuất CSV/GeoJSON.
- `web/HospitalFinder.jsx`, `web/hospitals.js` và `web/routing.js` phụ trách demo bệnh viện và định tuyến. `electron/` tích hợp giao diện Web với Electron.
- `src/GeoApp.Core.TV1/` chứa bao lồi và Delaunay. `src/GeoApp.Core.TV2/` chứa Voronoi. Các mô hình và interface dùng chung nằm trong `src/GeoApp.Core/`.
- `src/GeoApp.IO/` đọc dữ liệu. `src/GeoApp.UI/` là CLI. `src/GeoApp.Desktop/` là ứng dụng Blazor.
- Test JavaScript nằm trong `web/tests/`. Test xUnit nằm trong `tests/GeoApp.Core.Tests/`.

## Khi sửa thuật toán hoặc demo

- Giữ thứ tự `[kinh độ, vĩ độ]` cho WGS84 và GeoJSON. Leaflet nhận `[vĩ độ, kinh độ]`. Dùng phép chiếu UTM của vùng phân tích khi tính khoảng cách theo mét và diện tích theo mét vuông.
- Kiểm tra trường hợp một điểm, hai điểm, tọa độ trùng và tập thẳng hàng khi thay đổi thuật toán hình học. So sánh mô phỏng, kết quả cuối và dữ liệu xuất nếu thay đổi ảnh hưởng đến cả ba.
- Phân biệt khoảng cách đường chim bay của Voronoi với chi phí tuyến đường từ Dijkstra hoặc A*. Ghi rõ khi demo bệnh viện dùng lưới đường mô phỏng.
- Hai bản dữ liệu bệnh viện trong `data/hospitals/` và `public/data/` phục vụ hai nhóm ứng dụng. Khi sửa dữ liệu mẫu, kiểm tra cả các bản sao liên quan.
- Khi thay đổi thao tác demo, cập nhật mục **Demo ứng dụng** trong [README](README.md).

## Kiểm chứng

```sh
npm ci
npm test
npm run build
dotnet build GeoApp.slnx
dotnet test tests/GeoApp.Core.Tests/GeoApp.Core.Tests.csproj
```

Với thay đổi giao diện bản đồ, chạy thử đúng màn hình bị ảnh hưởng và kiểm tra nền lưới ngoại tuyến. Đối chiếu cấu hình build và đóng gói Windows tại [workflow CI](.github/workflows/ci.yml).
