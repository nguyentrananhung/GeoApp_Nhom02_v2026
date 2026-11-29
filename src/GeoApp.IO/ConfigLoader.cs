using System.Text.Json;
using GeoApp.Core.Exceptions;
using GeoApp.Core.Models;

namespace GeoApp.IO;

/// <summary>Nạp cấu hình thí nghiệm từ file JSON (schema chung, không hard-code tham số).</summary>
public static class ConfigLoader
{
    private static readonly JsonSerializerOptions Options = new() { PropertyNameCaseInsensitive = true };

    public static ExperimentConfig Load(string path)
    {
        if (!File.Exists(path))
            throw new InvalidInputException($"Không tìm thấy file cấu hình: {path}");

        try
        {
            var config = JsonSerializer.Deserialize<ExperimentConfig>(File.ReadAllText(path), Options);
            if (config is null)
                throw new InvalidInputException($"File cấu hình rỗng: {path}");
            if (config.PointCount < 3)
                throw new InvalidInputException($"PointCount={config.PointCount} < 3 trong {path}.");
            return config;
        }
        catch (JsonException ex)
        {
            throw new InvalidInputException($"JSON không hợp lệ trong {path}: {ex.Message}");
        }
    }
}
