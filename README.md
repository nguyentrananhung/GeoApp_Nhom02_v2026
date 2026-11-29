# GeoApp · Nhóm 02

GeoApp là dự án học thuật về hình học tính toán. Nhóm nghiên cứu **bao lồi**, **tam giác hóa Delaunay** và **biểu đồ Voronoi**, sau đó minh họa cách dùng từng thuật toán với dữ liệu điểm trên bản đồ. Dự án có mô phỏng từng bước và benchmark để quan sát quá trình tính toán và so sánh thời gian chạy.

## Chạy thử

Cần Node.js 22.12 trở lên cho bản Web và Electron.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in ra, mặc định là [http://127.0.0.1:5173](http://127.0.0.1:5173).

Trên Windows x64, chạy `npm run desktop` để mở Electron hoặc `npm run dist:win` để đóng gói. Bản portable nằm trong `out/GeoApp-win32-x64/`. Giữ nguyên các tệp trong thư mục rồi mở `GeoApp.exe`. Gói Windows cũng có trong mục Artifacts của workflow CI.

## Demo ứng dụng

Trong **Không gian làm việc** (`#/map`), chọn một bài toán rồi bấm **Nạp mẫu cho bài toán** để chạy với bộ điểm minh họa tại Hà Nội.

| Bài toán | Thuật toán | Thao tác demo |
| --- | --- | --- |
| Phân vùng dịch vụ | Voronoi | Chọn một ô ở chế độ **Di chuyển** để xem điểm dịch vụ phụ trách và diện tích ô. Thử thêm một điểm dịch vụ rồi chạy lại để xem các vùng thay đổi. |
| Lập lưới khảo sát | Delaunay | Quan sát lưới nối các mốc khảo sát. Cạnh dài nhất được tô tím để chỉ ra khoảng cách cần chú ý khi khảo sát. |
| Đo phạm vi quan sát | Bao lồi | Xem số đỉnh, diện tích và chu vi đường bao. Thêm một điểm bên trong rồi một điểm bên ngoài và chạy lại để so sánh. |

Có thể nhập tối đa 2.000 điểm WGS84 từ CSV hoặc GeoJSON. CSV dùng các cột `longitude`, `latitude` và tùy chọn `label`, `category`. GeoJSON dùng `FeatureCollection` chứa các đối tượng `Point`. Có thể lọc theo nhóm, giới hạn vùng cắt Voronoi và xuất các điểm cùng các lớp hình học đã tính sang GeoJSON. Khoảng cách và diện tích được tính trên mặt phẳng UTM, phù hợp với dữ liệu trong một vùng địa phương.

**Bản đồ bệnh viện** (`#/hospitals`) dùng dữ liệu mẫu để lọc theo chuyên khoa, hiển thị Voronoi theo khoảng cách đường chim bay và so sánh tuyến đường bằng Dijkstra hoặc A*. Bật OpenStreetMap và tải mạng đường từ Overpass khi có Internet. Với lưới ngoại tuyến, tuyến đường và thời gian là kết quả mô phỏng.

Electron mặc định dùng nền lưới ngoại tuyến. Nút **Vị trí hiện tại** trên hai bản đồ dùng quyền vị trí của trình duyệt hoặc Dịch vụ vị trí của Windows. Trên bản đồ bệnh viện, vị trí lấy được trở thành điểm xuất phát cho lần tìm tuyến tiếp theo.

## Mô phỏng và benchmark

Mở **Phòng thuật toán** (`#/simulation`) để xem các bước dựng bao lồi, phép thử đường tròn ngoại tiếp của Bowyer–Watson và cách xây dựng Voronoi bằng đối ngẫu Delaunay hoặc cắt nửa mặt phẳng. Dùng **Lùi**, **Tiếp** hoặc thanh thời gian để xem lại từng bước. Chế độ **Tổng quan kết quả** cho phép bật các lớp hình học trên cùng đồ thị và xuất PNG.

Benchmark Web chạy trong Web Worker, đo bốn thuật toán trên sáu bộ dữ liệu và hỗ trợ xuất CSV/JSON. Trong CLI, mục `6` chạy benchmark theo preset trong `data/Presets/` và ghi `benchmark_summary.csv` cùng `benchmark_summary.json` vào `data/outputs/`. Kết quả CLI ghi trạng thái `completed`, `failed` hoặc `skipped` cho từng phép đo.

## Chạy CLI và giao diện Blazor

Cần .NET SDK 10. Với Blazor, mở địa chỉ máy chủ in ra khi khởi động.

```sh
dotnet run --project src/GeoApp.UI
dotnet run --project src/GeoApp.Desktop
```

| Thư mục | Vai trò |
| --- | --- |
| `web/`, `electron/` | Giao diện React dùng chung cho Web và Electron, mô phỏng, bản đồ và định tuyến |
| `src/GeoApp.Core.TV1/` | Bao lồi Graham Scan và Monotone Chain, Delaunay Bowyer–Watson |
| `src/GeoApp.Core.TV2/` | Voronoi đối ngẫu Delaunay và Voronoi cắt nửa mặt phẳng |
| `src/GeoApp.Core/`, `src/GeoApp.IO/` | Mô hình, hình học, phép chiếu tọa độ, định tuyến và nhập liệu |
| `src/GeoApp.UI/`, `src/GeoApp.Desktop/` | CLI và giao diện ASP.NET Core Blazor |

## Kiểm thử và build

```sh
npm test
npm run build
dotnet build GeoApp.slnx
dotnet test tests/GeoApp.Core.Tests/GeoApp.Core.Tests.csproj
```

Vite ghi bản build tĩnh vào `dist/`. Dùng `npm run preview` để chạy thử bản build. Xem thêm [cơ sở toán học](docs/bao-cao-co-so-toan-hoc.md), [tài liệu dự án](docs/README.md) và [hướng dẫn làm việc với kho mã](AGENT.md).
