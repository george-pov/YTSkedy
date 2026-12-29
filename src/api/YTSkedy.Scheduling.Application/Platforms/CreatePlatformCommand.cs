using System.Text.RegularExpressions;
using YTSkedy.Scheduling.Domain.Platforms;

namespace YTSkedy.Scheduling.Application.Platforms;

public sealed record CreatePlatformCommand(
    string Name,
    PlatformType Type,
    PublishSettings PublishSettings,
    PublishingContent PublishingContent,
    string? ReferenceKey = null)
{
    public static CreatePlatformCommand Duplicate(PlatformView source, IReadOnlyList<PlatformView> platforms)
    {
        var name = NextCopy(source.Name, platforms.Select(p => p.Name), Platform.MaxNameLength,
            @" - Copy(?: \(([0-9]+)\))?$", n => n == 1 ? " - Copy" : $" - Copy ({n})");
        var key = source.ReferenceKey is null ? null : NextCopy(
            source.ReferenceKey, platforms.Select(p => p.ReferenceKey), Platform.MaxReferenceKeyLength,
            @"-copy([0-9]*)$", n => n == 1 ? "-copy" : $"-copy{n}");

        return new(name, source.Type, source.PublishSettings, source.PublishingContent, key);
    }

    private static string NextCopy(
        string value, IEnumerable<string?> existing, int limit, string pattern, Func<int, string> suffix)
    {
        var taken = existing.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var match = Regex.Match(value, pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        var stem = match.Success ? value[..match.Index] : value;
        var number = NextNumber(match);

        while (true)
        {
            var candidate = AppendSuffix(stem, suffix(number++), limit);
            if (!taken.Contains(candidate))
            {
                return candidate;
            }
        }
    }

    private static int NextNumber(Match match)
    {
        if (!match.Success)
        {
            return 1;
        }

        return int.TryParse(match.Groups[1].Value, out var previous) && previous is > 1 and < int.MaxValue
            ? previous + 1
            : 2;
    }

    private static string AppendSuffix(string stem, string suffix, int limit)
    {
        var length = Math.Min(stem.Length, limit - suffix.Length);
        if (length > 0 && char.IsHighSurrogate(stem[length - 1]))
        {
            length--;
        }

        return stem[..length].TrimEnd() + suffix;
    }
}
