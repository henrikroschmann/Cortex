namespace DeadCodeSample.Events;

public sealed record WorkItemCompleted(
    Guid WorkItemId,
    string CompletedBy,
    DateTimeOffset CompletedAt,
    string CorrelationId,
    string? LegacyCorrelationId);
