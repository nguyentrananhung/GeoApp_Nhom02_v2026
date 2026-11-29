using Byte = unsigned char;
using Index = unsigned int;

namespace {
constexpr double edgeTolerance = 1e-8;
constexpr int rgba = 4;
constexpr int rgb = 3;

template<class T>
constexpr T min(T a, T b) { return a < b ? a : b; }

template<class T>
constexpr T max(T a, T b) { return a > b ? a : b; }

struct Point {
    double x;
    double y;
};

double cross(Point a, Point b, double x, double y) {
    return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
}

Point readPoint(const double* coordinates, Index index) {
    return {coordinates[index * 2], coordinates[index * 2 + 1]};
}
}

extern "C" int color_mosaic(const Byte* pixels, Byte* visited, int width, int height,
                            const double* points, const Index* triangles, int indexCount,
                            Byte* colors, double* errorOut) {
    int covered = 0;
    double error = 0;
    for (int i = 0; i < indexCount; i += 3) {
        const Point a = readPoint(points, triangles[i]);
        const Point b = readPoint(points, triangles[i + 1]);
        const Point c = readPoint(points, triangles[i + 2]);
        const double turn = cross(a, b, c.x, c.y);
        const int direction = (turn > 0) - (turn < 0);
        const int left = max(0, static_cast<int>(__builtin_floor(min(a.x, min(b.x, c.x)))));
        const int right = min(width - 1, static_cast<int>(__builtin_floor(max(a.x, max(b.x, c.x)))));
        const int top = max(0, static_cast<int>(__builtin_floor(min(a.y, min(b.y, c.y)))));
        const int bottom = min(height - 1, static_cast<int>(__builtin_floor(max(a.y, max(b.y, c.y)))));
        int count = 0;
        double red = 0, green = 0, blue = 0, squared = 0;

        for (int y = top; y <= bottom; ++y) {
            const double py = y + 0.5;
            for (int x = left; x <= right; ++x) {
                const int pixel = y * width + x;
                if (visited[pixel]) continue;
                const double px = x + 0.5;
                if (direction * cross(a, b, px, py) < -edgeTolerance ||
                    direction * cross(b, c, px, py) < -edgeTolerance ||
                    direction * cross(c, a, px, py) < -edgeTolerance) continue;
                const int at = pixel * rgba;
                const int r = pixels[at], g = pixels[at + 1], v = pixels[at + 2];
                visited[pixel] = 1;
                red += r;
                green += g;
                blue += v;
                squared += r * r + g * g + v * v;
                ++count;
            }
        }

        if (count == 0) {
            const int x = min(width - 1, static_cast<int>(__builtin_floor((a.x + b.x + c.x) / 3)));
            const int y = min(height - 1, static_cast<int>(__builtin_floor((a.y + b.y + c.y) / 3)));
            const int at = (y * width + x) * rgba;
            for (int channel = 0; channel < rgb; ++channel) colors[i + channel] = pixels[at + channel];
            continue;
        }

        const double r = __builtin_floor(red / count + 0.5);
        const double g = __builtin_floor(green / count + 0.5);
        const double v = __builtin_floor(blue / count + 0.5);
        colors[i] = static_cast<Byte>(r);
        colors[i + 1] = static_cast<Byte>(g);
        colors[i + 2] = static_cast<Byte>(v);
        covered += count;
        error += squared - 2 * (r * red + g * green + v * blue) + count * (r * r + g * g + v * v);
    }
    *errorOut = error;
    return covered;
}
