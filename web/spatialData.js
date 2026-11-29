import { sampleHanoiArea, sampleHanoiPoints } from './mapAnalysis.js';

export const pointLimit = 2000;

const demoPoints = (labels, category, indices) => indices.map((index, position) => ({
  id: `demo-${index}`,
  lonLat: sampleHanoiPoints[index].lonLat,
  category,
  label: labels[position],
}));

export const scenarios = [
  {
    id: 'service', name: 'Phân vùng dịch vụ', algorithm: 'Voronoi', layer: 'voronoi',
    description: 'Gán mỗi vị trí cho điểm dịch vụ gần nhất theo đường chim bay. Dùng các ô lớn để chọn nơi khảo sát thêm.',
    application: 'Điểm nhận hàng, trạm sạc, điểm thu gom',
    points: demoPoints(['Hàng Bạc', 'Ba Đình', 'Đống Đa', 'Cầu Giấy', 'Hai Bà Trưng', 'Thanh Xuân'],
      'Điểm dịch vụ', [0, 1, 2, 3, 4, 5]),
  },
  {
    id: 'survey', name: 'Lập lưới khảo sát', algorithm: 'Delaunay', layer: 'delaunay',
    description: 'Nối các điểm đo gần nhau thành lưới tam giác. Dùng lưới làm đầu vào cho nội suy hoặc để kiểm tra các cạnh dài.',
    application: 'Cảm biến môi trường, đo địa hình',
    points: demoPoints(['Mốc A', 'Mốc B', 'Mốc C', 'Mốc D', 'Mốc E', 'Mốc F', 'Mốc G', 'Mốc H', 'Mốc I'],
      'Điểm khảo sát', [0, 1, 2, 3, 4, 5, 6, 7, 8]),
  },
  {
    id: 'coverage', name: 'Đo phạm vi quan sát', algorithm: 'Bao lồi', layer: 'hull',
    description: 'Dựng biên bao quanh các điểm quan sát và đo diện tích. So sánh hai lần lấy mẫu để xem phạm vi đã thay đổi thế nào.',
    application: 'Khảo sát hiện trường, phạm vi phân bố',
    points: demoPoints(['Mốc phía bắc', 'Mốc phía đông', 'Mốc phía tây', 'Mốc phía nam', 'Mốc trung tâm'],
      'Điểm quan sát', [1, 4, 3, 5, 6]),
  },
].map(scenario => ({ ...scenario, area: sampleHanoiArea }));

function readCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closedQuote = false;
  const source = text.replace(/^\uFEFF/, '') + '\n';
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
        closedQuote = true;
      } else {
        field += char;
      }
      continue;
    }
    if (char === ',' || char === '\n' || char === '\r') {
      row.push(field);
      field = '';
      closedQuote = false;
      if (char !== ',') {
        if (row.some(value => value.trim())) rows.push(row);
        row = [];
        if (char === '\r' && source[index + 1] === '\n') index++;
      }
    } else if (char === '"' && field === '' && !closedQuote) {
      quoted = true;
    } else {
      if (closedQuote || char === '"') throw new Error('Dấu ngoặc kép trong CSV không hợp lệ.');
      field += char;
    }
  }
  if (quoted) throw new Error('CSV có trường chưa đóng dấu ngoặc kép.');
  return rows;
}

function makePoint(longitude, latitude, label, category, index) {
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) ||
      longitude < -180 || longitude > 180 || latitude < -80 || latitude > 84) {
    throw new Error(`Điểm số ${index + 1} có tọa độ ngoài phạm vi hỗ trợ. Dùng kinh độ −180 đến 180 và vĩ độ −80 đến 84.`);
  }
  return {
    id: `file-${index}`,
    lonLat: [longitude, latitude],
    label: typeof label === 'string' && label.trim() ? label.trim() : `Điểm ${index + 1}`,
    category: typeof category === 'string' && category.trim() ? category.trim() : 'Điểm nhập',
  };
}

export function importSpatialPoints(text, filename) {
  let entries;
  let ignored = 0;
  if (filename.toLowerCase().endsWith('.csv')) {
    const [header = [], ...rows] = readCsv(text);
    const columns = header.map(column => column.trim().toLowerCase());
    const lon = columns.findIndex(column => ['lon', 'lng', 'longitude'].includes(column));
    const lat = columns.findIndex(column => ['lat', 'latitude'].includes(column));
    if (lon < 0 || lat < 0) throw new Error('CSV phải có cột longitude và latitude (hoặc lon và lat).');
    const label = columns.findIndex(column => ['label', 'name'].includes(column));
    const category = columns.findIndex(column => ['category', 'group'].includes(column));
    entries = rows.map(row => [row[lon]?.trim() ? Number(row[lon]) : NaN,
      row[lat]?.trim() ? Number(row[lat]) : NaN, row[label], row[category]]);
  } else {
    const json = JSON.parse(text.replace(/^\uFEFF/, ''));
    if (json?.type !== 'FeatureCollection' || !Array.isArray(json.features)) {
      throw new Error('GeoJSON phải có cấu trúc FeatureCollection.');
    }
    entries = [];
    for (const feature of json.features) {
      if (feature?.geometry?.type !== 'Point') {
        ignored++;
        continue;
      }
      const [lon, lat] = Array.isArray(feature.geometry.coordinates) ? feature.geometry.coordinates : [];
      entries.push([lon, lat, feature.properties?.label ?? feature.properties?.name, feature.properties?.category]);
    }
  }
  if (!entries.length) throw new Error('Tệp không có điểm để phân tích.');
  if (entries.length > pointLimit) throw new Error(`Chọn tệp có tối đa ${pointLimit} điểm.`);
  return { points: entries.map((entry, index) => makePoint(...entry, index)), ignored };
}

export function exportSpatialAnalysis(points, result) {
  const feature = (type, coordinates, properties) => ({
    type: 'Feature', geometry: { type, coordinates }, properties,
  });
  const ring = coordinates => [[...coordinates, coordinates[0]]];
  const hull = result?.hull ?? [];
  return {
    type: 'FeatureCollection',
    features: [
      ...points.map(point => feature('Point', point.lonLat, { label: point.label, category: point.category })),
      ...(hull.length >= 2 ? [feature(hull.length === 2 ? 'LineString' : 'Polygon', hull.length === 2 ? hull : ring(hull), {
        layer: 'convex-hull', areaSquareMeters: result.hullAreaSquareMeters, perimeterMeters: result.hullPerimeterMeters,
      })] : []),
      ...(result?.delaunayEdges ?? []).map(edge => feature('LineString', edge, { layer: 'delaunay' })),
      ...(result?.voronoiCells ?? []).map(cell => feature('Polygon', ring(cell.polygon), {
        layer: 'voronoi', label: cell.label, areaSquareMeters: cell.areaSquareMeters,
      })),
    ],
  };
}
