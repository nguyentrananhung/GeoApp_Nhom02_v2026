import { Delaunay } from 'd3-delaunay';
import { incircle, orient2d } from 'robust-predicates';
import { clipCell, hullOf, plotBounds } from './geometry.js';

const ready = description => ({ title: 'Bắt đầu', description });
const done = (description, overlay) => ({ title: 'Hoàn tất', description, ...overlay });

function traceHull(points) {
  const frames = [ready('Sắp xếp các điểm theo x, rồi theo y. Dựng nửa dưới từ trái sang phải và nửa trên theo chiều ngược lại.')];
  const hull = hullOf(points, ({ side, stack, point, triple, turn, action }) => {
    const turnLabel = Math.abs(turn) <= 1e-9 ? 'thẳng hàng' : turn > 0 ? 'rẽ trái' : 'rẽ phải';
    const messages = {
      keep: `Ba điểm ${turnLabel}, giữ điểm giữa trong ngăn xếp.`,
      remove: `Ba điểm ${turnLabel}, bỏ điểm giữa. Tiếp tục kiểm tra với đỉnh mới của ngăn xếp.`,
      add: `Thêm điểm đang xét vào ngăn xếp. Hiện có ${stack.length} điểm trên nửa bao này.`,
    };
    frames.push({
      title: `${side} · ${{ keep: 'Giữ điểm', remove: 'Loại điểm', add: 'Thêm điểm' }[action]}`,
      description: messages[action],
      paths: [{ points: stack, kind: 'main' }, ...(triple ? [{ points: triple, kind: 'guide' }] : [])],
      markers: [{ point, kind: 'active' }, ...(action === 'remove' ? [{ point: triple[1], kind: 'removed' }] : [])],
      detail: action === 'keep',
    });
  });
  frames.push(done(`Nối hai nửa để được bao lồi có ${hull.length} đỉnh.`,
    { paths: [{ points: hull, kind: 'main', close: hull.length > 2 }] }));
  return frames;
}

function circleOf([a, b, c]) {
  const bx = b[0] - a[0], by = b[1] - a[1];
  const cx = c[0] - a[0], cy = c[1] - a[1];
  const determinant = 2 * (bx * cy - by * cx);
  if (Math.abs(determinant) < 1e-10) return null;
  const b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const x = (cy * b2 - by * c2) / determinant;
  const y = (bx * c2 - cx * b2) / determinant;
  return { center: [a[0] + x, a[1] + y], radius: Math.hypot(x, y) };
}

function traceDelaunay(points, detailed) {
  const frames = [ready('Bowyer–Watson chèn lần lượt các điểm vào một tam giác bao phụ đặt ngoài đồ thị.')];
  if (hullOf(points).length < 3) {
    frames.push(done('Các điểm thẳng hàng nên không tạo được tam giác có diện tích.', {}));
    return frames;
  }

  const limit = 1e7;
  const vertices = [...points, [-limit, -limit], [limit, -limit], [50, limit]];
  const triangle = indices => {
    const coordinates = indices.flatMap(i => vertices[i]);
    return { indices, coordinates, orientation: orient2d(...coordinates) };
  };
  let triangles = [triangle([points.length, points.length + 1, points.length + 2])];
  const pathsOf = (items, kind) => items.filter(item => item.indices.every(i => i < points.length))
    .map(item => ({ points: item.indices.map(i => vertices[i]), close: true, kind }));

  points.forEach((point, index) => {
    const title = `Chèn điểm ${index + 1}/${points.length}`;
    const markers = [{ point, kind: 'active' }];
    const removed = [];
    for (const item of triangles) {
      const inside = incircle(...item.coordinates, ...point) * item.orientation < 0;
      if (inside) removed.push(item);
      if (detailed && item.indices.every(i => i < points.length)) {
        frames.push({ title: `${title} · Kiểm tra đường tròn`,
          description: inside ? 'Điểm mới nằm trong đường tròn ngoại tiếp. Đánh dấu bỏ tam giác.' : 'Điểm mới nằm ngoài hoặc trên đường tròn ngoại tiếp. Giữ tam giác.',
          paths: [...pathsOf(triangles, 'muted'), ...pathsOf([item], inside ? 'removed' : 'main')],
          circles: [circleOf(item.indices.map(i => vertices[i]))].filter(Boolean), markers, detail: true });
      }
    }

    const boundary = new Map();
    for (const { indices } of removed) {
      indices.forEach((a, i) => {
        const b = indices[(i + 1) % 3];
        const key = a < b ? `${a}:${b}` : `${b}:${a}`;
        if (boundary.has(key)) boundary.delete(key);
        else boundary.set(key, [a, b]);
      });
    }

    const removedSet = new Set(removed);
    const remaining = triangles.filter(item => !removedSet.has(item));
    const realBoundary = [...boundary.values()].filter(edge => edge.every(i => i < points.length));
    if (detailed && realBoundary.length) {
      frames.push({ title: `${title} · Mở vùng trống`,
        description: 'Bỏ các tam giác đã đánh dấu. Những cạnh chỉ xuất hiện một lần tạo thành biên vùng trống.',
        paths: [...pathsOf(remaining, 'muted'), ...pathsOf(removed, 'removed'),
          ...realBoundary.map(edge => ({ points: edge.map(i => vertices[i]), kind: 'guide' }))],
        markers, detail: true });
    }

    const added = [...boundary.values()].map(edge => triangle([...edge, index])).filter(item => item.orientation !== 0);
    triangles = [...remaining, ...added];
    const groupSize = points.length > 50 ? Math.ceil(points.length / 50) : 1;
    if ((index + 1) % groupSize && index + 1 < points.length) return;
    const visibleAdded = pathsOf(added, 'main');
    const visibleRemoved = pathsOf(removed, 'removed');
    frames.push({ title: groupSize > 1 ? `Đã chèn ${index + 1}/${points.length} điểm` : title,
      description: `Bỏ ${visibleRemoved.length} và dựng ${visibleAdded.length} tam giác nhìn thấy. Cạnh biên được nối với điểm mới.`,
      paths: [...pathsOf(remaining, 'muted'), ...visibleRemoved, ...visibleAdded], markers });
  });
  const paths = pathsOf(triangles, 'main');
  frames.push(done(`Bỏ các tam giác gắn với tam giác bao phụ. Lưới còn ${paths.length} tam giác.`, { paths }));
  return frames;
}

function traceDual(points) {
  const mesh = Delaunay.from(points);
  const diagram = mesh.voronoi(plotBounds);
  const collinear = hullOf(points).length < 3;
  const triangles = collinear ? [] : [...mesh.trianglePolygons()].map(triangle => ({
    points: triangle.slice(0, 3), kind: 'muted', close: true,
  }));
  const frames = [{ ...ready(collinear
    ? 'Các điểm thẳng hàng. Biên ô được dựng bằng các đường trung trực giữa các điểm liên tiếp.'
    : 'Dựng tâm ngoại tiếp của mỗi tam giác Delaunay để xác định các đỉnh Voronoi.'), paths: triangles }];
  const centers = [];
  const stepSize = points.length > 50 ? Math.ceil((triangles.length || points.length) / 45) : 1;
  triangles.forEach(({ points: vertices }, index) => {
    const circle = circleOf(vertices);
    if (!circle) return;
    centers.push({ point: circle.center, kind: 'active' });
    if ((index + 1) % stepSize && index + 1 < triangles.length) return;
    frames.push({ title: `Tâm ngoại tiếp ${centers.length}/${triangles.length}`,
      description: 'Tâm ngoại tiếp cách đều ba đỉnh của tam giác đang tô nổi và là một đỉnh của sơ đồ Voronoi.',
      paths: [...triangles, { points: vertices, kind: 'guide', close: true }],
      markers: [...centers], circles: [circle] });
  });
  const edges = [];
  let start;
  diagram.render({
    moveTo(x, y) { start = [x, y]; },
    lineTo(x, y) {
      const end = [x, y];
      edges.push({ points: [start, end], kind: 'main' });
      start = end;
    },
    rect() {},
  });
  edges.forEach((edge, index) => {
    if ((index + 1) % stepSize && index + 1 < edges.length) return;
    const reachesBoundary = edge.points.some(([x, y]) => plotBounds.some((bound, i) =>
      Math.abs((i % 2 ? y : x) - bound) < 1e-8));
    frames.push({ title: `Cạnh Voronoi ${index + 1}/${edges.length}`,
      description: collinear ? 'Hiện phần đường trung trực nằm trong khung nhìn.'
        : reachesBoundary ? 'Vẽ phần cạnh hoặc tia Voronoi nằm trong khung nhìn.'
          : 'Nối tâm ngoại tiếp của hai tam giác kề nhau qua cạnh Delaunay chung.',
      paths: [...triangles, ...edges.slice(0, index), { ...edge, kind: 'guide' }],
      markers: centers });
  });
  frames.push(done(`Đã dựng ${edges.length} đoạn Voronoi trong khung nhìn.`, { paths: edges }));
  return frames;
}

function traceClipping(points, siteIndex) {
  const [left, bottom, right, top] = plotBounds;
  let polygon = [[left, bottom], [right, bottom], [right, top], [left, top]];
  const site = points[siteIndex];
  const markers = [{ point: site, kind: 'active' }];
  const shape = () => ({ points: polygon, kind: 'main', close: true, fill: true });
  const frames = [{ ...ready(`Bắt đầu với toàn bộ khung nhìn làm ô của điểm P${siteIndex + 1}.`), paths: [shape()], markers }];
  points.forEach((neighbor, index) => {
    if (siteIndex === index) return;
    const previous = polygon;
    polygon = clipCell(polygon, site, neighbor);
    const mx = (site[0] + neighbor[0]) / 2, my = (site[1] + neighbor[1]) / 2;
    const dx = neighbor[0] - site[0], dy = neighbor[1] - site[1];
    const scale = 300 / Math.hypot(dx, dy);
    frames.push({ title: `So sánh với P${index + 1}`,
      description: `Cắt theo đường trung trực nét đứt và giữ phía gần P${siteIndex + 1} hơn. Ô hiện có ${polygon.length} đỉnh.`,
      paths: [{ points: previous, kind: 'muted', close: true }, shape(),
        { points: [[mx - dy * scale, my + dx * scale], [mx + dy * scale, my - dx * scale]], kind: 'guide' }],
      markers: [...markers, { point: neighbor, kind: 'removed' }] });
  });
  frames.push(done(`Giao của tất cả nửa mặt phẳng là ô Voronoi của P${siteIndex + 1}.`, { paths: [shape()], markers }));
  return frames;
}

export function buildTrace(points, algorithm, { detailed, siteIndex }) {
  switch (algorithm) {
    case '0': {
      const frames = traceHull(points).filter(frame => detailed || !frame.detail);
      const stride = points.length > 50 ? Math.ceil(frames.length / 80) : 1;
      return frames.filter((_, index) => index % stride === 0 || index === frames.length - 1);
    }
    case '1': return traceDelaunay(points, detailed);
    case '2': return traceDual(points);
    case '3': return traceClipping(points, siteIndex);
    default: throw new RangeError('Unknown algorithm');
  }
}
