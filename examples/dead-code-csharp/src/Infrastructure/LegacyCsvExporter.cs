using DeadCodeSample.Contracts;

namespace DeadCodeSample.Infrastructure;

public sealed class LegacyCsvExporter
{
    public string Export(IEnumerable<LegacyWorkItemDto> items)
    {
        var rows = items.Select(item => string.Join(",", [
            item.LegacyId,
            item.Title,
            item.AssignedUser,
            item.LegacyComputerId ?? string.Empty
        ]));

        return string.Join(Environment.NewLine, rows);
    }
}
