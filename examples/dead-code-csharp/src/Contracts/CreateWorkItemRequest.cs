namespace DeadCodeSample.Contracts;

public sealed record CreateWorkItemRequest(
    string Title,
    string Owner,
    string CorrelationId,
    string? LegacyOwnerId,
    int? DeprecatedPriority);
