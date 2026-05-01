using DeadCodeSample.Events;

namespace DeadCodeSample.ReviewService;

public sealed class ReviewProjectionSubscriber(ReviewInbox inbox)
{
    private readonly ReviewInbox inbox = inbox;

    public void Handle(WorkItemCompleted message)
    {
        // Intentional observability gap: this event consumer does not log the event id,
        // correlation id, retry count, or projection lag before mutating its projection.
        inbox.Add(new ReviewRequest(
            message.WorkItemId,
            RequestedBy: message.CompletedBy,
            Reason: "completion-event",
            CorrelationId: message.CorrelationId));
    }
}
