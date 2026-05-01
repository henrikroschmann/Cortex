using DeadCodeSample.Events;
using DeadCodeSample.Infrastructure;
using DeadCodeSample.Platform;
using DeadCodeSample.ReviewService;

namespace DeadCodeSample.Domain;

public sealed class WorkItemService
{
    private readonly WorkItemStore store;
    private readonly EventPublisher publisher;
    private readonly WorkItemPolicy policy;
    private readonly IFeatureFlags featureFlags;
    private readonly ReviewRequestClient reviewClient;
    private readonly IDiagnosticsLogger logger;

    public WorkItemService(
        WorkItemStore store,
        EventPublisher publisher,
        WorkItemPolicy policy,
        IFeatureFlags featureFlags,
        ReviewRequestClient reviewClient,
        IDiagnosticsLogger logger)
    {
        this.store = store;
        this.publisher = publisher;
        this.policy = policy;
        this.featureFlags = featureFlags;
        this.reviewClient = reviewClient;
        this.logger = logger;
    }

    public WorkItem Create(string title, string owner, string correlationId)
    {
        policy.EnsureCanCreate(title, owner);

        var item = new WorkItem(Guid.NewGuid(), title, owner);
        store.Save(item);
        publisher.Publish(new WorkItemCreated(item.Id, item.Owner, item.UpdatedAt, correlationId));
        return item;
    }

    public WorkItem Complete(Guid id, string actor, string correlationId)
    {
        var item = store.Get(id);
        if (!policy.CanComplete(item, actor))
        {
            throw new InvalidOperationException("Actor cannot complete this work item.");
        }

        item.Complete(actor);
        store.Save(item);

        if (featureFlags.IsEnabled("new-completion-flow"))
        {
            publisher.Publish(new WorkItemCompleted(item.Id, actor, item.UpdatedAt, correlationId, LegacyCorrelationId: null));
        }

        if (featureFlags.IsEnabled("review-service-requests"))
        {
            logger.Info("review-service.request.sending", correlationId, ("workItemId", item.Id.ToString()));
            reviewClient.RequestReview(item.Id, item.Owner, correlationId);
        }

        if (featureFlags.IsEnabled("legacy-sync-enabled"))
        {
            logger.Info("legacy-sync.skipped", correlationId, ("reason", "flag-retained-for-rollback"));
        }

        return item;
    }
}
