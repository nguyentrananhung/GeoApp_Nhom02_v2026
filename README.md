# GeoApp

GeoApp phân tích dữ liệu điểm bằng bao lồi, Delaunay và Voronoi. Bản desktop dùng Electron và chia sẻ giao diện React với bản Web. CLI và giao diện Blazor cũ dùng chung các dự án Core .NET.

| Phiên bản | Thư mục | Mô tả |
| --- | --- | --- |
| **Desktop** | `electron/` + `web/` | Ứng dụng Electron cho Windows x64, có bản đồ và phòng mô phỏng |
| **Web** | `web/` | Cùng không gian làm việc, chạy trên trình duyệt với Vite |
| **Blazor cũ** | `src/GeoApp.Desktop` | Ứng dụng ASP.NET Core Blazor Interactive Server |
| **CLI** | `src/GeoApp.UI` | Giao diện dòng lệnh có menu chạy thuật toán và benchmark |

## 1. Chạy hoặc đóng gói Electron trên Windows

Cần Node.js 22.12 trở lên.

```sh
npm ci
npm run desktop
npm run dist:win
```

`npm run desktop` mở cửa sổ desktop. `npm run dist:win` tạo thư mục portable `out/GeoApp-win32-x64/`. Giữ nguyên các tệp trong thư mục và mở `GeoApp.exe`. Bản portable chạy với runtime Electron đi kèm. Workflow CI cung cấp gói Windows x64 trong mục Artifacts của lần chạy.

Electron mở nền lưới mặc định để dùng ngoại tuyến. Bật nền OpenStreetMap trong thanh công cụ khi có kết nối Internet.

Nút **Vị trí hiện tại** trên cả hai bản đồ lấy vị trí từ Dịch vụ vị trí của Windows. Trong Cài đặt Windows, mở **Quyền riêng tư và bảo mật → Vị trí** rồi bật quyền truy cập cho ứng dụng máy tính. Bản Web dùng quyền vị trí của trình duyệt. Trên bản đồ bệnh viện, vị trí vừa lấy trở thành điểm xuất phát cho lần tìm tuyến tiếp theo.

## 2. Chạy bản Web

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in ra, mặc định là [http://127.0.0.1:5173](http://127.0.0.1:5173).

## 3. Chạy giao diện Blazor cũ

Cần .NET SDK 10+. Mở địa chỉ được in ra sau khi máy chủ khởi động.

```sh
dotnet run --project src/GeoApp.Desktop
```

## 4. Chạy bản CLI

Cần .NET SDK 10+.

```sh
dotnet run --project src/GeoApp.UI
```

Mục `6` chạy benchmark theo các preset trong `data/Presets` và xuất `benchmark_summary.csv` cùng `benchmark_summary.json` vào `data/outputs`. Mỗi dòng ghi trạng thái `completed`, `failed` hoặc `skipped`. Các phép đo thành công được giữ lại khi một thuật toán gặp dữ liệu suy biến.

## Kiểm thử & build

```sh
dotnet test tests/GeoApp.Core.Tests/GeoApp.Core.Tests.csproj
npm test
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

## Ứng dụng thuật toán

- Dùng **Voronoi** (`#/map`) để chia vùng cho điểm dịch vụ gần nhất, chẳng hạn điểm nhận hàng hoặc trạm sạc. Một điểm tạo một ô trong vùng phân tích. Hai điểm chia vùng theo đường trung trực.
- Dùng **Delaunay** (`#/map`) để tạo lưới tam giác từ vị trí cảm biến hoặc mốc khảo sát. Có thể dùng lưới làm đầu vào cho bước nội suy địa hình.
- Dùng **bao lồi** (`#/map`) để đo đường bao và diện tích phạm vi phân bố từ các mốc quan sát.
- Mở **Phòng thuật toán** (`#/simulation`) để xem từng quyết định của thuật toán, bật tắt các lớp kết quả và chạy benchmark.

Không gian làm việc nhập CSV hoặc GeoJSON WGS84, tối đa 2.000 điểm. CSV dùng cột `longitude`, `latitude` và tùy chọn `label`, `category`. GeoJSON dùng `FeatureCollection` chứa `Point`. Chọn nhóm cần xét trong tab Dữ liệu, chọn vùng trên bản đồ rồi chạy phân tích. File GeoJSON xuất chứa các điểm và lớp hình học đã tính. GeoApp lưu bộ điểm và thiết lập trong hồ sơ cục bộ.

Bản đồ bệnh viện (`#/hospitals`) có mục điều hướng riêng trên Electron và Web. Trang dùng dữ liệu mẫu để lọc theo chuyên khoa, hiển thị vùng Voronoi và so sánh tuyến bằng Dijkstra hoặc A*. Có thể bật OpenStreetMap và tải mạng đường từ Overpass khi có kết nối. Khi dùng lưới ngoại tuyến, tuyến đường và thời gian là mô phỏng.
