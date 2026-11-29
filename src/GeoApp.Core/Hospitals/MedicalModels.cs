namespace GeoApp.Core.Hospitals;

public enum SpecialtyCategory
{
    Emergency,
    CardiologyAndNeurology,
    Other
}

public enum VerificationStatus
{
    Verified,
    Unverified,
    UserProvided
}

public enum SpecialtyFilterMode
{
    And,
    Or
}

/// <summary>
/// Chuyên khoa y tế trong danh mục có thể mở rộng.
/// </summary>
public sealed record MedicalSpecialty(
    string Id,
    string Name,
    SpecialtyCategory Category,
    string Description = "");

/// <summary>
/// Dịch vụ y tế chuyên sâu gắn với một chuyên khoa.
/// </summary>
public sealed record MedicalService(
    string Id,
    string Name,
    string SpecialtyId,
    string Description = "");

/// <summary>
/// Khả năng tiếp nhận cấp cứu của bệnh viện (tách biệt với danh sách chuyên khoa).
/// </summary>
public sealed record EmergencyCapability(
    bool? HasEmergencyRoom,
    bool? Supports24x7,
    VerificationStatus VerificationStatus,
    string Notes = "");

/// <summary>
/// Thông tin chuyên khoa của một bệnh viện, phân biệt rõ có chuyên khoa,
/// có dịch vụ chuyên sâu, có khả năng cấp cứu và trạng thái xác minh.
/// </summary>
public sealed record HospitalSpecialty(
    string SpecialtyId,
    bool? HasSpecializedService = null,
    bool? HasEmergencyCapability = null,
    VerificationStatus VerificationStatus = VerificationStatus.Unverified,
    string SourceNote = "");
