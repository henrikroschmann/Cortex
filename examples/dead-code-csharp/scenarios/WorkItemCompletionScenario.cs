using DeadCodeSample.Api;
using DeadCodeSample.Contracts;
using DeadCodeSample.Domain;
using DeadCodeSample.Events;
using DeadCodeSample.Infrastructure;
using DeadCodeSample.Platform;
using DeadCodeSample.ReviewService;

namespace DeadCodeSample.Scenarios;

public static class WorkItemCompletionScenario
{
    public static WorkItemDto Run()
    {
        var logger = new ConsoleDiagnosticsLogger();
        var flags = new InMemoryFeatureFlags(new Dictionary<string, bool>
        {
            ["new-completion-flow"] = true,
            ["review-service-requests"] = true
        });
        var reviewInbox = new ReviewInbox();
        var controller = new WorkItemController(
            new WorkItemService(
                new WorkItemStore(),
                new EventPublisher(),
                new WorkItemPolicy(),
                flags,
                new ReviewRequestClient(new ReviewIntakeController(reviewInbox, logger), logger),
                logger),
            logger);

        var created = controller.Create(new CreateWorkItemRequest("Scenario item", "platform", "scenario-correlation", null, null));
        return controller.Complete(created.Id, "platform", "scenario-correlation");
    }
}
