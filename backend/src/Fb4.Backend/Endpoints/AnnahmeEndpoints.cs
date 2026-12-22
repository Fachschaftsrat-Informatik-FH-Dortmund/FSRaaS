using System.Text.Json;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Infrastructure.Annahme;
using Fb4.Backend.Infrastructure.Raumplan;
using Fb4.Backend.Infrastructure.Stundenplan;
using Microsoft.AspNetCore.Mvc;

namespace Fb4.Backend.Endpoints;

/// <summary>
/// Schreibpfade des Abrufdienstes (ADR 0022), nur mit <see cref="AnnahmeSchluessel"/>.
/// Der Rumpf wird bewusst erst im Handler gelesen, also nach der Autorisierung.
/// </summary>
public static class AnnahmeEndpoints
{
    /// <summary>Entspricht <c>client_max_body_size 10m</c> in nginx.</summary>
    public const long MaxBytes = 10 * 1024 * 1024;

    public static IEndpointRouteBuilder MapAnnahmeEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPut("/annahme/stundenplan", async (
            HttpRequest anfrage, StundenplanAnnahme annahme, CancellationToken ct) =>
        {
            await annahme.UebernehmenAsync(await LesenAsync<StundenplanUmschlag>(anfrage, ct), ct);
            return Results.NoContent();
        }).NurAbrufdienst();

        app.MapPut("/annahme/raumplan", async (
            HttpRequest anfrage, RaumplanAnnahme annahme, CancellationToken ct) =>
        {
            await annahme.UebernehmenAsync(await LesenAsync<RaumplanUmschlag>(anfrage, ct), ct);
            return Results.NoContent();
        }).NurAbrufdienst();

        return app;
    }

    static void NurAbrufdienst(this RouteHandlerBuilder endpunkt) => endpunkt
        .RequireAuthorization(AnnahmeSchluessel.Schema)
        .RequireRateLimiting(Ratenbegrenzung.Annahme)
        .WithMetadata(new RequestSizeLimitAttribute(MaxBytes))
        .WithTags("annahme");

    static async Task<T> LesenAsync<T>(HttpRequest anfrage, CancellationToken ct) where T : class
    {
        if (anfrage.ContentLength > MaxBytes) throw ZuGross();
        try
        {
            return await JsonSerializer.DeserializeAsync<T>(anfrage.Body, JsonSerializerOptions.Web, ct)
                ?? throw Unlesbar();
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException)
        {
            throw Unlesbar();
        }
        catch (BadHttpRequestException e) when (e.StatusCode == StatusCodes.Status413PayloadTooLarge)
        {
            // Ohne Content-Length (chunked) greift erst die Grenze von Kestrel.
            throw ZuGross();
        }
    }

    static ApiException Unlesbar() =>
        ApiException.BadRequest("lieferung_unlesbar", "Der Rumpf ist keine Lieferung nach dem Vertrag.");

    static ApiException ZuGross() =>
        new(StatusCodes.Status413PayloadTooLarge, "lieferung_zu_gross", "Die Lieferung ist größer als 10 MB.");
}
