using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Logging;

namespace Fb4.Abrufdienst.Tests;

/// <summary>Steht an der Stelle des eigenen Backends.</summary>
sealed class BackendStub : HttpMessageHandler
{
    public sealed record Lieferung(string Pfad, string? Schluessel, string? Kennung, JsonElement Rumpf);

    public List<Lieferung> Lieferungen { get; } = [];
    public Func<string, HttpResponseMessage> Antwort { get; set; } = _ => new(HttpStatusCode.NoContent);

    public JsonElement Stundenplan => Lieferungen.Single(l => l.Pfad.EndsWith("/stundenplan")).Rumpf;
    public JsonElement Raumplan => Lieferungen.Single(l => l.Pfad.EndsWith("/raumplan")).Rumpf;
    public IEnumerable<string> Pfade => Lieferungen.Select(l => l.Pfad);

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage anfrage, CancellationToken ct)
    {
        var rumpf = await anfrage.Content!.ReadAsStringAsync(ct);
        Lieferungen.Add(new(anfrage.RequestUri!.AbsolutePath,
            anfrage.Headers.TryGetValues(BackendClient.Kopf, out var k) ? string.Join(",", k) : null,
            anfrage.Headers.UserAgent.ToString(),
            JsonDocument.Parse(rumpf).RootElement.Clone()));
        return Antwort(anfrage.RequestUri.AbsolutePath);
    }
}

/// <summary>Sammelt das Protokoll aller Bausteine samt Ausnahmen.</summary>
sealed class Protokoll : ILoggerProvider, ILoggerFactory
{
    public List<(LogLevel Stufe, string Text)> Zeilen { get; } = [];
    public string Alles => string.Join('\n', Zeilen.Select(z => z.Text));

    public ILogger CreateLogger(string categoryName) => new Schreiber(this);
    public void AddProvider(ILoggerProvider provider) { }
    public void Dispose() { }

    sealed class Schreiber(Protokoll protokoll) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel stufe, EventId id, TState state, Exception? e,
            Func<TState, Exception?, string> format)
        {
            lock (protokoll.Zeilen) protokoll.Zeilen.Add((stufe, format(state, e) + (e is null ? "" : " " + e)));
        }
    }
}

/// <summary>Der Dienst zwischen beiden Stubs, mit erfundenem Grundbestand.</summary>
sealed class Umgebung
{
    public const string Schluessel = "erfundener-schluessel-0123456789";

    // Mittwoch, 2026-06-10, 10:00 Ortszeit.
    public static readonly DateTimeOffset Start = new(2026, 6, 10, 8, 0, 0, TimeSpan.Zero);
    public static readonly DateOnly Heute = new(2026, 6, 10);

    public SprungUhr Uhr { get; }
    public QuellenStub Quelle { get; }
    public BackendStub Backend { get; } = new();
    public Protokoll Protokoll { get; } = new();
    public BackendClient Lieferant { get; }
    public Durchlauf Durchlauf { get; }

    public Umgebung(DateTimeOffset? start = null, params string[] zusaetzlicheRaeume)
    {
        Uhr = new SprungUhr(start ?? Start);
        Quelle = new QuellenStub(Uhr)
        {
            Studiengaenge = [QuellenStub.Studiengang("XINF", "2030", 1, 3), QuellenStub.Studiengang("LEER", "NULL")],
        };
        Quelle.Plaene["XINF/1"] = [QuellenStub.Termin("Erfundene Grundlagen")];
        Quelle.Plaene["XINF/3"] = [QuellenStub.Termin("Erfundene Vertiefung", "Z.2.02", "XYZ1 Z.2.02")];
        Quelle.Raeume["XYZ1-Z.1.01"] = ("XYZ1 Z.1.01", "XYZ1", [QuellenStub.Raumtermin("Erfundene Grundlagen", Heute)]);
        Quelle.Raeume["XYZ1-Z.2.02"] = ("XYZ1 Z.2.02", "XYZ1", []);

        var optionen = new AbrufOptionen(
            new Uri("https://quelle.test/"), new Uri("https://backend.test/v1/"), Schluessel, zusaetzlicheRaeume);
        var fbws = new FbwsClient(Netz.Client(optionen.QuelleUrl, Netz.QuelleTimeout, Quelle), Uhr,
            new Logger<FbwsClient>(Protokoll));
        Lieferant = new BackendClient(Netz.Client(optionen.BackendUrl, Netz.BackendTimeout, Backend), Schluessel, Uhr,
            new Logger<BackendClient>(Protokoll));
        Durchlauf = new Durchlauf(fbws, optionen, Uhr, new Logger<Durchlauf>(Protokoll));
    }

    public Task<Durchlaufergebnis> Lauf() => Durchlauf.AusfuehrenAsync(Lieferant, CancellationToken.None);

    public JsonElement[] Studiengaenge => Backend.Stundenplan.GetProperty("studiengaenge").EnumerateArray().ToArray();

    public JsonElement[] Stundenplantermine =>
        Studiengaenge.SelectMany(s => s.GetProperty("termine").EnumerateArray()).ToArray();

    public string[] Raeume => Backend.Raumplan.GetProperty("raeume").EnumerateArray().Select(r => r.GetString()!).ToArray();

    public JsonElement[] Raumtermine => Backend.Raumplan.GetProperty("termine").EnumerateArray().ToArray();

    public JsonObject ErsterTermin => Quelle.Plaene["XINF/1"][0]!.AsObject();
}
