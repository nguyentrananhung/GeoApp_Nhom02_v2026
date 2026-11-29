using GeoApp.Core.Coordinates;

namespace GeoApp.Core.Hospitals;

/// <summary>
/// Thực thể bệnh viện với thông tin vị trí, chuyên khoa, dịch vụ, khả năng cấp cứu và trạng thái xác minh.
/// </summary>
public sealed class Hospital
{
    public required string Id { get; init; }
    public required string Name { get; set; }
    public required GeographicCoordinate Coordinate { get; set; }
    public string Address { get; set; } = "";
    public List<HospitalSpecialty> Specialties { get; init; } = [];
    public List<string> Services { get; init; } = [];
    public EmergencyCapability EmergencyCapability { get; set; } =
        new(null, null, VerificationStatus.Unverified);
    public string? OpeningHours { get; set; }
    public string? PhoneNumber { get; set; }
    public string DataSource { get; set; } = "OpenStreetMap";
    public VerificationStatus VerificationStatus { get; set; } = VerificationStatus.Unverified;

    public HospitalSpecialty? FindSpecialty(string specialtyId) =>
        Specialties.FirstOrDefault(s => string.Equals(s.SpecialtyId, specialtyId, StringComparison.OrdinalIgnoreCase));
}

public sealed record MedicalRequirementQuery(
    IReadOnlyList<string> RequiredSpecialtyIds,
    IReadOnlyList<string> PreferredSpecialtyIds,
    IReadOnlyList<string> RequiredServiceNames,
    bool RequireEmergencyCapability,
    SpecialtyFilterMode FilterMode = SpecialtyFilterMode.And,
    bool IncludeUnverifiedInEmergencyFallback = false);

public sealed record HospitalMatchResult(
    Hospital Hospital,
    bool IsEligible,
    IReadOnlyList<string> MatchedRequiredSpecialties,
    IReadOnlyList<string> MatchedPreferredSpecialties,
    IReadOnlyList<string> UnverifiedSpecialties,
    IReadOnlyList<string> MissingRequiredSpecialties,
    bool EmergencyVerified,
    bool EmergencyUnverified,
    int RelevanceScore);
