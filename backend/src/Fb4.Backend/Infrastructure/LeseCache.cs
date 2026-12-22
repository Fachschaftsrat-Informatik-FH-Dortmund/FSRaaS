using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Fb4.Backend.Endpoints;
using Fb4.Backend.Infrastructure.Auth;

namespace Fb4.Backend.Infrastructure;

/// <summary>Kennzeichnet einen Lese-Endpunkt, dessen Antworten einen ETag tragen.</summary>
/// <param name="StandIstAnfragezeit">
/// <c>standAlter.abgerufenAm</c> der Antwort ist der Zeitpunkt der Anfrage selbst.
/// Er bleibt dann beim ETag außer Betracht, sonst gäbe es nie eine 304.
/// </param>
/// <param name="NurBerechtigte">Die Antwort darf kein gemeinsamer Zwischenspeicher weitergeben.</param>
public sealed record LeseCacheMerkmal(bool StandIstAnfragezeit, bool NurBerechtigte = false);

/// <summary>
/// Gemeinsame Behandlung der kontofreien und der geschützten Lese-Endpunkte (Capability
/// <c>backend-and-api</c>, Requirements „HTTP-Cache-Header für zwischengespeicherte
/// Leseantworten" und „Ratenbegrenzung kontofreier Lesepfade").
/// </summary>
public static partial class LeseCache
{
    [GeneratedRegex("\"abgerufenAm\":\"[^\"]*\"")]
    private static partial Regex Anfragezeitpunkt();

    /// <summary>Macht einen GET kontofrei, ratenbegrenzt und mit ETag beantwortbar.</summary>
    public static RouteHandlerBuilder KontofreiLesen(this RouteHandlerBuilder endpunkt, bool standIstAnfragezeit = false) =>
        endpunkt
            .AllowAnonymous()
            .RequireRateLimiting(Ratenbegrenzung.KontofreiLesen)
            .WithMetadata(new LeseCacheMerkmal(standIstAnfragezeit));

    /// <summary>
    /// Wie <see cref="KontofreiLesen"/>, aber nur mit der Berechtigung
    /// „FB4-Angehörige" (ADR 0022). Die Ratenbegrenzung zählt bewusst weiter je
    /// Netzadresse: Ein Zähler je Konto hielte fest, wer abruft.
    /// </summary>
    public static RouteHandlerBuilder FuerBerechtigteLesen(this RouteHandlerBuilder endpunkt, bool standIstAnfragezeit = false) =>
        endpunkt
            .RequireAuthorization(AuthSetup.Fb4AngehoerigePolicy)
            .RequireRateLimiting(Ratenbegrenzung.KontofreiLesen)
            .WithMetadata(new LeseCacheMerkmal(standIstAnfragezeit, NurBerechtigte: true));

    /// <summary>
    /// Puffert die Antwort gekennzeichneter Endpunkte, setzt bei 200 <c>ETag</c> und
    /// <c>Cache-Control: no-cache</c> (immer nachfragen, bei geschützten Endpunkten
    /// zusätzlich <c>private</c>) und antwortet bei passendem
    /// <c>If-None-Match</c> mit 304 ohne Körper. Andere Status bleiben unverändert.
    /// </summary>
    public static IApplicationBuilder UseLeseCache(this IApplicationBuilder app) => app.Use(async (http, next) =>
    {
        if (http.GetEndpoint()?.Metadata.GetMetadata<LeseCacheMerkmal>() is not { } merkmal
            || !HttpMethods.IsGet(http.Request.Method))
        {
            await next(http);
            return;
        }

        var ziel = http.Response.Body;
        using var puffer = new MemoryStream();
        http.Response.Body = puffer;
        try
        {
            await next(http);
            await http.Response.BodyWriter.FlushAsync(http.RequestAborted);
        }
        finally
        {
            http.Response.Body = ziel;
        }

        if (http.Response.StatusCode == StatusCodes.Status200OK)
        {
            var etag = EtagVon(puffer.GetBuffer().AsSpan(0, (int)puffer.Length), merkmal.StandIstAnfragezeit);
            http.Response.Headers.ETag = etag;
            http.Response.Headers.CacheControl = merkmal.NurBerechtigte ? "private, no-cache" : "no-cache";

            if (ETag.Passt(http.Request.Headers.IfNoneMatch, etag.StartsWith("W/", StringComparison.Ordinal) ? etag[2..] : etag))
            {
                http.Response.StatusCode = StatusCodes.Status304NotModified;
                http.Response.ContentType = null;
                http.Response.ContentLength = null;
                return;
            }
            http.Response.ContentLength = puffer.Length;
        }

        puffer.Position = 0;
        await puffer.CopyToAsync(ziel, http.RequestAborted);
    });

    /// <summary>
    /// Starker ETag aus dem gesendeten Körper; bleibt der Anfragezeitpunkt außer
    /// Betracht, ist er schwach (gleicher Inhalt, nicht gleiche Bytes).
    /// </summary>
    static string EtagVon(ReadOnlySpan<byte> koerper, bool standIstAnfragezeit)
    {
        if (standIstAnfragezeit)
            koerper = Encoding.UTF8.GetBytes(Anfragezeitpunkt().Replace(Encoding.UTF8.GetString(koerper), ""));
        var hash = Convert.ToHexStringLower(SHA256.HashData(koerper).AsSpan(0, 16));
        return standIstAnfragezeit ? $"W/\"{hash}\"" : $"\"{hash}\"";
    }
}
