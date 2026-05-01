using DeadCodeSample.Domain;

namespace DeadCodeSample.Contracts;

public sealed record WorkItemDto(
    Guid Id,
    string Title,
    string Owner,
    string Status,
    DateTimeOffset UpdatedAt)
{
    public static WorkItemDto From(WorkItem item)
    {
        return new WorkItemDto(
            item.Id,
            item.Title,
            item.Owner,
            item.Status.ToString(),
            item.UpdatedAt);
    }
}
