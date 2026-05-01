namespace DeadCodeSample.Platform;

public sealed class ConsoleDiagnosticsLogger : IDiagnosticsLogger
{
    public void Info(string eventName, string correlationId, params (string Key, string Value)[] properties)
    {
        var values = string.Join(" ", properties.Select(item => $"{item.Key}={item.Value}"));
        Console.WriteLine($"info event={eventName} correlationId={correlationId} {values}".TrimEnd());
    }

    public void Error(string eventName, string correlationId, Exception exception, params (string Key, string Value)[] properties)
    {
        var values = string.Join(" ", properties.Select(item => $"{item.Key}={item.Value}"));
        Console.WriteLine($"error event={eventName} correlationId={correlationId} exception={exception.GetType().Name} {values}".TrimEnd());
    }
}
