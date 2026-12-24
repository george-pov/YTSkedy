using NodaTime;
using YTSkedy.Scheduling.Domain.CalendarEvents;

namespace YTSkedy.Scheduling.Application.CalendarEvents.Starts;

public static class ScheduledStartConverter
{
    public static ScheduledStartConversion Convert(ScheduledStart start)
    {
        ArgumentNullException.ThrowIfNull(start);

        if (string.IsNullOrWhiteSpace(start.TimeZoneId))
        {
            throw new InvalidScheduledStartException(
                "Start local date-time and time zone id are required.");
        }

        if (!TimeZoneLookup.TryFind(start.TimeZoneId, out var timeZone))
        {
            throw new InvalidScheduledStartException(
                "Time zone id is not recognized.");
        }

        var mapping = timeZone.MapLocal(LocalDateTime.FromDateTime(start.LocalDateTime));
        if (mapping.Count == 0)
        {
            throw new InvalidScheduledStartException(
                "Scheduled start time does not exist in the specified time zone.");
        }

        if (mapping.Count == 2)
        {
            throw new InvalidScheduledStartException(
                "Scheduled start time is ambiguous in the specified time zone.");
        }

        return new ScheduledStartConversion(mapping.Single().ToInstant().ToDateTimeOffset());
    }
}
