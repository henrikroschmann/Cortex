using DeadCodeSample.Platform;

namespace DeadCodeSample.ReviewService;

public sealed class ReviewRequestClient(ReviewIntakeController controller, IDiagnosticsLogger logger)
{
    private readonly ReviewIntakeController controller = controller;
    private readonly IDiagnosticsLogger logger = logger;

    public void RequestReview(Guid workItemId, string owner, string correlationId)
    {
        try
        {
            controller.PostReviewRequest(new ReviewRequest(
                workItemId,
                RequestedBy: owner,
                Reason: "sync-request",
                CorrelationId: correlationId));
        }
        catch (Exception ex)
        {
            logger.Error("review-service.request.failed", correlationId, ex, ("workItemId", workItemId.ToString()));
            throw;
        }
    }
}
