using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Identity.Web.Resource;
using YTSkedy.AzureFunctions.CalendarEvents;
using YTSkedy.AzureFunctions.Http;
using YTSkedy.Scheduling.Application.Templates;

namespace YTSkedy.AzureFunctions.Templates;

public sealed class TemplateTokenValuesApi
{
    [Function("GetTemplateTokenValues")]
    [RequiredScope("CalendarEvents.Read")]
    public async Task<IActionResult> GetTemplateTokenValuesAsync(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "template-tokens/values")]
        HttpRequest request,
        CancellationToken cancellationToken)
    {
        var body = await HttpJsonBody.ReadRequiredAsync<TemplateTokenValuesRequest>(request, cancellationToken);
        if (body.Error is not null)
        {
            return body.Error;
        }

        var draft = body.Value!;
        if (draft.Texts is null)
        {
            return new BadRequestObjectResult("Draft texts are required.");
        }

        var texts = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var text in draft.Texts)
        {
            if (text?.Value is null || string.IsNullOrWhiteSpace(text.FieldKey) ||
                !texts.TryAdd(text.FieldKey, text.Value))
            {
                return new BadRequestObjectResult("Each text requires a unique field key and a value.");
            }
        }

        return new OkObjectResult(CalendarEventTokenValues.FromDraft(draft.Start?.Date, texts).Values);
    }
}
