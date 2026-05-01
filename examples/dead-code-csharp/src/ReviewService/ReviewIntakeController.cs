using DeadCodeSample.Platform;

namespace DeadCodeSample.ReviewService;

public sealed class ReviewIntakeController(ReviewInbox inbox, IDiagnosticsLogger logger)
{
    private readonly ReviewInbox inbox = inbox;
    private readonly IDiagnosticsLogger logger = logger;

    public void PostReviewRequest(ReviewRequest request)
    {
        logger.Info("review-service.request.received", request.CorrelationId, ("workItemId", request.WorkItemId.ToString()));
        inbox.Add(request);
    }
}
