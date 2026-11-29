window.geoMap = {
    instances: {},

    init(elementId, dotNetRef, centerLat, centerLon, zoom) {
        this.destroy(elementId);

        const el = document.getElementById(elementId);
        if (!el || typeof L === "undefined") {
            return false;
        }

        const map = L.map(el, { zoomControl: true }).setView([centerLat, centerLon], zoom);

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(map);

        const layers = {
            area: L.layerGroup().addTo(map),
            voronoi: L.layerGroup().addTo(map),
            delaunay: L.layerGroup().addTo(map),
            hull: L.layerGroup().addTo(map),
            markers: L.layerGroup().addTo(map)
        };

        map.on("click", (e) => {
            dotNetRef.invokeMethodAsync("OnMapClicked", e.latlng.lng, e.latlng.lat);
        });

        this.instances[elementId] = { map, layers, dotNetRef };
        setTimeout(() => map.invalidateSize(), 120);
        return true;
    },

    destroy(elementId) {
        const inst = this.instances[elementId];
        if (inst) {
            inst.map.remove();
            delete this.instances[elementId];
        }
    },

    getViewportBounds(elementId) {
        const inst = this.instances[elementId];
        if (!inst) return null;
        const b = inst.map.getBounds();
        return {
            minLongitude: b.getWest(),
            minLatitude: b.getSouth(),
            maxLongitude: b.getEast(),
            maxLatitude: b.getNorth()
        };
    },

    fitBounds(elementId, minLon, minLat, maxLon, maxLat) {
        const inst = this.instances[elementId];
        if (!inst) return;
        inst.map.fitBounds([[minLat, minLon], [maxLat, maxLon]], { padding: [24, 24] });
    },

    render(elementId, payload) {
        const inst = this.instances[elementId];
        if (!inst) return;

        const { map, layers } = inst;
        layers.area.clearLayers();
        layers.voronoi.clearLayers();
        layers.delaunay.clearLayers();
        layers.hull.clearLayers();
        layers.markers.clearLayers();

        // 1. Khu vực phân tích
        if (payload.showArea && payload.area) {
            const a = payload.area;
            L.rectangle(
                [[a.minLatitude, a.minLongitude], [a.maxLatitude, a.maxLongitude]],
                {
                    color: "#205db0",
                    weight: 2,
                    dashArray: "6 4",
                    fillColor: "#205db0",
                    fillOpacity: 0.04,
                    interactive: false
                }
            ).addTo(layers.area);
        }

        // 2. Voronoi polygons
        if (payload.showVoronoi && Array.isArray(payload.voronoiCells)) {
            const palette = ["#068568", "#205db0", "#7046ad", "#bc4b17", "#0f766e", "#b45309"];
            payload.voronoiCells.forEach((cell, idx) => {
                if (!cell.polygon || cell.polygon.length < 3) return;
                const latLngs = cell.polygon.map(p => [p.latitude, p.longitude]);
                const color = palette[idx % palette.length];
                const areaKm2 = (cell.areaSquareMeters / 1_000_000).toFixed(3);
                const areaHa = (cell.areaSquareMeters / 10_000).toFixed(1);
                L.polygon(latLngs, {
                    color: color,
                    weight: 1.6,
                    fillColor: color,
                    fillOpacity: 0.14
                })
                .bindPopup(`<strong>Ô Voronoi #${idx + 1}</strong><br/>Diện tích: ${areaKm2} km² (${areaHa} ha)`)
                .addTo(layers.voronoi);
            });
        }

        // 3. Delaunay edges
        if (payload.showDelaunay && Array.isArray(payload.delaunayEdges)) {
            payload.delaunayEdges.forEach(edge => {
                L.polyline(
                    [[edge.lat1, edge.lon1], [edge.lat2, edge.lon2]],
                    {
                        color: "#205db0",
                        weight: 1.6,
                        opacity: 0.78,
                        interactive: false
                    }
                ).addTo(layers.delaunay);
            });
        }

        // 4. Convex Hull
        if (payload.showHull && Array.isArray(payload.hull) && payload.hull.length >= 3) {
            const latLngs = payload.hull.map(p => [p.latitude, p.longitude]);
            L.polygon(latLngs, {
                color: "#bc4b17",
                weight: 2.8,
                fill: false,
                interactive: false
            }).addTo(layers.hull);
        }

        // 5. Markers (luôn hiển thị trên cùng nếu bật)
        if (payload.showMarkers && Array.isArray(payload.points)) {
            payload.points.forEach(pt => {
                const style = this.markerStyle(pt.category);
                const marker = L.circleMarker([pt.latitude, pt.longitude], {
                    radius: style.radius,
                    color: "#ffffff",
                    weight: 2,
                    fillColor: style.fill,
                    fillOpacity: 0.95
                });
                marker.bindPopup(
                    `<strong>${this.escapeHtml(pt.label || pt.id)}</strong><br/>` +
                    `Loại: ${this.escapeHtml(style.label)}<br/>` +
                    `Tọa độ: ${pt.longitude.toFixed(5)}, ${pt.latitude.toFixed(5)}`
                );
                marker.addTo(layers.markers);
            });
        }

        // Corner preview khi đang chọn khu vực (góc thứ nhất)
        if (payload.pendingCorner) {
            L.circleMarker([payload.pendingCorner.latitude, payload.pendingCorner.longitude], {
                radius: 6,
                color: "#205db0",
                weight: 2,
                fillColor: "#ffffff",
                fillOpacity: 1
            }).addTo(layers.area);
        }
    },

    markerStyle(category) {
        switch (category) {
            case "FireStation":
                return { fill: "#dc2626", radius: 8, label: "Trạm cứu hỏa" };
            case "PopulationPoint":
                return { fill: "#0284c7", radius: 6, label: "Khu dân cư" };
            default:
                return { fill: "#d97706", radius: 6, label: category || "Tùy chỉnh" };
        }
    },

    escapeHtml(str) {
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }
};


window.geoHospitalMap = {
    getCurrentLocation() {
        return new Promise((resolve) => {
            if (!navigator.geolocation) {
                resolve({ ok: false, error: "Trình duyệt không hỗ trợ Geolocation API." });
                return;
            }
            navigator.geolocation.getCurrentPosition(
                (pos) => resolve({
                    ok: true,
                    longitude: pos.coords.longitude,
                    latitude: pos.coords.latitude
                }),
                (err) => resolve({
                    ok: false,
                    error: err.message || "Không thể lấy vị trí hiện tại."
                }),
                { enableHighAccuracy: true, timeout: 8000 }
            );
        });
    },

    render(elementId, payload) {
        const inst = window.geoMap.instances[elementId];
        if (!inst) return;

        const { map, layers } = inst;
        if (!layers.roads) {
            layers.roads = L.layerGroup().addTo(map);
            layers.routes = L.layerGroup().addTo(map);
            layers.user = L.layerGroup().addTo(map);
        }

        layers.area.clearLayers();
        layers.voronoi.clearLayers();
        layers.roads.clearLayers();
        layers.routes.clearLayers();
        layers.markers.clearLayers();
        layers.user.clearLayers();

        // 1. Voronoi Layer
        if (payload.showVoronoi && Array.isArray(payload.voronoiCells)) {
            payload.voronoiCells.forEach((cell) => {
                if (!cell.polygon || cell.polygon.length < 3) return;
                const latLngs = cell.polygon.map(p => [p.latitude, p.longitude]);
                L.polygon(latLngs, {
                    color: cell.containsUser ? "#bc4b17" : "#068568",
                    weight: cell.containsUser ? 2.4 : 1.3,
                    dashArray: cell.containsUser ? null : "4 3",
                    fillColor: cell.containsUser ? "#bc4b17" : "#068568",
                    fillOpacity: cell.containsUser ? 0.14 : 0.05
                })
                .bindPopup(`<strong>${window.geoMap.escapeHtml(cell.hospitalName)}</strong><br/>${cell.containsUser ? "Nearest hospital by straight-line distance" : "Vùng Voronoi Euclid"}`)
                .addTo(layers.voronoi);
            });
        }

        // 2. Road Network Layer
        if (payload.showRoads && Array.isArray(payload.roadEdges)) {
            payload.roadEdges.forEach(e => {
                L.polyline([[e.lat1, e.lon1], [e.lat2, e.lon2]], {
                    color: "#64748b",
                    weight: 1.2,
                    opacity: 0.45,
                    interactive: false
                }).addTo(layers.roads);
            });
        }

        // 3. Alternative & Shortest Path Layer
        if (payload.showRoutes && Array.isArray(payload.routes)) {
            // Vẽ tuyến phụ trước, tuyến tối ưu sau để nổi bật
            payload.routes.slice().reverse().forEach(route => {
                if (!route.isOptimal && !payload.showAlternativeRoutes) return;
                if (!route.coordinates || route.coordinates.length < 2) return;
                const latLngs = route.coordinates.map(c => [c.latitude, c.longitude]);
                L.polyline(latLngs, {
                    color: route.isOptimal ? "#205db0" : "#7c3aed",
                    weight: route.isOptimal ? 5 : 3,
                    opacity: route.isOptimal ? 0.92 : 0.65,
                    dashArray: route.isOptimal ? null : "6 5"
                })
                .bindPopup(`<strong>${window.geoMap.escapeHtml(route.hospitalName)}</strong><br/>Đường đi: ${(route.distanceMeters / 1000).toFixed(2)} km`)
                .addTo(layers.routes);
            });
        }

        // 4. Hospital Markers
        if (payload.showHospitals && Array.isArray(payload.hospitals)) {
            payload.hospitals.forEach(h => {
                const color = h.isOptimalByRoad ? "#205db0" : h.isNearestStraightLine ? "#bc4b17" : h.isEligible ? "#068568" : "#94a3b8";
                const radius = (h.isOptimalByRoad || h.isNearestStraightLine) ? 9 : h.isEligible ? 7 : 5;
                L.circleMarker([h.latitude, h.longitude], {
                    radius: radius,
                    color: "#ffffff",
                    weight: 2,
                    fillColor: color,
                    fillOpacity: 0.95
                })
                .bindPopup(
                    `<strong>${window.geoMap.escapeHtml(h.name)}</strong><br/>` +
                    `Trạng thái: ${window.geoMap.escapeHtml(h.verificationLabel)}<br/>` +
                    `Nguồn: ${window.geoMap.escapeHtml(h.dataSource)}`
                )
                .addTo(layers.markers);
            });
        }

        // 5. User Location Marker
        if (payload.userLocation) {
            L.circleMarker([payload.userLocation.latitude, payload.userLocation.longitude], {
                radius: 9,
                color: "#ffffff",
                weight: 3,
                fillColor: "#dc2626",
                fillOpacity: 1
            })
            .bindPopup("<strong>Vị trí của bạn</strong>")
            .addTo(layers.user);
        }
    }
};
