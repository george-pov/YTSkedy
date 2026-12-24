using YTSkedy.AzureFunctions.CalendarEvents;

namespace YTSkedy.AzureFunctions.Templates;

internal sealed record TemplateTokenValuesRequest(
    DraftStart? Start,
    IReadOnlyList<EventTextRequest>? Texts);

internal sealed record DraftStart(DateOnly? Date, string? Time, string? TimeZoneId);
