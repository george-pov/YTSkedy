using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Primitives;
using System.Buffers.Binary;
using YTSkedy.AzureFunctions.CalendarEvents;
using YTSkedy.Scheduling.Application.CalendarEvents;
using YTSkedy.Scheduling.Application.CalendarEvents.Thumbnails;
using YTSkedy.Scheduling.Application.Platforms;
using YTSkedy.Scheduling.Application.Platforms.Publications;
using YTSkedy.Scheduling.Domain.CalendarEvents;
using YTSkedy.Scheduling.Domain.Platforms;
using YTSkedy.Scheduling.TestSupport;
using YTSkedy.TestSupport;

namespace YTSkedy.AzureFunctions.Test.CalendarEvents;

public sealed class CalendarEventThumbnailsApiTests
{
    private const string CalendarEventId = SchedulingSampleIds.CalendarEventId;
    private static readonly DateTimeOffset Now =
        new(2026, 7, 6, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task UploadAsync_ThumbnailFile_ReturnsMetadata()
    {
        var events = new Mock<ICalendarEventReader>();
        events
            .Setup(reader => reader.GetByIdAsync(CalendarEventId, CancellationToken.None))
            .ReturnsAsync(CreateEvent());
        var publications = new Mock<IPlatformPublicationReader>();
        publications
            .Setup(reader => reader.HasAnyForEventAsync(
                CalendarEventId,
                CancellationToken.None))
            .ReturnsAsync(false);
        var thumbnails = new Mock<ICalendarEventThumbnailModifier>();
        thumbnails
            .Setup(modifier => modifier.SaveThumbnailAsync(
                CalendarEventId,
                It.IsAny<Thumbnail>(),
                CancellationToken.None))
            .Returns(Task.FromResult(CalendarEventChangeResult.Applied));
        var thumbnailStore = new Mock<IThumbnailStore>();
        thumbnailStore
            .Setup(store => store.SaveAsync(
                It.IsAny<string>(),
                It.IsAny<byte[]>(),
                "image/png",
                CancellationToken.None))
            .Returns(Task.CompletedTask);
        var api = new CalendarEventThumbnailsApi(
            new UploadThumbnailHandler(
                events.Object,
                new CalendarEventPublicationLock(publications.Object),
                thumbnails.Object,
                thumbnailStore.Object,
                new FixedTimeProvider(Now)),
            null!,
            null!);
        var request = RequestWithFile(
            "thumbnail",
            "stream.png",
            "image/png",
            Png(width: 1280, height: 720));
        var bodyLimit = new Mock<IHttpMaxRequestBodySizeFeature>();
        bodyLimit.SetupAllProperties();
        request.HttpContext.Features.Set(bodyLimit.Object);

        var result = await api.UploadAsync(
            request,
            CalendarEventId,
            CancellationToken.None);

        Assert.True(bodyLimit.Object.MaxRequestBodySize > ThumbnailValidator.MaxSizeBytes);
        var ok = Assert.IsType<OkObjectResult>(result);
        var response = Assert.IsType<ThumbnailResponse>(ok.Value);
        Assert.Equal("stream.png", response.FileName);
        Assert.Equal("image/png", response.ContentType);
        Assert.Equal(1280, response.Width);
        Assert.Equal(720, response.Height);
        Assert.Equal(Now, response.UpdatedUtc);
    }

    [Fact]
    public async Task UploadAsync_OversizedThumbnail_RejectsBeforeReadingContent()
    {
        var api = new CalendarEventThumbnailsApi(null!, null!, null!);
        var file = new FormFile(Stream.Null, 0, 50 * 1024 * 1024 + 1, "thumbnail", "stream.png");

        var result = await api.UploadAsync(RequestWithForm([file]), CalendarEventId, CancellationToken.None);

        var badRequest = Assert.IsType<BadRequestObjectResult>(result);
        Assert.Equal("Thumbnail file size must be 50 MiB or smaller.", badRequest.Value);
    }

    [Fact]
    public async Task UploadAsync_MissingThumbnailPart_ReturnsBadRequest()
    {
        var api = new CalendarEventThumbnailsApi(null!, null!, null!);

        var result = await api.UploadAsync(
            RequestWithForm([]),
            CalendarEventId,
            CancellationToken.None);

        var badRequest = Assert.IsType<BadRequestObjectResult>(result);
        Assert.Equal(
            "Multipart form-data file part 'thumbnail' is required.",
            badRequest.Value);
    }

    [Fact]
    public void ToUploadResult_Locked_ReturnsConflict()
    {
        var result = CalendarEventThumbnailsApi.ToUploadResult(
            UploadThumbnailResult.HasPlatformPublications,
            CalendarEventId);

        Assert.IsType<ConflictObjectResult>(result);
    }

    [Fact]
    public void ToUploadResult_ConcurrentChange_ReturnsConflict()
    {
        var result = CalendarEventThumbnailsApi.ToUploadResult(
            UploadThumbnailResult.Conflict,
            CalendarEventId);

        Assert.IsType<ConflictObjectResult>(result);
    }

    [Fact]
    public void ToUploadResult_Invalid_ReturnsBadRequest()
    {
        var result = CalendarEventThumbnailsApi.ToUploadResult(
            UploadThumbnailResult.Invalid(ThumbnailValidationError.TooLarge),
            CalendarEventId);

        var badRequest = Assert.IsType<BadRequestObjectResult>(result);
        Assert.Equal("Thumbnail file size must be 50 MiB or smaller.", badRequest.Value);
    }

    [Fact]
    public void ToGetResult_Found_ReturnsFileContent()
    {
        var result = CalendarEventThumbnailsApi.ToGetResult(
            GetThumbnailResult.Found(new ThumbnailContent([1, 2, 3], "image/png")),
            CalendarEventId);

        var file = Assert.IsType<FileContentResult>(result);
        Assert.Equal("image/png", file.ContentType);
        Assert.Equal([1, 2, 3], file.FileContents);
    }

    [Theory]
    [InlineData(GetThumbnailStatus.EventNotFound)]
    [InlineData(GetThumbnailStatus.ThumbnailNotFound)]
    public void ToGetResult_Missing_ReturnsNotFound(GetThumbnailStatus status)
    {
        var result = CalendarEventThumbnailsApi.ToGetResult(
            new GetThumbnailResult(status),
            CalendarEventId);

        Assert.IsType<NotFoundObjectResult>(result);
    }

    [Fact]
    public void ToDeleteResult_Deleted_ReturnsNoContent()
    {
        var result = CalendarEventThumbnailsApi.ToDeleteResult(
            DeleteThumbnailResult.Deleted,
            CalendarEventId);

        Assert.IsType<NoContentResult>(result);
    }

    [Fact]
    public void ToDeleteResult_Locked_ReturnsConflict()
    {
        var result = CalendarEventThumbnailsApi.ToDeleteResult(
            DeleteThumbnailResult.HasPlatformPublications,
            CalendarEventId);

        Assert.IsType<ConflictObjectResult>(result);
    }

    [Fact]
    public void ToDeleteResult_ConcurrentChange_ReturnsConflict()
    {
        var result = CalendarEventThumbnailsApi.ToDeleteResult(
            DeleteThumbnailResult.Conflict,
            CalendarEventId);

        Assert.IsType<ConflictObjectResult>(result);
    }

    private static HttpRequest RequestWithFile(
        string formName,
        string fileName,
        string contentType,
        byte[] content)
    {
        var file = new FormFile(
            new MemoryStream(content),
            0,
            content.Length,
            formName,
            fileName)
        {
            Headers = new HeaderDictionary(),
            ContentType = contentType
        };

        return RequestWithForm([file]);
    }

    private static HttpRequest RequestWithForm(IReadOnlyList<IFormFile> files)
    {
        var context = new DefaultHttpContext();
        context.Request.ContentType = "multipart/form-data; boundary=test";

        var formFiles = new FormFileCollection();
        foreach (var file in files)
        {
            formFiles.Add(file);
        }

        context.Features.Set<IFormFeature>(new FormFeature(new FormCollection(
            new Dictionary<string, StringValues>(),
            formFiles)));

        return context.Request;
    }

    private static CalendarEventView CreateEvent() =>
        SchedulingSamples.CalendarEvent(
            calendarEventId: CalendarEventId,
            scheduledStartUtc: new DateTimeOffset(2026, 7, 10, 10, 0, 0, TimeSpan.Zero),
            start: SchedulingSamples.ScheduledStart(
                new DateTime(2026, 7, 10, 10, 0, 0),
                "UTC"),
            text: SchedulingSamples.Text(title: "Stream", description: "Description"));

    private static byte[] Png(int width, int height)
    {
        var content = new byte[24];
        byte[] signature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
        signature.CopyTo(content, 0);
        "IHDR"u8.CopyTo(content.AsSpan(12, 4));
        BinaryPrimitives.WriteInt32BigEndian(content.AsSpan(16, 4), width);
        BinaryPrimitives.WriteInt32BigEndian(content.AsSpan(20, 4), height);

        return content;
    }

}
