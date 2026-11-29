# Phân hệ TV2 — Delaunay & Voronoi

TV2 phụ trách 2 phương án: Delaunay (Bowyer–Watson) và Voronoi (đồ thị đối ngẫu của Delaunay), hiện thực `ISolver` trong namespace `GeoApp.Core.TV2.Solvers`.

Quy tắc: không tham chiếu UI/IO; giao tiếp với TV1 chỉ qua `ISolver`/DTO trong `GeoApp.Core`.
