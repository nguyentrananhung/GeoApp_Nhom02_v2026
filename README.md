# GeoApp · Nhóm 02

GeoApp là dự án học thuật về hình học tính toán. Nhóm nghiên cứu **bao lồi**, **tam giác hóa Delaunay** và **biểu đồ Voronoi**, sau đó minh họa cách dùng từng thuật toán với dữ liệu điểm trên bản đồ. Dự án có mô phỏng từng bước và benchmark để quan sát quá trình tính toán và so sánh thời gian chạy.

## Chạy Electron

Từ thư mục gốc của repo, dùng Node.js 22.12 trở lên.

```sh
npm ci
npm run desktop
```

Lệnh `npm run desktop` build giao diện rồi mở cửa sổ GeoApp với theme tối Catppuccin Mocha.

Trên Linux (bao gồm Omarchy/Hyprland), chạy hai lệnh trên từ terminal trong phiên đồ họa. Electron tự chọn Wayland trong phiên Wayland và mở với nền OpenStreetMap.

Để tạo bản portable Windows x64, chạy `npm run dist:win` trên Windows. Giữ nguyên các tệp trong `out/GeoApp-win32-x64/` rồi mở `GeoApp.exe`. Có thể giải nén và chạy gói `GeoApp-Windows-x64` từ mục Artifacts của workflow CI trực tiếp trên Windows mà không cần cài Node.js.

## Demo ứng dụng

Trong **Không gian làm việc** (`#/map`), chọn một bài toán rồi bấm **Nạp mẫu cho bài toán** để chạy với bộ điểm minh họa tại Hà Nội.

| Bài toán | Thuật toán | Thao tác demo |
| --- | --- | --- |
| Phân vùng dịch vụ | Voronoi | Chọn một ô ở chế độ **Di chuyển** để xem điểm dịch vụ phụ trách và diện tích ô. Thử thêm một điểm dịch vụ rồi chạy lại để xem các vùng thay đổi. |
| Lập lưới khảo sát | Delaunay | Quan sát lưới nối các mốc khảo sát. Cạnh dài nhất được tô tím để chỉ ra khoảng cách cần chú ý khi khảo sát. |
| Đo phạm vi quan sát | Bao lồi | Xem số đỉnh, diện tích và chu vi đường bao. Thêm một điểm bên trong rồi một điểm bên ngoài và chạy lại để so sánh. |

Có thể nhập tối đa 2.000 điểm WGS84 từ CSV hoặc GeoJSON. CSV dùng các cột `longitude`, `latitude` và tùy chọn `label`, `category`. GeoJSON dùng `FeatureCollection` chứa các đối tượng `Point`. Khi thêm điểm rồi bấm **Chạy phân tích**, vùng Voronoi tự động lấy theo bộ điểm đang xét. Có thể lọc theo nhóm và xuất các điểm cùng lớp hình học sang GeoJSON. Khoảng cách và diện tích được tính trên mặt phẳng UTM, phù hợp với dữ liệu trong một vùng địa phương.

Trong thanh **Vùng Voronoi**, bấm **Vẽ vùng** rồi chọn hai góc đối diện. GeoApp xem trước khung theo con trỏ và cập nhật kết quả khi chọn góc thứ hai. Bấm **Hủy vẽ** hoặc `Esc` để giữ vùng đang dùng. **Dùng khung nhìn** lấy phạm vi bản đồ đang thấy. **Bỏ giới hạn vùng** chuyển về vùng tự động và vẽ lại ngay.

**Đặt lại mặc định** mở hộp xác nhận trước khi thay bộ điểm đang làm việc bằng mẫu Hà Nội và khôi phục vùng, bộ lọc, các lớp, nền bản đồ và khung nhìn ban đầu.

**Bản đồ bệnh viện** (`#/hospitals`) dùng dữ liệu mẫu để lọc theo chuyên khoa, hiển thị Voronoi theo khoảng cách đường chim bay và so sánh tuyến đường bằng Dijkstra hoặc A*. Trong vùng phủ tại Hà Nội, Electron có sẵn dữ liệu đường OpenStreetMap để tính tuyến ngoại tuyến. Nút **Nền OpenStreetMap** chuyển giữa ảnh nền trực tuyến và nền lưới. Để tải dữ liệu đường trực tuyến, bật **Tải mạng đường OSM trực tuyến qua Overpass** rồi tìm lại.

Khi dùng dữ liệu OSM, nét liền bám theo mạng đường và nét đứt ngắn nối ghim với nút đường gần nhất. Khi thiếu dữ liệu phủ khu vực, toàn tuyến nét đứt là kết quả trên lưới mô phỏng và có thể lệch khỏi đường thực tế. Xem mục **Nguồn đường** dưới nút tìm kiếm để biết dữ liệu đang dùng.

Nếu ảnh nền không tải được, phần bản đồ thiếu ảnh vẫn hiện lưới và các lớp phân tích. Ứng dụng ghi nhớ lựa chọn nền cho cả hai bản đồ. Trên Windows, nút **Vị trí hiện tại** dùng Dịch vụ vị trí trong Cài đặt. Trên bản đồ bệnh viện, vị trí lấy được trở thành điểm xuất phát cho lần tìm tuyến tiếp theo.

Trên Linux, định vị tự động dùng Google Geolocation API của Electron. Bật API này cho dự án Google Cloud có thanh toán, đặt biến môi trường `GOOGLE_API_KEY` trong terminal rồi chạy `npm run desktop`. Chỉ lưu khóa bên ngoài kho mã. Nếu chưa cấu hình khóa, bấm **Vị trí hiện tại** rồi chọn một điểm trên bản đồ để đặt vị trí thủ công. [Tài liệu Electron về định vị](https://www.electronjs.org/docs/latest/api/environment-variables#google_api_key)

## Mô phỏng và benchmark

Mở **Phòng thuật toán** (`#/simulation`) để xem các bước dựng bao lồi, phép thử đường tròn ngoại tiếp của Bowyer–Watson và cách xây dựng Voronoi bằng đối ngẫu Delaunay hoặc cắt nửa mặt phẳng. Dùng **Lùi**, **Tiếp** hoặc thanh thời gian để xem lại từng bước. Chế độ **Tổng quan kết quả** cho phép bật các lớp hình học trên cùng đồ thị và xuất PNG.

Benchmark Electron chạy trong Web Worker, đo bốn thuật toán trên sáu bộ dữ liệu và hỗ trợ xuất CSV/JSON. Trong CLI, mục `6` chạy benchmark theo preset trong `data/Presets/` và ghi `benchmark_summary.csv` cùng `benchmark_summary.json` vào `data/outputs/`. Kết quả CLI ghi trạng thái `completed`, `failed` hoặc `skipped` cho từng phép đo.

## Chạy CLI và giao diện Blazor

Cần .NET SDK 10. Với Blazor, mở địa chỉ máy chủ in ra khi khởi động.

```sh
dotnet run --project src/GeoApp.UI
dotnet run --project src/GeoApp.Desktop
```

| Thư mục | Vai trò |
| --- | --- |
| `electron/`, `electron/renderer/` | Cửa sổ Electron và giao diện React cho mô phỏng, bản đồ và định tuyến |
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

Vite build giao diện Electron vào `dist/`. Xem thêm [cơ sở toán học](docs/bao-cao-co-so-toan-hoc.md), [tài liệu dự án](docs/README.md) và [hướng dẫn làm việc với kho mã](AGENT.md).
