using YTSkedy.Scheduling.Application.Platforms;
using YTSkedy.Scheduling.Domain.Platforms;

namespace YTSkedy.Scheduling.Application.Test;

public class DuplicatePlatformTests
{
    [Theory]
    [InlineData(PlatformType.YouTube)]
    [InlineData(PlatformType.WordPress)]
    public void Duplicate_PreservesProviderSettingsAndTemplates(PlatformType type)
    {
        var source = ApplicationTestData.Platform(name: "Main", type: type);

        var copy = CreatePlatformCommand.Duplicate(source, [source]);

        Assert.Equal("Main - Copy", copy.Name);
        Assert.Null(copy.ReferenceKey);
        Assert.Equal(type, copy.Type);
        Assert.Same(source.PublishSettings, copy.PublishSettings);
        Assert.Same(source.PublishingContent, copy.PublishingContent);
    }

    [Theory]
    [InlineData("Main - Copy", "Main - Copy (2)")]
    [InlineData("Main - Copy (2)", "Main - Copy (3)")]
    [InlineData("Main - Copy (9)", "Main - Copy (10)")]
    public void Duplicate_IncrementsExistingSuffix(string name, string expected)
    {
        var source = ApplicationTestData.Platform(name: name);
        Assert.Equal(expected, CreatePlatformCommand.Duplicate(source, [source]).Name);
    }

    [Fact]
    public void Duplicate_FitsLimitsAndSkipsTakenNamesAndKeysAcrossProviders()
    {
        var source = ApplicationTestData.Platform(name: new string('A', 50), referenceKey: "abcdefghijklmno");
        var other = ApplicationTestData.Platform("other", new string('a', 43) + " - Copy",
            "ABCDEFGHIJ-COPY", PlatformType.WordPress);

        var copy = CreatePlatformCommand.Duplicate(source, [source, other]);

        Assert.Equal(new string('A', 39) + " - Copy (2)", copy.Name);
        Assert.Equal("abcdefghi-copy2", copy.ReferenceKey);
    }
}
