namespace DeadCodeSample.Platform;

public interface IDiagnosticsLogger
{
    void Info(string eventName, string correlationId, params (string Key, string Value)[] properties);

    void Error(string eventName, string correlationId, Exception exception, params (string Key, string Value)[] properties);
}
