using NodaTime;
using NodaTime.TimeZones;

namespace YTSkedy.Scheduling.Domain.CalendarEvents;

public static class TimeZoneLookup
{
    public static bool TryFind(string? timeZoneId, out DateTimeZone timeZone)
    {
        timeZone = default!;
        if (string.IsNullOrWhiteSpace(timeZoneId))
        {
            return false;
        }

        if (DateTimeZoneProviders.Tzdb.GetZoneOrNull(timeZoneId) is { } zone)
        {
            timeZone = zone;
            return true;
        }

        // Preserve support for existing platform-specific IDs.
        if (TimeZoneInfo.TryFindSystemTimeZoneById(timeZoneId, out var systemZone))
        {
            timeZone = BclDateTimeZone.FromTimeZoneInfo(systemZone);
            return true;
        }

        return false;
    }
}
