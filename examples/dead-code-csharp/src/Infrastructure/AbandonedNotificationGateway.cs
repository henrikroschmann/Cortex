namespace DeadCodeSample.Infrastructure;

public sealed class AbandonedNotificationGateway
{
    public void SendLegacyNotification(Guid workItemId, string owner)
    {
        Console.WriteLine($"Legacy notification for {workItemId} -> {owner}");
    }
}
