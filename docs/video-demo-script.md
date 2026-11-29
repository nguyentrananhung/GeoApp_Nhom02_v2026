# Kịch bản video demo 3–5 phút — GeoApp Nhóm 02 v2026

Video quay màn hình (OBS / Xbox Game Bar), độ dài mục tiêu **3–5 phút**. Giọng đọc hoặc phụ đề tiếng Việt, nhạc nền nhẹ (tùy chọn).

## Phân cảnh

| Thời gian | Cảnh | Nội dung kịch bản |
| --- | --- | --- |
| 0:00–0:20 | Màn hình tiêu đề web (`npm run dev`) | "GeoApp mô phỏng trực quan ba bài toán hình học: bao lồi, tam giác Delaunay và sơ đồ Voronoi — chạy ngay trên trình duyệt." |
| 0:20–1:00 | Chế độ **Từng bước**, thuật toán **Bao lồi**, bộ dữ liệu ví dụ 12 điểm | Bấm **Phát**: giải thích từng bước sắp xếp điểm, kiểm tra hướng rẽ, loại điểm khỏi ngăn xếp; kết thúc bằng bao lồi khép kín. |
| 1:00–1:50 | Thuật toán **Delaunay**, bật **Hiện từng phép kiểm tra** | "Bowyer–Watson chèn từng điểm: đường tròn ngoại tiếp của tam giác nào chứa điểm mới thì tam giác đó bị loại; biên vùng trống nối với điểm mới tạo tam giác mới." |
| 1:50–2:30 | Thuật toán **Voronoi nửa mặt phẳng**, chọn 1 điểm | "Ô Voronoi của điểm được dựng bằng cách cắt lần lượt nửa mặt phẳng gần điểm hơn mọi điểm còn lại; so sánh với ô đối ngueble Delaunay ở bên phải — hai kết quả trùng nhau." |
| 2:30–3:00 | Chuyển **Tổng quan kết quả**, bộ dữ liệu 500 điểm | Bật đủ 4 lớp: điểm, bao lồi, lưới Delaunay, ô Voronoi. Chuyển sang mục **Benchmark**, bấm **Chạy benchmark** và nhận xét thanh thời gian các thuật toán. |
| 3:00–4:00 | Bản **Desktop** (`dotnet run --project src/GeoApp.Desktop`), tab Hospital Finder | Nhập vị trí người dùng + chọn chuyên khoa cấp cứu; app lọc bệnh viện đủ điều kiện, vẽ ô Voronoi, tô tuyến đường Dijkstra/A* ngắn nhất trên mạng đường OSM (hoặc lưới dự phòng nếu ngoại tuyến), hiển thị Top 3 bệnh viện. |
| 4:00–4:30 | Kết luận | "Toàn bộ mã nguồn trong một repo, 77 test C# và 4 test web đều pass; tài liệu và UML trong thư mục docs/. Cảm ơn đã xem!" |

## Checklist quay video

- [ ] Độ phân giải ≥ 1080p, con trỏ chuột được highlight.
- [ ] Chạy sẵn `npm run dev` và `dotnet run --project src/GeoApp.Desktop` trước khi quay (tránh màn hình chờ).
- [ ] Dữ liệu hospital nạp từ `data/hospitals/vietnam_hospitals.json`.
- [ ] Xuất file mp4 vào `docs/demo-video.mp4` (không commit file video dung lượng lớn nếu có quy định; giữ link hoặc bản nén).
