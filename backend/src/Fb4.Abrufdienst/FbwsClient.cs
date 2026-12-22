using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;

namespace Fb4.Abrufdienst;

/// <summary>Zugriff auf die Quelle (INT-021): Sitzung, Takt und Wiederholungen.</summary>
internal sealed class FbwsClient(HttpClient http, TimeProvider zeit, ILogger<FbwsClient> logger)
{
    public const string Sitzungspfad = "fbws/timetable";

    /// <summary>Höchstens 100 Aufrufe je Minute, Sitzungsaufrufe eingeschlossen.</summary>
    public static readonly TimeSpan Abstand = TimeSpan.FromMilliseconds(600);

    static readonly TimeSpan GrenzeMindestens = TimeSpan.FromSeconds(60);
    static readonly TimeSpan GrenzeHoechstens = TimeSpan.FromMinutes(10);

    string? cookie;
    DateTimeOffset? letzterBeginn;

    sealed record Antwort(int Status, string Rumpf, string Cookie);

    /// <summary>Jeder Durchlauf beginnt mit einer frischen Sitzung.</summary>
    public void SitzungVerwerfen() => cookie = null;

    public async Task<JsonElement> HoleAsync(string pfad, CancellationToken ct) =>
        await HoleAsync(pfad, raum: false, ct)
        ?? throw new InvalidOperationException("Ohne Raumabfrage gibt es keinen unbekannten Raum.");

    /// <summary>Null, wenn die Quelle den Raum nicht kennt.</summary>
    public Task<JsonElement?> HoleRaumAsync(string pfad, CancellationToken ct) => HoleAsync(pfad, raum: true, ct);

    async Task<JsonElement?> HoleAsync(string pfad, bool raum, CancellationToken ct)
    {
        cookie ??= await SitzungHolenAsync(ct);
        var antwort = await SendeAsync(pfad, cookie, ct);
        if (antwort.Status == 401)
        {
            logger.LogInformation("Die Quelle lehnt die Sitzung ab, eine neue wird geholt ({Pfad})", pfad);
            cookie = await SitzungHolenAsync(ct);
            antwort = await SendeAsync(pfad, cookie, ct);
        }

        if (antwort.Status == 200)
        {
            try
            {
                using var json = JsonDocument.Parse(antwort.Rumpf);
                return json.RootElement.Clone();
            }
            catch (JsonException)
            {
                throw new AbrufFehler($"Quelle: {pfad} antwortet nicht mit JSON.");
            }
        }

        var code = Fehlercode(antwort.Rumpf);
        if (raum && antwort.Status == 404 && code == "room.not_found") return null;
        throw new AbrufFehler($"Quelle: {pfad} antwortet mit {antwort.Status}{(code is null ? "" : $" ({code})")}.");
    }

    async Task<string> SitzungHolenAsync(CancellationToken ct)
    {
        cookie = null;
        var antwort = await SendeAsync(Sitzungspfad, null, ct);
        return antwort.Status == 200 && antwort.Cookie.Length > 0
            ? antwort.Cookie
            : throw new AbrufFehler(
                $"Quelle: {Sitzungspfad} liefert keine Sitzung (Status {antwort.Status}).");
    }

    /// <summary>Ein Aufruf samt Wiederholungen bei 429, 5xx und Netzfehlern.</summary>
    async Task<Antwort> SendeAsync(string pfad, string? sitzung, CancellationToken ct)
    {
        var grenze = 0;
        var stoerung = 0;
        while (true)
        {
            await TaktenAsync(ct);
            using var anfrage = new HttpRequestMessage(HttpMethod.Get, pfad);
            if (sitzung is not null)
            {
                anfrage.Headers.TryAddWithoutValidation("Cookie", sitzung);
                anfrage.Headers.Accept.ParseAdd("application/json");
            }

            TimeSpan warten;
            try
            {
                using var antwort = await http.SendAsync(anfrage, ct);
                var status = (int)antwort.StatusCode;
                if (status == 429 && grenze < 3)
                {
                    grenze++;
                    warten = Grenzpause(antwort);
                }
                else if (status >= 500 && stoerung < Netz.Pausen.Length)
                {
                    warten = Netz.Pausen[stoerung++];
                }
                else
                {
                    var rumpf = Encoding.UTF8.GetString(await antwort.Content.ReadAsByteArrayAsync(ct));
                    return new Antwort(status, rumpf.TrimStart('\uFEFF'), Cookies(antwort));
                }
                logger.LogWarning("Die Quelle antwortet mit {Status}, neuer Versuch in {Warten} ({Pfad})",
                    status, warten, pfad);
            }
            catch (Exception e) when (Netz.IstStoerung(e, ct))
            {
                if (stoerung >= Netz.Pausen.Length)
                    throw new AbrufFehler($"Quelle: {pfad} nicht erreichbar ({e.Message})");
                warten = Netz.Pausen[stoerung++];
                logger.LogWarning("Die Quelle ist nicht erreichbar, neuer Versuch in {Warten} ({Pfad})", warten, pfad);
            }

            await Task.Delay(warten, zeit, ct);
        }
    }

    async Task TaktenAsync(CancellationToken ct)
    {
        if (letzterBeginn is { } letzter && letzter + Abstand - zeit.GetUtcNow() is var rest && rest > TimeSpan.Zero)
            await Task.Delay(TimeSpan.FromMilliseconds(Math.Ceiling(rest.TotalMilliseconds)), zeit, ct);
        letzterBeginn = zeit.GetUtcNow();
    }

    TimeSpan Grenzpause(HttpResponseMessage antwort)
    {
        var retry = antwort.Headers.RetryAfter;
        var verlangt = retry?.Delta ?? (retry?.Date - zeit.GetUtcNow()) ?? TimeSpan.Zero;
        return verlangt < GrenzeMindestens ? GrenzeMindestens
            : verlangt > GrenzeHoechstens ? GrenzeHoechstens : verlangt;
    }

    static string Cookies(HttpResponseMessage antwort) =>
        antwort.Headers.TryGetValues("Set-Cookie", out var werte)
            ? string.Join("; ", werte.Select(w => w.Split(';')[0].Trim()).Where(w => w.Contains('=')))
            : "";

    /// <summary><c>detail.code</c>, sofern der Rumpf überhaupt JSON ist.</summary>
    static string? Fehlercode(string rumpf)
    {
        try
        {
            using var json = JsonDocument.Parse(rumpf);
            return json.RootElement.ValueKind == JsonValueKind.Object
                && json.RootElement.TryGetProperty("detail", out var detail)
                && detail.ValueKind == JsonValueKind.Object
                && detail.TryGetProperty("code", out var code)
                && code.ValueKind == JsonValueKind.String
                    ? code.GetString()
                    : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
