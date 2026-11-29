# Phân hệ TV1 — Convex Hull

TV1 phụ trách 2 phương án bao lồi (ví dụ: Graham Scan O(n log n) và Jarvis March O(n·h)) hiện thực `ISolver` trong namespace `GeoApp.Core.TV1.Solvers`.

Quy tắc: không tham chiếu UI/IO; giao tiếp với TV2 chỉ qua `ISolver`/DTO trong `GeoApp.Core`.
