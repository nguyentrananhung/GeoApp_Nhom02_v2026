# GeoApp · Nhóm 02

GeoApp là dự án học thuật về hình học tính toán. Nhóm nghiên cứu **bao lồi**, **tam giác hóa Delaunay** và **biểu đồ Voronoi**, sau đó minh họa cách dùng các thuật toán trên bản đồ và trong xử lý ảnh. Dự án có mô phỏng từng bước và benchmark để quan sát quá trình tính toán và so sánh thời gian chạy.

## Chạy Electron

Từ thư mục gốc của repo, dùng Node.js 22.12 trở lên.

```sh
npm ci
npm run desktop
```

Lệnh `npm run desktop` build giao diện rồi mở cửa sổ GeoApp. Dùng công tắc **Sáng / Tối** ở thanh bên để chọn giao diện Catppuccin Latte hoặc Mocha. GeoApp ghi nhớ lựa chọn.

Các bộ xử lý C++ dùng để nắn trang và lấy màu tam giác đã được biên dịch sẵn thành WebAssembly. Trên Windows và Linux, quy trình cài đặt và mở GeoApp chỉ cần Node.js và npm. Khi sửa mã C++ trong `electron/native/`, chạy `npm run build:wasm` với Clang và `wasm-ld` để tạo lại tệp Wasm. Có thể đặt `GEOAPP_CLANGXX` nếu trình biên dịch nằm ngoài `PATH`.

Trên Linux (bao gồm Omarchy/Hyprland), chạy hai lệnh trên từ terminal trong phiên đồ họa. Electron tự chọn Wayland trong phiên Wayland và mở với nền OpenStreetMap.

Để tạo bản portable Windows x64, chạy `npm run dist:win` trên Windows. Giữ nguyên các tệp trong `out/GeoApp-win32-x64/` rồi mở `GeoApp.exe`. Có thể giải nén và chạy gói `GeoApp-Windows-x64` từ mục Artifacts của workflow CI trực tiếp trên Windows mà không cần cài Node.js.

Để tạo bản portable Linux x64, chạy `npm run dist:linux`. Giải nén tệp tải về, giữ nguyên thư mục `GeoApp-linux-x64/` rồi chạy `./GeoApp` trong thư mục đó. Các bản phát hành kèm gói cho hai nền tảng và mã SHA-256. [GitHub Releases](https://github.com/nguyentrananhung/GeoApp_Nhom02_v2026/releases)

## Demo ứng dụng

Trong **Không gian làm việc** (`#/map`), chọn một bài toán rồi bấm **Nạp mẫu cho bài toán** để chạy với bộ điểm minh họa tại Hà Nội.

Thanh điều hướng dọc bên trái luôn hiện khi cuộn. Dùng **Mở rộng bản đồ** trên cả hai màn hình bản đồ để tăng diện tích hiển thị. Các nút chạy phân tích và tìm bệnh viện vẫn nằm cạnh bản đồ khi mở rộng.

| Bài toán | Thuật toán | Thao tác demo |
| --- | --- | --- |
| Phân vùng dịch vụ | Voronoi | Chọn một ô ở chế độ **Di chuyển** để xem điểm dịch vụ phụ trách và diện tích ô. Thử thêm một điểm dịch vụ rồi chạy lại để xem các vùng thay đổi. |
| Lập lưới khảo sát | Delaunay | Quan sát lưới nối các mốc khảo sát. Cạnh dài nhất được tô tím để chỉ ra khoảng cách cần chú ý khi khảo sát. |
| Đo phạm vi quan sát | Bao lồi | Xem số đỉnh, diện tích và chu vi đường bao. Thêm một điểm bên trong rồi một điểm bên ngoài và chạy lại để so sánh. |

Có thể nhập tối đa 2.000 điểm WGS84 từ CSV hoặc GeoJSON. CSV dùng các cột `longitude`, `latitude` và tùy chọn `label`, `category`. GeoJSON dùng `FeatureCollection` chứa các đối tượng `Point`. Khi thêm điểm rồi bấm **Chạy phân tích**, vùng Voronoi tự động lấy theo bộ điểm đang xét. Có thể lọc theo nhóm và xuất các điểm cùng lớp hình học sang GeoJSON. Khoảng cách và diện tích được tính trên mặt phẳng UTM, phù hợp với dữ liệu trong một vùng địa phương.

Trong thanh **Vùng Voronoi**, bấm **Vẽ vùng** rồi chọn hai góc đối diện. GeoApp xem trước khung theo con trỏ và cập nhật kết quả khi chọn góc thứ hai. Bấm **Hủy vẽ** hoặc `Esc` để giữ vùng đang dùng. **Dùng khung nhìn** lấy phạm vi bản đồ đang thấy. **Bỏ giới hạn vùng** chuyển về vùng tự động và vẽ lại ngay.

**Đặt lại mặc định** mở hộp xác nhận trước khi thay bộ điểm đang làm việc bằng mẫu Hà Nội và khôi phục vùng, bộ lọc, các lớp, nền bản đồ và khung nhìn ban đầu.

**Bản đồ bệnh viện** (`#/hospitals`) dùng dữ liệu mẫu để lọc theo chuyên khoa, hiển thị Voronoi theo khoảng cách đường chim bay và so sánh tuyến đường bằng Dijkstra hoặc A*. Dùng **Tìm chuyên khoa** để lọc tên có dấu hoặc không dấu. Bấm vào hàng để chọn hoặc bỏ chọn. Viền xanh lá đánh dấu các mục đang chọn. Đổi thuật toán ngay trên công tắc **A* / Dijkstra**. Dùng **Tất cả / Một trong số** để lọc chuyên khoa và **Ngắn nhất / Nhanh nhất** để đổi tiêu chí đường đi. Bật **Chọn điểm xuất phát** rồi bấm bản đồ hoặc dùng tâm bản đồ để đổi vị trí. Trong vùng phủ tại Hà Nội, Electron có sẵn dữ liệu đường OpenStreetMap để tính tuyến ngoại tuyến. Nút **Nền OpenStreetMap** chuyển giữa ảnh nền trực tuyến và nền lưới. Để tải dữ liệu đường trực tuyến, bật **Tải mạng đường OSM trực tuyến qua Overpass** rồi tìm lại.

Khi dùng dữ liệu OSM, nét liền bám theo mạng đường và nét đứt ngắn nối ghim với nút đường gần nhất. Khi thiếu dữ liệu phủ khu vực, toàn tuyến nét đứt là kết quả trên lưới mô phỏng và có thể lệch khỏi đường thực tế. Xem mục **Nguồn đường** dưới nút tìm kiếm để biết dữ liệu đang dùng.

Chọn **Theo vị trí** để tính tuyến tới cả 48 cơ sở bổ sung trong vùng có đường ngoại tuyến tại Hà Nội. Tệp `data/hospitals/hanoi_osm_hospitals.json` lưu tên, tọa độ và liên kết đối tượng trên OpenStreetMap, trích ngày 30/11/2026 theo giấy phép ODbL. Thông tin chuyên khoa, cấp cứu và giờ mở cửa của các điểm bổ sung chưa được xác minh. [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

Nếu ảnh nền không tải được, phần bản đồ thiếu ảnh vẫn hiện lưới và các lớp phân tích. Ứng dụng ghi nhớ lựa chọn nền cho cả hai bản đồ. Trên Windows, nút **Vị trí hiện tại** dùng Dịch vụ vị trí trong Cài đặt. Trên bản đồ bệnh viện, vị trí lấy được trở thành điểm xuất phát cho lần tìm tuyến tiếp theo.

Trên Linux, định vị tự động dùng Google Geolocation API của Electron. Bật API này cho dự án Google Cloud có thanh toán, đặt biến môi trường `GOOGLE_API_KEY` trong terminal rồi chạy `npm run desktop`. Chỉ lưu khóa bên ngoài kho mã. Nếu chưa cấu hình khóa, bấm **Vị trí hiện tại** rồi chọn một điểm trên bản đồ để đặt vị trí thủ công. [Tài liệu Electron về định vị](https://www.electronjs.org/docs/latest/api/environment-variables#google_api_key)

### Tìm vị trí đặt trạm

Mở **Tìm vị trí đặt trạm** (`#/stations`). Bấm **Thêm trạm tại đây** để đặt một trạm ở điểm xa trạm gần nhất trong ranh giới. Vòng vàng biểu thị khoảng cách đường chim bay đến trạm gần nhất. Sau khi thêm trạm, GeoApp dựng lại các ô Voronoi và hiện khoảng cách xa nhất trước và sau. Dùng **Thử vị trí khác** để đặt trạm thủ công hoặc **Hoàn tác thêm trạm** để quay lại một bước.

Dùng **Nhập GeoJSON hoặc CSV** để thử dữ liệu của bạn. GeoJSON WGS84 có thể chứa một `Polygon` (hỗ trợ vòng trong) và các `Point` hoặc `MultiPoint`. Bạn cũng có thể nhập ranh giới trước, rồi nhập CSV có cột `longitude`, `latitude` để thay danh sách trạm. Demo dùng phép chiếu UTM cho một vùng địa phương, hỗ trợ đến 500 trạm và chạy được với nền lưới ngoại tuyến.

### Khung đóng gói

Mở **Khung đóng gói** (`#/packing`) rồi dùng ảnh mẫu hoặc nhập ảnh PNG, JPEG hay WebP. Chụp từ trên xuống với một vật trên nền đơn sắc tương phản. GeoApp lấy màu nền từ viền ảnh hoặc dùng độ trong suốt, rồi giữ thành phần liên thông lớn nhất. Kiểm tra lớp **Tách nền** và chỉnh ngưỡng nếu cần.

Xem lớp **Bao lồi**, sau đó bấm **Chạy các góc xoay** để xem Rotating Calipers thử các hướng cạnh và tìm khung nhỏ nhất. Bảng kết quả so sánh diện tích với khung ngang. Để đổi sang centimet, chọn hai đầu của một đoạn chuẩn trên cùng mặt phẳng với vật và nhập độ dài thực tế. GeoApp xử lý ảnh cục bộ và giảm cạnh dài về tối đa 768 px.

### Tranh Delaunay

Mở **Tranh Delaunay** (`#/mosaic`). Dùng ảnh mẫu, bấm **Nhập ảnh** hoặc kéo ảnh PNG, JPEG hay WebP vào khung. Ảnh được xử lý ngay trên máy. Ứng dụng nhận tệp đến 25 MB và giảm kích thước ảnh nếu cạnh dài vượt 768 px.

Dùng các nút **Ảnh gốc**, **Cạnh**, **Điểm góc**, **Lưới** và **Tranh** để xem từng bước. Canny tự phát hiện cạnh và Shi–Tomasi tìm điểm góc. Chế độ **Theo chi tiết** ưu tiên các mốc trên cạnh và góc, còn **Rải đều** phủ mốc khắp khung ảnh. Mỗi tam giác lấy màu trung bình từ các pixel bên trong.

Kéo thanh **Số điểm** hoặc nhập số nguyên từ 100 đến 10.000 vào ô bên cạnh. Nhấn Enter để áp dụng và so sánh hai cách lấy mẫu ở cùng số lượng mốc. RMSE RGB càng thấp thì màu của bản dựng càng gần ảnh gốc theo từng pixel. Trong lớp **Tranh**, bấm **Xuất PNG** ở bản muốn lưu.

Mở **So sánh kéo** và kéo vạch ngay trên ảnh để đối chiếu ảnh gốc bên trái với bản tranh **Theo chi tiết** bên phải. Có thể chọn vạch bằng phím Tab rồi dùng các phím mũi tên, Home và End.

### Làm phẳng trang sách

Mở **Làm phẳng trang sách** (`#/flatten`) rồi dùng **Dùng trang mẫu** hoặc nhập ảnh một trang đã cắt sát mép. GeoApp tự dò dòng chữ theo các dải dọc, dựng lưới Delaunay và nắn ảnh về các dòng ngang. Chọn **So sánh kéo** để đối chiếu với ảnh gốc. Trong **Lưới và mốc**, kéo mốc lên hoặc xuống để sửa đường dò, hoặc bấm **Khôi phục mốc tự động**.

Dùng **Xuất PNG** để lưu trang. Bản thử phù hợp nhất với một trang chữ in rõ nét, bố cục một cột. Ảnh được xử lý cục bộ ở kích thước cạnh dài tối đa 768 px.

## Mô phỏng và benchmark

Mở **Phòng thuật toán** (`#/simulation`) để xem các bước dựng bao lồi, phép thử đường tròn ngoại tiếp của Bowyer–Watson và cách xây dựng Voronoi bằng đối ngẫu Delaunay hoặc cắt nửa mặt phẳng. Dùng **Lùi**, **Tiếp** hoặc thanh thời gian để xem lại từng bước. Chế độ **Tổng quan kết quả** cho phép bật các lớp hình học trên cùng đồ thị và xuất PNG.

Benchmark Electron chạy trong Web Worker, đo bốn thuật toán trên sáu bộ dữ liệu và hỗ trợ xuất CSV/JSON.

## Cấu trúc mã nguồn

| Thư mục | Vai trò |
| --- | --- |
| `electron/` | Tiến trình chính, cầu nối giao diện và đóng gói Electron |
| `electron/renderer/` | Giao diện React, thuật toán JavaScript và các demo |
| `electron/renderer/tests/` | Kiểm thử JavaScript |
| `data/hospitals/`, `data/roads/` | Dữ liệu bệnh viện và mạng đường Hà Nội dùng ngoại tuyến |

## Kiểm thử và build

```sh
npm test
npm run build
```

Vite build giao diện Electron vào `dist/`. Xem thêm [cơ sở toán học](docs/bao-cao-co-so-toan-hoc.md), [tài liệu dự án](docs/README.md) và [hướng dẫn làm việc với kho mã](AGENT.md).
