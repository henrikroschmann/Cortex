namespace DeadCodeSample.Domain;

public sealed class WorkItemPolicy
{
    public void EnsureCanCreate(string title, string owner)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            throw new ArgumentException("Title is required.", nameof(title));
        }

        if (string.IsNullOrWhiteSpace(owner))
        {
            throw new ArgumentException("Owner is required.", nameof(owner));
        }
    }

    public bool CanComplete(WorkItem item, string actor)
    {
        return string.Equals(item.Owner, actor, StringComparison.OrdinalIgnoreCase);
    }
}
