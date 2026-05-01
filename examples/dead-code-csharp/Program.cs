using DeadCodeSample.Api;
using DeadCodeSample.Contracts;
using DeadCodeSample.Domain;
using DeadCodeSample.Events;
using DeadCodeSample.Infrastructure;
using DeadCodeSample.Platform;
using DeadCodeSample.ReviewService;

var store = new WorkItemStore();
var publisher = new EventPublisher();
var policy = new WorkItemPolicy();
var logger = new ConsoleDiagnosticsLogger();
var featureFlags = new InMemoryFeatureFlags(new Dictionary<string, bool>
{
    ["new-completion-flow"] = true,
    ["review-service-requests"] = true,
    ["legacy-sync-enabled"] = false,
    ["experimental-audit"] = false
});
var reviewInbox = new ReviewInbox();
var reviewController = new ReviewIntakeController(reviewInbox, logger);
var reviewClient = new ReviewRequestClient(reviewController, logger);
var reviewProjection = new ReviewProjectionSubscriber(reviewInbox);
var service = new WorkItemService(store, publisher, policy, featureFlags, reviewClient, logger);
var controller = new WorkItemController(service, logger);

var created = controller.Create(new CreateWorkItemRequest(
    Title: "Calibrate Cortex sample",
    Owner: "platform",
    CorrelationId: "demo-correlation-001",
    LegacyOwnerId: null,
    DeprecatedPriority: null));

var completed = controller.Complete(created.Id, "platform", "demo-correlation-001");

foreach (var message in publisher.Published.OfType<WorkItemCompleted>())
{
    reviewProjection.Handle(message);
}

Console.WriteLine($"{completed.Id}:{completed.Status}");
