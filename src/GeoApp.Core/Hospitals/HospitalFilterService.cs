namespace GeoApp.Core.Hospitals;

/// <summary>
/// Dịch vụ lọc bệnh viện theo chuyên khoa, dịch vụ và khả năng cấp cứu (tách biệt khỏi UI).
/// </summary>
public static class HospitalFilterService
{
    public static IReadOnlyList<HospitalMatchResult> Filter(
        IEnumerable<Hospital> hospitals,
        MedicalRequirementQuery query)
    {
        ArgumentNullException.ThrowIfNull(hospitals);
        ArgumentNullException.ThrowIfNull(query);

        var results = new List<HospitalMatchResult>();
        foreach (var hospital in hospitals)
        {
            var match = Evaluate(hospital, query);
            if (match.IsEligible)
                results.Add(match);
        }

        return results
            .OrderByDescending(r => r.RelevanceScore)
            .ThenBy(r => r.UnverifiedSpecialties.Count)
            .ToList();
    }

    public static HospitalMatchResult Evaluate(Hospital hospital, MedicalRequirementQuery query)
    {
        ArgumentNullException.ThrowIfNull(hospital);
        ArgumentNullException.ThrowIfNull(query);

        var matchedReq = new List<string>();
        var unverified = new List<string>();
        var missingReq = new List<string>();

        foreach (var specId in query.RequiredSpecialtyIds)
        {
            var hs = hospital.FindSpecialty(specId);
            if (hs is not null)
            {
                if (hs.VerificationStatus == VerificationStatus.Unverified)
                    unverified.Add(specId);

                // Nếu người dùng yêu cầu cấp cứu, không tự suy luận có chuyên khoa => có cấp cứu chuyên khoa đó
                if (query.RequireEmergencyCapability && hs.HasEmergencyCapability == false)
                    missingReq.Add(specId);
                else
                    matchedReq.Add(specId);
            }
            else
            {
                missingReq.Add(specId);
            }
        }

        var matchedPref = new List<string>();
        foreach (var specId in query.PreferredSpecialtyIds)
        {
            var hs = hospital.FindSpecialty(specId);
            if (hs is not null)
            {
                matchedPref.Add(specId);
                if (hs.VerificationStatus == VerificationStatus.Unverified && !unverified.Contains(specId))
                    unverified.Add(specId);
            }
        }

        bool servicesSatisfied = query.RequiredServiceNames.All(reqSvc =>
            hospital.Services.Any(s => s.Contains(reqSvc, StringComparison.OrdinalIgnoreCase)));

        bool emergencyVerified = hospital.EmergencyCapability.HasEmergencyRoom == true &&
                                 hospital.EmergencyCapability.VerificationStatus != VerificationStatus.Unverified;
        bool emergencyExplicitlyFalse = hospital.EmergencyCapability.HasEmergencyRoom == false;
        bool emergencyUnverified = hospital.EmergencyCapability.HasEmergencyRoom is null ||
                                   hospital.EmergencyCapability.VerificationStatus == VerificationStatus.Unverified;

        bool emergencySatisfied = !query.RequireEmergencyCapability
            || emergencyVerified
            || (query.IncludeUnverifiedInEmergencyFallback && !emergencyExplicitlyFalse);

        bool specialtySatisfied = query.RequiredSpecialtyIds.Count == 0
            || (query.FilterMode == SpecialtyFilterMode.And
                ? missingReq.Count == 0
                : matchedReq.Count > 0);

        bool isEligible = specialtySatisfied && servicesSatisfied && emergencySatisfied;

        int score = matchedReq.Count * 10 + matchedPref.Count * 3 + (emergencyVerified ? 5 : 0) - unverified.Count;

        return new HospitalMatchResult(
            hospital,
            isEligible,
            matchedReq,
            matchedPref,
            unverified,
            missingReq,
            emergencyVerified,
            emergencyUnverified,
            score);
    }
}
