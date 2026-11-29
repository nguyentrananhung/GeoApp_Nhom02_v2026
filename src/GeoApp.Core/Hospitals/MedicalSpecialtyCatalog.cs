namespace GeoApp.Core.Hospitals;

/// <summary>
/// Danh mục chuyên khoa y tế chuẩn, có thể mở rộng động.
/// </summary>
public static class MedicalSpecialtyCatalog
{
    private static readonly List<MedicalSpecialty> _specialties =
    [
        // Cấp cứu
        new("emergency_general", "Cấp cứu đa khoa", SpecialtyCategory.Emergency),
        new("emergency_trauma", "Cấp cứu chấn thương", SpecialtyCategory.Emergency),
        new("emergency_cardiac", "Cấp cứu tim mạch", SpecialtyCategory.Emergency),
        new("emergency_neuro", "Cấp cứu thần kinh", SpecialtyCategory.Emergency),
        new("emergency_obgyn", "Cấp cứu sản khoa", SpecialtyCategory.Emergency),
        new("emergency_pediatric", "Cấp cứu nhi khoa", SpecialtyCategory.Emergency),
        new("burn_care", "Điều trị bỏng", SpecialtyCategory.Emergency),

        // Tim mạch và thần kinh
        new("cardiology", "Tim mạch", SpecialtyCategory.CardiologyAndNeurology),
        new("interventional_cardiology", "Can thiệp tim mạch", SpecialtyCategory.CardiologyAndNeurology),
        new("neurology", "Thần kinh", SpecialtyCategory.CardiologyAndNeurology),
        new("stroke", "Đột quỵ", SpecialtyCategory.CardiologyAndNeurology),

        // Các chuyên khoa khác
        new("pediatrics", "Nhi khoa", SpecialtyCategory.Other),
        new("obgyn", "Sản phụ khoa", SpecialtyCategory.Other),
        new("orthopedics", "Chấn thương chỉnh hình", SpecialtyCategory.Other),
        new("ophthalmology", "Mắt", SpecialtyCategory.Other),
        new("ent", "Tai Mũi Họng", SpecialtyCategory.Other),
        new("oncology", "Ung bướu", SpecialtyCategory.Other),
        new("nephrology_dialysis", "Thận – Lọc máu", SpecialtyCategory.Other),
        new("dermatology", "Da liễu", SpecialtyCategory.Other),
        new("gastroenterology", "Tiêu hóa", SpecialtyCategory.Other),
        new("respiratory", "Hô hấp", SpecialtyCategory.Other),
        new("psychiatry", "Tâm thần", SpecialtyCategory.Other),
        new("rehabilitation", "Phục hồi chức năng", SpecialtyCategory.Other)
    ];

    public static IReadOnlyList<MedicalSpecialty> All => _specialties;

    public static MedicalSpecialty? FindById(string id) =>
        _specialties.FirstOrDefault(s => string.Equals(s.Id, id, StringComparison.OrdinalIgnoreCase));

    public static string GetDisplayName(string id) =>
        FindById(id)?.Name ?? id;

    public static string CategoryLabel(SpecialtyCategory category) => category switch
    {
        SpecialtyCategory.Emergency => "Cấp cứu",
        SpecialtyCategory.CardiologyAndNeurology => "Tim mạch và thần kinh",
        _ => "Các chuyên khoa khác"
    };

    public static string VerificationLabel(VerificationStatus status) => status switch
    {
        VerificationStatus.Verified => "Đã xác minh",
        VerificationStatus.UserProvided => "Người dùng bổ sung",
        _ => "Chưa xác minh"
    };
}
