using Byte = unsigned char;
using Index = unsigned int;

namespace {
constexpr double edgeTolerance = 1e-8;
constexpr int channels = 4;

template<class T>
constexpr T min(T a, T b) { return a < b ? a : b; }

template<class T>
constexpr T max(T a, T b) { return a > b ? a : b; }

void samplePixel(const Byte* image, Byte* output, int width, int height,
                 int x, int pixel, double sourceY) {
    const double y = min(static_cast<double>(height - 1), max(0.0, sourceY));
    const int row = static_cast<int>(y);
    const double fraction = y - row;
    const int first = (row * width + x) * channels;
    const int second = (min(height - 1, row + 1) * width + x) * channels;
    for (int channel = 0; channel < channels; ++channel) {
        const double value = image[first + channel] * (1 - fraction) +
                             image[second + channel] * fraction;
        output[pixel * channels + channel] = static_cast<Byte>(__builtin_nearbyint(value));
    }
}
}

extern "C" int warp_page(const Byte* image, Byte* output, Byte* visited,
                         int width, int height, const double* target,
                         const double* sourceY, const Index* triangles, int indexCount) {
    int covered = 0;
    for (int i = 0; i < indexCount; i += 3) {
        const Index ai = triangles[i];
        const Index bi = triangles[i + 1];
        const Index ci = triangles[i + 2];
        const double ax = target[ai * 2], ay = target[ai * 2 + 1];
        const double bx = target[bi * 2], by = target[bi * 2 + 1];
        const double cx = target[ci * 2], cy = target[ci * 2 + 1];
        const double denominator = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (__builtin_fabs(denominator) < 1e-9) continue;
        const double sa = sourceY[ai], sb = sourceY[bi], sc = sourceY[ci];
        const int left = max(0, static_cast<int>(__builtin_floor(min(ax, min(bx, cx)))));
        const int right = min(width, static_cast<int>(__builtin_ceil(max(ax, max(bx, cx)))));
        const int top = max(0, static_cast<int>(__builtin_floor(min(ay, min(by, cy)))));
        const int bottom = min(height, static_cast<int>(__builtin_ceil(max(ay, max(by, cy)))));

        for (int y = top; y < bottom; ++y) {
            const double py = y + 0.5 - cy;
            for (int x = left; x < right; ++x) {
                const int pixel = y * width + x;
                if (visited[pixel]) continue;
                const double px = x + 0.5 - cx;
                const double a = ((by - cy) * px + (cx - bx) * py) / denominator;
                const double b = ((cy - ay) * px + (ax - cx) * py) / denominator;
                const double c = 1 - a - b;
                if (a < -edgeTolerance || b < -edgeTolerance || c < -edgeTolerance) continue;
                samplePixel(image, output, width, height, x, pixel, a * sa + b * sb + c * sc - 0.5);
                visited[pixel] = 1;
                ++covered;
            }
        }
    }
    return covered;
}
