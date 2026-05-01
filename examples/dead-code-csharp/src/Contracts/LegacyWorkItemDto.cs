namespace DeadCodeSample.Contracts;

public sealed record LegacyWorkItemDto(
    string LegacyId,
    string Title,
    string AssignedUser,
    string? LegacyComputerId);
