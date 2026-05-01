namespace DeadCodeSample.Events;

public sealed class EventPublisher
{
    private readonly List<object> published = [];

    public IReadOnlyList<object> Published => published;

    public void Publish(object message)
    {
        published.Add(message);
    }
}
