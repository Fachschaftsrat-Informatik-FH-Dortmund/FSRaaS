using System.Text.RegularExpressions;

namespace Fb4.Backend.Infrastructure;

/// <summary>
/// Requirement „Protokollierung der Client-Version" (Capability <c>backend-and-api</c>):
/// je Aufruf unter <c>/v1</c> eine Zeile mit Methode, Routenmuster, Status und
/// Client-Version. Keine Adresse, keine Pfad- oder Abfragewerte, kein Konto.
/// </summary>
public static partial class ClientVersionProtokoll
{
    public const string Kopf = "X-Client-Version";
    const int MaxLaenge = 40;

    [GeneratedRegex(@"^(android|ios|web)/(unbekannt|[0-9]+(\.[0-9]+){0,3}(-[0-9A-Za-z.]+)?(\+[0-9]+)?)\z")]
    private static partial Regex Muster();

    /// <summary>Der Kopf ist fremde Eingabe: Nur das erwartete Format gelangt ins Protokoll.</summary>
    static string Lesen(string kopf) =>
        kopf.Length == 0 ? "unbekannt"
        : kopf.Length <= MaxLaenge && Muster().IsMatch(kopf) ? kopf
        : "ungültig";

    public static IApplicationBuilder UseClientVersionProtokoll(this IApplicationBuilder app)
    {
        var log = app.ApplicationServices.GetRequiredService<ILoggerFactory>()
            .CreateLogger(typeof(ClientVersionProtokoll).FullName!);

        return app.Use(async (http, next) =>
        {
            if (!http.Request.Path.StartsWithSegments("/v1"))
            {
                await next(http);
                return;
            }

            // Vorab gelesen: die Fehlerbehandlung verwirft den gewählten Endpunkt.
            var muster = (http.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText ?? "unbekannt";
            await next(http);
            log.LogInformation("Aufruf {Methode} {Endpunkt} Status {Status} Client {ClientVersion}",
                http.Request.Method, muster, http.Response.StatusCode, Lesen(http.Request.Headers[Kopf].ToString()));
        });
    }
}
