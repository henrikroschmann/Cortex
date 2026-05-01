namespace DeadCodeSample.Domain;

public sealed class WorkItem(Guid id, string title, string owner)
{
    public Guid Id { get; } = id;

    public string Title { get; } = title;

    public string Owner { get; } = owner;

    public WorkItemStatus Status { get; private set; } = WorkItemStatus.Open;

    public DateTimeOffset UpdatedAt { get; private set; } = DateTimeOffset.UtcNow;

    public void Complete(string actor)
    {
        if (!string.Equals(actor, Owner, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Only the owner can complete this work item.");
        }

        Status = WorkItemStatus.Completed;
        UpdatedAt = DateTimeOffset.UtcNow;
    }
}
