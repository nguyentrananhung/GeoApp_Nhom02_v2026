# Hướng dẫn làm việc với GeoApp

GeoApp là dự án học thuật của Nhóm 02 về bao lồi, Delaunay và Voronoi. Các demo trên bản đồ giúp giải thích đầu vào, cách thuật toán xử lý điểm và ý nghĩa của kết quả. Giao diện và tài liệu hướng dẫn người dùng dùng tiếng Việt.

## Vị trí mã nguồn

- `electron/renderer/geometry.js` và `electron/renderer/trace.js` xử lý hình học và mô phỏng. `electron/renderer/benchmark.worker.js` chạy benchmark.
- Trong `electron/renderer/`, `MapAnalysis.jsx`, `mapAnalysis.js` và `spatialData.js` phụ trách demo bản đồ và nhập xuất CSV/GeoJSON. `HospitalFinder.jsx`, `hospitals.js` và `routing.js` phụ trách demo bệnh viện và định tuyến.
- `MosaicStudio.jsx` phụ trách màn hình Tranh Delaunay. `mosaic.js` tìm cạnh, góc và dựng tranh trong `mosaic.worker.js` để giữ giao diện phản hồi khi xử lý ảnh.
- `PageFlattenStudio.jsx` dùng `pageFlatten.worker.js` để dò dòng và nắn ảnh trang sách. `pageFlatten.js` dựng lưới từ các mốc dòng. Cả hai demo Delaunay dùng thanh so sánh trong `ImageWipe.jsx`.
- `mosaic.worker.js` vẽ tranh trên OffscreenCanvas khi khả dụng. `electron/native/` chứa C++ cho nắn trang và tính màu tam giác. Sau khi sửa C++, chạy `npm run build:wasm` và kiểm thử đối chiếu với JavaScript. `npm ci` và build desktop dùng tệp `geometry_kernels.wasm` đã tạo sẵn.
- `StationPlanner.jsx` và `stationCoverage.js` phụ trách đề xuất vị trí trạm bằng Voronoi trong một ranh giới. `PackingStudio.jsx` và `packing.js` phụ trách tách nền, bao lồi và khung xoay. Hai demo ảnh dùng chung `localImage.js` để đọc ảnh cục bộ.
- `electron/main.cjs` mở cửa sổ và phục vụ bản build do Vite tạo. `electron/package.mjs` đóng gói bản Windows portable.
- Kiểm thử JavaScript nằm trong `electron/renderer/tests/`.

## Khi sửa thuật toán hoặc demo

- Giữ thứ tự `[kinh độ, vĩ độ]` cho WGS84 và GeoJSON. Leaflet nhận `[vĩ độ, kinh độ]`. Dùng phép chiếu UTM của vùng phân tích khi tính khoảng cách theo mét và diện tích theo mét vuông.
- Kiểm tra trường hợp một điểm, hai điểm, tọa độ trùng và tập thẳng hàng khi thay đổi thuật toán hình học. So sánh mô phỏng, kết quả cuối và dữ liệu xuất nếu thay đổi ảnh hưởng đến cả ba.
- Phân biệt khoảng cách đường chim bay của Voronoi với chi phí tuyến đường từ Dijkstra hoặc A*. Ghi rõ khi demo bệnh viện dùng lưới đường mô phỏng.
- Electron dùng dữ liệu bệnh viện trong `data/hospitals/` và mạng đường OSM Hà Nội trong `data/roads/`. Dữ liệu OSM đi kèm có vùng phủ giới hạn. Giữ chú giải cho tuyến lưới mô phỏng và các đoạn nối từ ghim đến nút đường.
- Khi thay đổi thao tác demo, cập nhật mục **Demo ứng dụng** trong [README](README.md).
- Theme Electron dùng Catppuccin Mocha và Latte. Dùng `theme.js` cho Fluent UI, Leaflet và canvas. Dùng biến màu theo vai trò trong `style.css` cho CSS. [Bảng màu Catppuccin](https://catppuccin.com/palette/)
- Mẫu bản đồ dùng vùng Voronoi tự động theo các điểm đang xét. Chế độ vẽ xem trước vùng theo con trỏ và chỉ cập nhật sau góc thứ hai. Khi kiểm thử, xác nhận `Esc` giữ vùng cũ, các nút vùng cập nhật hình học ngay và **Đặt lại mặc định** thay thế dữ liệu chỉ khi người dùng xác nhận.

## Skill và công cụ

| Công việc | Skill hoặc công cụ cục bộ |
| --- | --- |
| Giao diện và màu sắc | `frontend-design` cho bố cục và hệ màu. `vercel-react-best-practices` cho state và render React. [Frontend Design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) · [React Best Practices](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices) |
| Rà soát tương tác giao diện | `web-design-guidelines` cho focus, bàn phím, biểu mẫu và giảm chuyển động. Khi sửa dropdown, kiểm tra mở, chọn và đóng ở cuối trang bằng chuột lẫn bàn phím. [Web Design Guidelines](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines) |
| Điều tra và sửa lỗi | Superpowers `systematic-debugging`, `test-driven-development` và `verification-before-completion`. Tái hiện lỗi rồi chạy lại cùng thao tác trên bản đã sửa. |
| Kiểm tra Electron | `playwright` với Electron cục bộ. Dùng `npm test` cho hình học và `npm run build` để kiểm tra gói giao diện. |
| Token của workspace Supernova | `token-migration` là skill tùy chọn cho dự án có token xuất từ Supernova. Chỉ kết nối workspace theo yêu cầu riêng. Theme GeoApp dùng bảng màu Catppuccin công khai. [Skill Supernova](https://github.com/Supernova-Studio/skills/tree/main/skills/token-migration) |

Tham khảo Raycast cho thao tác bàn phím và trạng thái đang chọn. Tham khảo Jira và Notion cho việc giữ điều hướng tách khỏi vùng nội dung đang cuộn. [Raycast](https://manual.raycast.com/keyboard-shortcuts) · [Jira](https://support.atlassian.com/jira-software-cloud/docs/what-is-the-new-navigation-in-jira/) · [Notion](https://www.notion.com/help/navigate-with-the-sidebar)

## Kiểm chứng

```sh
npm ci
npm test
npm run build
```

Với thay đổi giao diện bản đồ, chạy thử đúng màn hình bị ảnh hưởng và kiểm tra nền lưới ngoại tuyến. Đối chiếu cấu hình build và đóng gói Windows tại [workflow CI](.github/workflows/ci.yml).
