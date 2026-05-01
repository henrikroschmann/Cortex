namespace DeadCodeSample.Events;

public sealed record WorkItemCreated(
    Guid WorkItemId,
    string Owner,
    DateTimeOffset CreatedAt,
    string CorrelationId);
