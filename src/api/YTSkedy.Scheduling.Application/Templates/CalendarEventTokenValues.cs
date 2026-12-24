using System.Globalization;
using YTSkedy.Scheduling.Domain.CalendarEvents;

namespace YTSkedy.Scheduling.Application.Templates;

/// <summary>
/// Builds template token values for saved calendar events and unsaved drafts.
/// </summary>
public sealed class CalendarEventTokenValues
{
    private static readonly CultureInfo EnglishCulture = CultureInfo.GetCultureInfo("en-US");
    private static readonly CultureInfo RussianCulture = CultureInfo.GetCultureInfo("ru-RU");
    private static readonly CultureInfo FrenchCulture = CultureInfo.GetCultureInfo("fr-FR");

    private CalendarEventTokenValues(IReadOnlyDictionary<string, string> values)
    {
        Values = values;
    }

    public IReadOnlyDictionary<string, string> Values { get; }

    public static CalendarEventTokenValues From(CalendarEventView calendarEvent)
    {
        ArgumentNullException.ThrowIfNull(calendarEvent);

        return FromDraft(
            DateOnly.FromDateTime(calendarEvent.Start.LocalDateTime),
            calendarEvent.Text.Fields.ToDictionary(
                field => field.FieldKey,
                field => calendarEvent.Text.ValueFor(field.FieldKey) ?? string.Empty,
                StringComparer.Ordinal));
    }

    public static CalendarEventTokenValues FromDraft(
        DateOnly? localDate,
        IReadOnlyDictionary<string, string> texts)
    {
        var values = new Dictionary<string, string>(texts, StringComparer.Ordinal);
        if (localDate.HasValue)
        {
            AddDateValues(values, localDate.Value);
        }

        return new CalendarEventTokenValues(values);
    }

    private static void AddDateValues(Dictionary<string, string> values, DateOnly localDate)
    {
        values["longDateEn"] = localDate.ToString("MMMM d, yyyy", EnglishCulture);
        values["shortDateEn"] = localDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        values["longDateRu"] = localDate.ToString("d MMMM yyyy", RussianCulture);
        values["shortDateRu"] = localDate.ToString("dd.MM.yyyy", CultureInfo.InvariantCulture);
        values["longDateFr"] = localDate.ToString("d MMMM yyyy", FrenchCulture);
        values["shortDateFr"] = localDate.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
    }
}
