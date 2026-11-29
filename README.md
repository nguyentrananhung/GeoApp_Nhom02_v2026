# GeoApp

Mô phỏng bao lồi, tam giác Delaunay và sơ đồ Voronoi theo từng bước, kèm Smart Hospital Finder (tìm bệnh viện gần nhất theo đường đi thực tế). Dự án gồm **3 phiên bản** dùng chung bộ Core:

| Phiên bản | Thư mục | Mô tả |
| --- | --- | --- |
| **Web** | `web/` | Ứng dụng React + Fluent UI v9 + Canvas 2D, chạy trên trình duyệt |
| **Desktop** | `src/GeoApp.Desktop` | Ứng dụng Blazor (WPF host), có Hospital Finder và bản đồ phân tích |
| **CLI** | `src/GeoApp.UI` | Giao diện dòng lệnh chạy mô phỏng/benchmark headless |

## 1. Chạy bản Web

Cần Node.js 22.12+ hoặc Node.js 20.19+ thuộc dòng 20.x.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in ra, mặc định là [http://127.0.0.1:5173](http://127.0.0.1:5173).

## 2. Chạy bản Desktop (.NET Blazor)

Cần .NET SDK 10+ (Windows).

```sh
dotnet run --project src/GeoApp.Desktop
```

## 3. Chạy bản CLI

Cần .NET SDK 10+.

```sh
dotnet run --project src/GeoApp.UI
```

## Kiểm thử & build

```sh
dotnet test tests/GeoApp.Core.Tests/GeoApp.Core.Tests.csproj   # 77 test C# của Core/TV1/TV2
npm test                                                        # 4 test web (node --test)
npm run build                                                   # build tĩnh web vào dist/
dotnet build GeoApp.slnx                                        # build toàn bộ solution .NET
```

## Mô phỏng từng bước

- **Bao lồi** hiển thị ngăn xếp, phép thử hướng rẽ và điểm bị loại.
- **Delaunay** dùng Bowyer–Watson trong chế độ học. Với bộ dữ liệu nhỏ, bật **Hiện từng phép kiểm tra** để xem đường tròn ngoại tiếp và biên vùng trống.
- **Voronoi đối ngẫu** dựng tâm ngoại tiếp và các cạnh đã cắt theo khung nhìn. Chế độ **Voronoi nửa mặt phẳng** cho phép chọn một điểm, cắt từng bước và so sánh ô đó với kết quả đối ngẫu.
- Dùng **Lùi**, **Tiếp** hoặc thanh thời gian để xem lại quyết định. Chọn **Tổng quan kết quả** để bật các lớp hình học trên cùng đồ thị.

## Build

```sh
npm test
npm run build
npm run preview
```

Vite ghi bản build tĩnh vào `dist/`. Trình duyệt tính hình học và chạy mô phỏng trực tiếp. Benchmark chạy trong Web Worker, đo bốn thuật toán trên sáu bộ dữ liệu và hỗ trợ tải CSV/JSON. Nút xuất PNG chụp đồ thị hiện tại.

Mã ứng dụng nằm trong `web/`. `geometry.js` triển khai bao lồi Monotone Chain và Voronoi bằng phép cắt nửa mặt phẳng. D3 cung cấp Delaunay và Voronoi đối ngẫu.
