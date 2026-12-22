namespace Fb4.Abrufdienst;

/// <summary>Ein Abruf oder eine Lieferung ist gescheitert; die Meldung ist fürs Protokoll bestimmt.</summary>
internal sealed class AbrufFehler(string meldung) : Exception(meldung);

internal static class Netz
{
    /// <summary>Feste Kennung: Die Quelle bindet die Sitzung an den User-Agent.</summary>
    public const string Kennung = "fb4-app-abrufdienst/1.0";

    public static readonly TimeSpan QuelleTimeout = TimeSpan.FromSeconds(30);
    public static readonly TimeSpan BackendTimeout = TimeSpan.FromSeconds(100);

    /// <summary>Wartezeiten nach Netzfehler, Timeout oder 5xx.</summary>
    public static readonly TimeSpan[] Pausen = [TimeSpan.FromSeconds(5), TimeSpan.FromSeconds(15)];

    /// <summary>Keine Weiterleitungen; das Sitzungs-Cookie führt der Client selbst.</summary>
    public static SocketsHttpHandler Handler() => new()
    {
        AllowAutoRedirect = false,
        UseCookies = false,
        AutomaticDecompression = System.Net.DecompressionMethods.All,
        PooledConnectionLifetime = TimeSpan.FromMinutes(5),
    };

    public static HttpClient Client(Uri basis, TimeSpan timeout, HttpMessageHandler handler)
    {
        var client = new HttpClient(handler) { BaseAddress = basis, Timeout = timeout };
        client.DefaultRequestHeaders.UserAgent.ParseAdd(Kennung);
        return client;
    }

    /// <summary>Netzfehler oder Timeout, nicht aber das Beenden des Dienstes.</summary>
    public static bool IstStoerung(Exception e, CancellationToken ct) =>
        e is HttpRequestException or IOException or OperationCanceledException && !ct.IsCancellationRequested;
}
