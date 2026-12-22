using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Fb4.Backend.Infrastructure;

/// <summary>
/// Ratenbegrenzung kontofreier Schreib- und Lesepfade (Capability <c>backend-and-api</c>,
/// Requirements „Ratenbegrenzung kontofreier Schreibpfade" und „Ratenbegrenzung
/// kontofreier Lesepfade"), je mit eigenem Zähler. Sie gilt ebenso für die nur
/// Berechtigten zugänglichen Stundenplan- und Raumdaten. Quelle ist die
/// Netzadresse (IPv6: /64-Präfix). Die Zählung lebt ausschließlich im
/// Arbeitsspeicher dieses Prozesses und verfällt mit ihrem Zeitfenster; keine
/// Adresse wird gespeichert oder protokolliert.
/// Schreibpfade mit Konto zählen stattdessen je Konto (Requirement
/// „Ratenbegrenzung je Konto"), ebenso flüchtig und ohne Protokoll der Kennung.
/// </summary>
public static class Ratenbegrenzung
{
    public const string KontofreiSchreiben = "kontofrei-schreiben";
    public const string Abschnitt = "Ratenbegrenzung:KontofreiSchreiben";

    /// <summary>Arbeitswerte: großzügig, weil sich im Hochschulnetz viele Geräte eine Adresse teilen.</summary>
    public const int StandardAnzahl = 30;
    public const int StandardFensterSekunden = 600;

    /// <summary>
    /// Annahme des Abrufdienstes: Grenzwerte wie beim kontofreien Schreiben, aber
    /// eigener Zähler, damit Meldungen aus demselben Netz ihn nicht aufbrauchen.
    /// </summary>
    public const string Annahme = "annahme";

    public const string KontofreiLesen = "kontofrei-lesen";
    public const string AbschnittLesen = "Ratenbegrenzung:KontofreiLesen";

    /// <summary>Arbeitswerte: sehr großzügig, das ganze Hochschulnetz kann eine Adresse teilen.</summary>
    public const int StandardAnzahlLesen = 3000;
    public const int StandardFensterSekundenLesen = 60;

    public const string KontoSchreiben = "konto-schreiben";
    public const string AbschnittKonto = "Ratenbegrenzung:KontoSchreiben";
    public const int StandardAnzahlKonto = 60;
    public const int StandardFensterSekundenKonto = 600;

    public static IServiceCollection AddFb4Ratenbegrenzung(this IServiceCollection services, IConfiguration config)
    {
        services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            o.AddPolicy(KontofreiSchreiben, http => Partition(http, config, KontofreiSchreiben, Quelle(http.Connection.RemoteIpAddress)));
            o.AddPolicy(KontofreiLesen, http => Partition(http, config, KontofreiLesen, Quelle(http.Connection.RemoteIpAddress)));
            // UseRateLimiter läuft nach der Autorisierung: `sub` steht hier fest.
            o.AddPolicy(KontoSchreiben, http => Partition(http, config, KontoSchreiben, http.User.FindFirst("sub")!.Value));
            o.AddPolicy(Annahme, http => Partition(http, config, Annahme, Quelle(http.Connection.RemoteIpAddress)));
            o.OnRejected = async (ctx, ct) =>
            {
                var http = ctx.HttpContext;
                var policy = http.GetEndpoint()?.Metadata.GetMetadata<EnableRateLimitingAttribute>()?.PolicyName;
                var sekunden = ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var nach)
                    ? (int)Math.Ceiling(nach.TotalSeconds)
                    : (int)Math.Ceiling(Grenze(config, policy).Fenster.TotalSeconds);
                http.Response.Headers.RetryAfter = Math.Max(1, sekunden).ToString(CultureInfo.InvariantCulture);

                // Signal für Häufungen (Mustererkennung IDENT-F-065 bleibt offen) —
                // ohne Adresse und ohne Konto (SEC-N-120).
                var muster = (http.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText ?? "unbekannt";
                http.RequestServices.GetRequiredService<ILoggerFactory>()
                    .CreateLogger(typeof(Ratenbegrenzung).FullName!)
                    .LogWarning("Ratenbegrenzung {Pfadtyp} gegriffen: {Methode} {Endpunkt}",
                        policy switch
                        {
                            KontofreiLesen => "kontofreier Lesepfade",
                            KontoSchreiben => "je Konto",
                            _ => "kontofreier Schreibpfade",
                        }, http.Request.Method, muster);

                await http.RequestServices.GetRequiredService<IProblemDetailsService>().WriteAsync(new ProblemDetailsContext
                {
                    HttpContext = http,
                    ProblemDetails = new ProblemDetails
                    {
                        Status = StatusCodes.Status429TooManyRequests,
                        Title = policy == KontoSchreiben
                            ? "Zu viele Anfragen von diesem Konto; bitte später erneut versuchen."
                            : "Zu viele Anfragen von dieser Adresse; bitte später erneut versuchen.",
                        Extensions = { ["code"] = "zu_viele_anfragen" },
                    },
                });
            };
        });
        return services;
    }

    static (int Anzahl, TimeSpan Fenster) Grenze(IConfiguration config, string? policy)
    {
        var (abschnitt, anzahl, sekunden) = policy switch
        {
            KontofreiLesen => (AbschnittLesen, StandardAnzahlLesen, StandardFensterSekundenLesen),
            KontoSchreiben => (AbschnittKonto, StandardAnzahlKonto, StandardFensterSekundenKonto),
            _ => (Abschnitt, StandardAnzahl, StandardFensterSekunden),
        };
        return (config.GetValue($"{abschnitt}:Anzahl", anzahl),
            TimeSpan.FromSeconds(config.GetValue($"{abschnitt}:FensterSekunden", sekunden)));
    }

    static RateLimitPartition<string> Partition(HttpContext http, IConfiguration config, string policy, string schluessel)
    {
        // Bei jeder Partition neu gelesen, damit Tests den Schwellwert über
        // die Konfiguration setzen können; die Partition selbst bleibt bestehen.
        var (anzahl, fenster) = Grenze(config, policy);
        return RateLimitPartition.GetFixedWindowLimiter(
            schluessel,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = anzahl,
                Window = fenster,
                QueueLimit = 0,
                AutoReplenishment = true,
            });
    }

    /// <summary>
    /// Partitionsschlüssel der Quelle. IPv6 wird auf das /64-Präfix gekürzt, weil
    /// ein Anschluss sonst durch Adresswechsel beliebig viele Partitionen erzeugt.
    /// </summary>
    public static string Quelle(IPAddress? adresse)
    {
        if (adresse is null) return "unbekannt";
        if (adresse.IsIPv4MappedToIPv6) adresse = adresse.MapToIPv4();
        if (adresse.AddressFamily != AddressFamily.InterNetworkV6) return adresse.ToString();
        var bytes = adresse.GetAddressBytes();
        Array.Clear(bytes, 8, 8);
        return new IPAddress(bytes) + "/64";
    }
}
