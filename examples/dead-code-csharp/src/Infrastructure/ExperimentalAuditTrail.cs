namespace DeadCodeSample.Infrastructure;

public sealed class ExperimentalAuditTrail
{
    private const string FeatureFlag = "experimental-audit";

    public bool IsEnabled(IReadOnlyDictionary<string, bool> featureFlags)
    {
        return featureFlags.TryGetValue(FeatureFlag, out var enabled) && enabled;
    }

    public void RecordCompletion(Guid workItemId, string actor)
    {
        Console.WriteLine($"Audit {workItemId} completed by {actor}");
    }
}
