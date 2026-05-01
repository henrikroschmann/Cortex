namespace DeadCodeSample.ReviewService;

public sealed record ReviewRequest(
    Guid WorkItemId,
    string RequestedBy,
    string Reason,
    string CorrelationId);
