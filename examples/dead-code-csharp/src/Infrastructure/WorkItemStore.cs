using DeadCodeSample.Domain;

namespace DeadCodeSample.Infrastructure;

public sealed class WorkItemStore
{
    private readonly Dictionary<Guid, WorkItem> items = [];

    public void Save(WorkItem item)
    {
        items[item.Id] = item;
    }

    public WorkItem Get(Guid id)
    {
        return items.TryGetValue(id, out var item)
            ? item
            : throw new KeyNotFoundException($"Work item {id} was not found.");
    }

    public WorkItem? FindByLegacyExternalId(string legacyExternalId)
    {
        _ = legacyExternalId;
        return null;
    }
}
