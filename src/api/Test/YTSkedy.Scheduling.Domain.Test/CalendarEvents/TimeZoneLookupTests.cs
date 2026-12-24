using YTSkedy.Scheduling.Domain.CalendarEvents;

namespace YTSkedy.Scheduling.Domain.Test.CalendarEvents;

public sealed class TimeZoneLookupTests
{
    [Theory]
    [InlineData("America/Vancouver")]
    [InlineData("Eastern Standard Time")]
    public void TryFind_RecognizedTimeZone_ReturnsTimeZone(string id)
    {
        var found = TimeZoneLookup.TryFind(id, out var timeZone);

        Assert.True(found);
        Assert.NotNull(timeZone);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Unknown/Zone")]
    public void TryFind_InvalidValue_ReturnsFalse(string? value) =>
        Assert.False(TimeZoneLookup.TryFind(value, out _));
}
