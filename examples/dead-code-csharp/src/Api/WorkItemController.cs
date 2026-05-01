using DeadCodeSample.Contracts;
using DeadCodeSample.Domain;
using DeadCodeSample.Platform;

namespace DeadCodeSample.Api;

public sealed class WorkItemController(WorkItemService service, IDiagnosticsLogger logger)
{
    private readonly WorkItemService service = service;
    private readonly IDiagnosticsLogger logger = logger;

    public WorkItemDto Create(CreateWorkItemRequest request)
    {
        logger.Info("work-item.create.requested", request.CorrelationId, ("owner", request.Owner));
        var item = service.Create(request.Title, request.Owner, request.CorrelationId);
        logger.Info("work-item.create.completed", request.CorrelationId, ("workItemId", item.Id.ToString()));
        return WorkItemDto.From(item);
    }

    public WorkItemDto Complete(Guid id, string actor, string correlationId)
    {
        logger.Info("work-item.complete.requested", correlationId, ("workItemId", id.ToString()));
        var item = service.Complete(id, actor, correlationId);
        return WorkItemDto.From(item);
    }
}
