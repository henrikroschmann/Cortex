namespace DeadCodeSample.Platform;

public interface IFeatureFlags
{
    bool IsEnabled(string flagName);
}

public sealed class InMemoryFeatureFlags : IFeatureFlags
{
    private readonly IReadOnlyDictionary<string, bool> flags;

    public InMemoryFeatureFlags(IReadOnlyDictionary<string, bool> flags)
    {
        this.flags = flags;
    }

    public bool IsEnabled(string flagName)
    {
        return flags.TryGetValue(flagName, out var enabled) && enabled;
    }
}
