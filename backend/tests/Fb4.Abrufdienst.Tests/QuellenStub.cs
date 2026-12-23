using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Fb4.Abrufdienst.Tests;

/// <summary>
/// Steht an der Stelle von INT-021: Sitzung per Cookie, gebunden an den User-Agent,
/// sonst 401 <c>session.required</c>; höchstens 31 Tage je Raumabruf, sonst 422.
/// Alle Daten sind erfunden.
/// </summary>
public sealed class QuellenStub(TimeProvider zeit) : HttpMessageHandler
{
    public const string CookieName = "fbws_sitzung";

    public sealed record Aufruf(string Pfad, string PfadUndAbfrage, DateTimeOffset Zeit, string Kennung, string Accept);

    public List<Aufruf> Aufrufe { get; } = [];
    public int Sitzungen { get; private set; }

    /// <summary>Gültiges Cookie; null lässt jede Sitzung ablaufen.</summary>
    public string? Gueltig { get; set; }

    string? kennung;

    /// <summary>Studiengänge als JSON-Liste.</summary>
    public JsonArray Studiengaenge { get; set; } = [];

    /// <summary>Wochenplan je „key/grade" (unkodiert).</summary>
    public Dictionary<string, JsonArray> Plaene { get; } = new(StringComparer.Ordinal);

    /// <summary>Räume je Abfrageschlüssel: Name, Gebäude und Einzeltermine.</summary>
    public Dictionary<string, (string Name, string Gebaeude, JsonArray Termine)> Raeume { get; } =
        new(StringComparer.Ordinal);

    /// <summary>Greift vor allem anderen; null heißt: normal antworten.</summary>
    public Func<HttpRequestMessage, HttpResponseMessage?> Stoerung { get; set; } = _ => null;

    public static HttpResponseMessage Antwort(HttpStatusCode status, string rumpf) =>
        new(status) { Content = new StringContent(rumpf, Encoding.UTF8, "application/json") };

    public static HttpResponseMessage Fehler(HttpStatusCode status, string code) =>
        Antwort(status, new JsonObject
        {
            ["detail"] = new JsonObject { ["code"] = code, ["message"] = "Stub" },
        }.ToJsonString());

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage anfrage, CancellationToken ct)
    {
        var uri = anfrage.RequestUri!;
        var agent = anfrage.Headers.UserAgent.ToString();
        Aufrufe.Add(new(uri.AbsolutePath, uri.PathAndQuery, zeit.GetUtcNow(), agent, anfrage.Headers.Accept.ToString()));
        return Task.FromResult(Stoerung(anfrage) ?? Antworten(anfrage, uri, agent));
    }

    HttpResponseMessage Antworten(HttpRequestMessage anfrage, Uri uri, string agent)
    {
        var teile = uri.AbsolutePath.TrimStart('/').Split('/').Select(Uri.UnescapeDataString).ToArray();
        if (uri.AbsolutePath == "/fbws/timetable")
        {
            Gueltig = $"{CookieName}=s{++Sitzungen}";
            kennung = agent;
            var seite = Antwort(HttpStatusCode.OK, "<html></html>");
            seite.Headers.TryAddWithoutValidation("Set-Cookie", Gueltig + "; Path=/; HttpOnly; Max-Age=43200");
            return seite;
        }

        var cookie = anfrage.Headers.TryGetValues("Cookie", out var werte) ? string.Join("; ", werte) : null;
        if (Gueltig is null || cookie != Gueltig || agent != kennung)
            return Fehler(HttpStatusCode.Unauthorized, "session.required");

        return teile switch
        {
            ["fbws", "timetable", "api", "courses"] => Antwort(HttpStatusCode.OK, Studiengaenge.ToJsonString()),
            ["fbws", "timetable", "api", "courses", var key, var grade, "events"] =>
                Plaene.TryGetValue($"{key}/{grade}", out var plan)
                    ? Antwort(HttpStatusCode.OK, new JsonObject { ["events"] = plan.DeepClone() }.ToJsonString())
                    : Antwort(HttpStatusCode.OK, """{"events":[]}"""),
            ["fbws", "rooms", "api", var raum, "events"] => Raum(raum, uri.Query),
            _ => Antwort(HttpStatusCode.NotFound, "<html>nicht gefunden</html>"),
        };
    }

    HttpResponseMessage Raum(string raum, string abfrage)
    {
        var parameter = abfrage.TrimStart('?').Split('&').Select(p => p.Split('=')).ToDictionary(p => p[0], p => p[1]);
        DateOnly Tag(string name) => DateOnly.ParseExact(parameter[name], "yyyy-MM-dd", CultureInfo.InvariantCulture);
        var (von, bis) = (Tag("from"), Tag("to"));
        if (bis.DayNumber - von.DayNumber + 1 > 31) return Fehler(HttpStatusCode.UnprocessableEntity, "range.too_long");
        if (!Raeume.TryGetValue(raum, out var r)) return Fehler(HttpStatusCode.NotFound, "room.not_found");

        // Bewusst ungefiltert, wenn ein Termin kein lesbares Datum hat.
        var termine = new JsonArray(r.Termine
            .Where(t => !DateOnly.TryParse(t?["date"]?.ToString(), CultureInfo.InvariantCulture, out var d) || (d >= von && d <= bis))
            .Select(t => t?.DeepClone()).ToArray());
        return Antwort(HttpStatusCode.OK, new JsonObject
        {
            ["room"] = new JsonObject { ["name"] = r.Name, ["building"] = r.Gebaeude },
            ["events"] = termine,
        }.ToJsonString());
    }

    public static JsonObject Studiengang(string key, string? po = "2030", params object[] grades) => new()
    {
        ["key"] = key,
        ["name"] = "Erfundener Studiengang " + key,
        ["po"] = po,
        ["grades"] = new JsonArray(grades.Select(g => JsonSerializer.SerializeToNode(g)).ToArray()),
        ["variants"] = new JsonArray(),
    };

    public static JsonObject Termin(
        string name, string roomId = "Z.1.01", string? roomName = "XYZ1 Z.1.01", string timeBegin = "815",
        string timeEnd = "945") => new()
    {
        ["courseId"] = "90001",
        ["name"] = name,
        ["courseType"] = "V",
        ["studentSet"] = "A-Z",
        ["weekday"] = "Mon",
        ["timeBegin"] = timeBegin,
        ["timeEnd"] = timeEnd,
        ["roomId"] = roomId,
        ["roomName"] = roomName,
        ["lecturerName"] = "N. Erfunden",
        ["lecturerSurname"] = "Erfunden",
        ["grade"] = 1,
        ["examinationReg"] = "2030",
        ["note"] = "",
        ["dateBegin"] = 1780000000,
        ["dateEnd"] = 1790000000,
        ["description"] = "gebucht von Testperson Niemand",
    };

    public static JsonObject Raumtermin(string name, DateOnly datum, string? note = null, string type = "lecture") => new()
    {
        ["date"] = datum.ToString("yyyy-MM-dd"),
        ["time_begin"] = "10:00",
        ["time_end"] = "11:30",
        ["name"] = name,
        ["type"] = type,
        ["course_type"] = "V",
        ["group"] = "A-Z",
        ["lecturer"] = "N. Erfunden",
        ["note"] = note,
    };
}
