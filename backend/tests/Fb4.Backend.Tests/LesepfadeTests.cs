using System.Net;
using System.Net.Http.Json;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Domain;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Infrastructure.Auth;
using Fb4.Backend.Tests.Infrastruktur;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Fb4.Backend.Tests;

/// <summary>
/// Alle kontofreien und nur Berechtigten zugänglichen Lese-Endpunkte unter /v1.
/// Kommt einer dazu, gehört er hierher.
/// </summary>
static class Lesepfade
{
    public static readonly string[] Muster =
    [
        "/v1/meldungen",
        "/v1/mensen",
        "/v1/mensen/verzeichnisse",
        "/v1/mensen/{mensaId}/oeffnungszeiten",
        "/v1/mensen/{mensaId}/speiseplan/{datum}",
        "/v1/mensen/{mensaId}/speiseplan/{datum}/bewertungen",
        "/v1/raeume",
        "/v1/raeume/laufwege",
        "/v1/raeume/uebersicht",
        "/v1/raeume/{roomId}/belegung",
        "/v1/raumplan/termine",
        "/v1/stammdaten",
        "/v1/stundenplan/pruefungsplan",
        "/v1/stundenplan/pruefungsplan/stand",
        "/v1/stundenplan/studiengaenge",
        "/v1/stundenplan/studiengaenge/{kurzname}/termine",
    ];

    public static List<RouteEndpoint> Begrenzt(IServiceProvider dienste) => dienste
        .GetServices<EndpointDataSource>()
        .SelectMany(q => q.Endpoints)
        .OfType<RouteEndpoint>()
        .Where(e => e.RoutePattern.RawText!.StartsWith("/v1/", StringComparison.Ordinal))
        .Where(e => e.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods.Contains("GET") == true)
        .Where(e => e.Metadata.GetMetadata<IAllowAnonymous>() is not null
                    || e.Metadata.GetOrderedMetadata<IAuthorizeData>()
                        .All(a => a.Policy == AuthSetup.Fb4AngehoerigePolicy))
        .ToList();
}

/// <summary>Sammelt Protokollzeilen der eigenen Kategorien.</summary>
public sealed class Protokollsammler : ILoggerProvider, ILogger
{
    public readonly System.Collections.Concurrent.ConcurrentQueue<string> Zeilen = new();
    public ILogger CreateLogger(string categoryName) =>
        categoryName.StartsWith("Fb4.", StringComparison.Ordinal) ? this : Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance;
    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => true;
    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
        Func<TState, Exception?, string> formatter) => Zeilen.Enqueue(formatter(state, exception));
    public void Dispose() { }
}

/// <summary>Requirement „Ratenbegrenzung kontofreier Lesepfade" (Capability <c>backend-and-api</c>).</summary>
public class RatenbegrenzungKontofreierLesepfade
{
    static WebApplicationFactory<Program> Mit(TestAppFactory basis, int anzahl, Protokollsammler? sammler = null) =>
        basis.WithWebHostBuilder(b =>
        {
            b.UseSetting($"{Ratenbegrenzung.AbschnittLesen}:Anzahl", anzahl.ToString());
            if (sammler is not null) b.ConfigureLogging(l => l.AddProvider(sammler));
        });

    [Fact]
    public async Task Uebermaessige_Leseanfragen_von_einer_Adresse()
    {
        using var basis = new TestAppFactory();
        var sammler = new Protokollsammler();
        var client = basis.Anmelden(Mit(basis, 2, sammler).CreateClient());

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/v1/mensen")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/v1/raeume")).StatusCode);
        var abgewiesen = await client.GetAsync("/v1/mensen");

        Assert.Equal(HttpStatusCode.TooManyRequests, abgewiesen.StatusCode);
        Assert.Equal("application/problem+json", abgewiesen.Content.Headers.ContentType?.MediaType);
        Assert.Contains("zu_viele_anfragen", await abgewiesen.Content.ReadAsStringAsync());
        // Fenster der Lesepfade (60 s), nicht das der Schreibpfade (600 s).
        Assert.InRange(abgewiesen.Headers.RetryAfter!.Delta!.Value, TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(60));
        Assert.Null(abgewiesen.Headers.ETag);

        var warnung = Assert.Single(sammler.Zeilen, z => z.Contains("Ratenbegrenzung"));
        Assert.Contains("Lesepfade", warnung);
        Assert.Contains("/v1/mensen", warnung);
        Assert.DoesNotContain(sammler.Zeilen, z => z.Contains("127.0.0.1") || z.Contains("::1"));
    }

    [Fact]
    public async Task Zaehler_getrennt_von_den_Schreibpfaden()
    {
        using var basis = new TestAppFactory();
        var client = basis.Anmelden(Mit(basis, 1).CreateClient());
        await client.GetAsync("/v1/mensen");
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.GetAsync("/v1/mensen")).StatusCode);

        var schreiben = await client.DeleteAsync($"/v1/raeume/A.E.01/besetzt-meldungen/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NoContent, schreiben.StatusCode);
    }

    [Fact]
    public async Task Betriebszustand_und_Verwaltung_bleiben_unbegrenzt()
    {
        using var basis = new TestAppFactory();
        var factory = Mit(basis, 1);
        var client = factory.CreateClient();
        await client.GetAsync("/v1/mensen");

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/v1/verwaltung/stammdaten")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/v1/verwaltung/stammdaten")).StatusCode);
    }

    [Fact]
    public void Jeder_kontofreie_und_geschuetzte_Lese_Endpunkt_ist_begrenzt()
    {
        using var basis = new TestAppFactory();
        var endpunkte = Lesepfade.Begrenzt(basis.Services);

        Assert.Equal(Lesepfade.Muster.Order(StringComparer.Ordinal),
            endpunkte.Select(e => e.RoutePattern.RawText!).Order(StringComparer.Ordinal));
        Assert.All(endpunkte, e =>
        {
            Assert.Equal(Ratenbegrenzung.KontofreiLesen, e.Metadata.GetMetadata<EnableRateLimitingAttribute>()?.PolicyName);
            Assert.NotNull(e.Metadata.GetMetadata<LeseCacheMerkmal>());
        });
    }
}

/// <summary>Requirement „HTTP-Cache-Header für zwischengespeicherte Leseantworten" (Capability <c>backend-and-api</c>).</summary>
public class HttpCacheHeaderFuerZwischengespeicherteLeseantworten
{
    static async Task<HttpResponseMessage> Get(HttpClient c, string pfad, string? ifNoneMatch = null)
    {
        var anfrage = new HttpRequestMessage(HttpMethod.Get, pfad);
        if (ifNoneMatch is not null) anfrage.Headers.TryAddWithoutValidation("If-None-Match", ifNoneMatch);
        return await c.SendAsync(anfrage);
    }

    [Fact]
    public async Task Unveraenderter_Abruf_antwortet_304_ohne_Koerper()
    {
        using var basis = new TestAppFactory();
        var client = basis.CreateClient();

        var erste = await Get(client, "/v1/mensen");
        var etag = erste.Headers.ETag!.ToString();
        Assert.Equal("no-cache", erste.Headers.CacheControl!.ToString());
        Assert.NotEmpty(await erste.Content.ReadAsByteArrayAsync());

        foreach (var wert in new[] { etag, $"W/{etag}", $"\"anderer\", {etag}", "*" })
        {
            var zweite = await Get(client, "/v1/mensen", wert);
            Assert.Equal(HttpStatusCode.NotModified, zweite.StatusCode);
            Assert.Equal(etag, zweite.Headers.ETag!.ToString());
            Assert.Equal("no-cache", zweite.Headers.CacheControl!.ToString());
            Assert.Empty(await zweite.Content.ReadAsByteArrayAsync());
        }
    }

    [Fact]
    public async Task Geaenderter_Inhalt_liefert_200_mit_neuem_ETag()
    {
        using var basis = new TestAppFactory();
        var client = basis.CreateClient();
        var alt = (await Get(client, "/v1/mensen")).Headers.ETag!.ToString();

        using (var scope = basis.NewScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<Fb4DbContext>();
            db.Mensen.Add(new MensaEintrag { Id = "neu", Name = "Neu", QuelleId = "1" });
            db.SaveChanges();
        }

        var neu = await Get(client, "/v1/mensen", alt);

        Assert.Equal(HttpStatusCode.OK, neu.StatusCode);
        Assert.NotEqual(alt, neu.Headers.ETag!.ToString());
        Assert.Contains("neu", await neu.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData("/v1/raumplan/termine", HttpStatusCode.ServiceUnavailable)]
    [InlineData("/v1/mensen/gibtsnicht/speiseplan/2026-09-23", HttpStatusCode.NotFound)]
    [InlineData("/v1/meldungen?limit=0", HttpStatusCode.BadRequest)]
    public async Task Fehlerantwort_bleibt_ohne_ETag(string pfad, HttpStatusCode status)
    {
        using var basis = new TestAppFactory();
        var antwort = await Get(basis.CreateClientBerechtigt(), pfad, "*");

        Assert.Equal(status, antwort.StatusCode);
        Assert.Null(antwort.Headers.ETag);
        Assert.Equal("application/problem+json", antwort.Content.Headers.ContentType?.MediaType);
        Assert.Contains("\"code\"", await antwort.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData("/v1/meldungen")]
    [InlineData("/v1/mensen/Mensa/speiseplan/2026-09-23")]
    public async Task Anfragezeitpunkt_im_Stand_verhindert_die_304_nicht(string pfad)
    {
        using var basis = new TestAppFactory();
        basis.Quelle.Zuruecksetzen();
        basis.Quelle.Antwortet("canteens/341/menu/2026-09-23",
            """{"canteen":{"id":341,"name":"Hauptmensa"},"date":"2026-09-23","categories":[{"id":1,"name":"Menü","meals":[{"id":1,"name":"Pommes","lines":["Pommes"],"prices":{"student":1.0,"staff":1.5,"guest":2.0},"tags":[],"additives":[]}]}]}""");
        var client = basis.CreateClient();

        var erste = await Get(client, pfad);
        var etag = erste.Headers.ETag!;
        await Task.Delay(20);
        var zweite = await Get(client, pfad, etag.ToString());

        Assert.True(etag.IsWeak);
        Assert.Equal(HttpStatusCode.NotModified, zweite.StatusCode);
    }

    [Fact]
    public async Task Abrufzeitpunkt_des_Raumplans_zaehlt_zum_Inhalt()
    {
        // Er entscheidet in der App über den Hinweis „Stand veraltet".
        using var basis = new TestAppFactory();
        var client = basis.CreateClientBerechtigt();
        void Stand(DateTimeOffset zeit)
        {
            using var scope = basis.NewScope();
            var db = scope.ServiceProvider.GetRequiredService<Fb4DbContext>();
            var stand = db.RaumplanStand.SingleOrDefault();
            if (stand is null) db.RaumplanStand.Add(stand = new RaumplanStand());
            stand.AbgerufenAm = zeit;
            db.SaveChanges();
        }

        Stand(new DateTimeOffset(2026, 12, 1, 8, 0, 0, TimeSpan.Zero));
        var etag = (await Get(client, "/v1/raumplan/termine")).Headers.ETag!;
        Stand(new DateTimeOffset(2026, 12, 1, 9, 0, 0, TimeSpan.Zero));
        var neu = await Get(client, "/v1/raumplan/termine", etag.ToString());

        Assert.False(etag.IsWeak);
        Assert.Equal(HttpStatusCode.OK, neu.StatusCode);
    }

    [Fact]
    public async Task Verwaltungs_Endpunkte_behalten_ihren_eigenen_ETag()
    {
        using var basis = new TestAppFactory();
        var antwort = await basis.CreateClientAls(Rolle.FsrRedaktion).GetAsync("/v1/verwaltung/stammdaten");

        Assert.Equal(HttpStatusCode.OK, antwort.StatusCode);
        Assert.Null(antwort.Headers.CacheControl);
    }
}

/// <summary>Requirement „Protokollierung der Client-Version" (Capability <c>backend-and-api</c>).</summary>
public class ProtokollierungDerClientVersion
{
    static async Task<string[]> Protokoll(string pfad, params string[] kopf)
    {
        using var basis = new TestAppFactory();
        var sammler = new Protokollsammler();
        var client = basis.Anmelden(
            basis.WithWebHostBuilder(b => b.ConfigureLogging(l => l.AddProvider(sammler))).CreateClient());
        var anfrage = new HttpRequestMessage(HttpMethod.Get, pfad);
        foreach (var wert in kopf) anfrage.Headers.TryAddWithoutValidation("X-Client-Version", wert);
        await client.SendAsync(anfrage);
        return sammler.Zeilen.Where(z => z.StartsWith("Aufruf ", StringComparison.Ordinal)).ToArray();
    }

    [Theory]
    [InlineData("android/2.0.0+17")]
    [InlineData("ios/0.2.0+4")]
    [InlineData("web/0.2.0")]
    [InlineData("web/unbekannt")]
    public async Task Aufruf_mit_Client_Version(string version)
    {
        var zeile = Assert.Single(await Protokoll("/v1/mensen", version));

        Assert.Equal($"Aufruf GET /v1/mensen Status 200 Client {version}", zeile);
    }

    [Fact]
    public async Task Aufruf_ohne_Kopf_gilt_als_unbekannt()
    {
        var zeile = Assert.Single(await Protokoll("/v1/mensen"));

        Assert.EndsWith("Client unbekannt", zeile);
    }

    [Theory]
    [InlineData("curl/8.0 (max@example.org)")]
    [InlineData("android/2.0.0+17999999999999999999999999999999999")]
    [InlineData("android")]
    public async Task Fremde_Eingabe_wird_nicht_uebernommen(string kopf)
    {
        var zeile = Assert.Single(await Protokoll("/v1/mensen", kopf));

        Assert.EndsWith("Client ungültig", zeile);
    }

    [Fact]
    public async Task Weder_Adresse_noch_Pfadwerte_noch_Abfragewerte()
    {
        var zeile = Assert.Single(await Protokoll("/v1/raeume/A.E.01/belegung?datum=2026-12-01", "web/1.0.0"));

        Assert.Equal("Aufruf GET /v1/raeume/{roomId}/belegung Status 503 Client web/1.0.0", zeile);
    }

    [Fact]
    public async Task Unbekannter_Pfad_ohne_den_Pfad_selbst()
    {
        var zeile = Assert.Single(await Protokoll("/v1/geheim/12345"));

        Assert.Equal("Aufruf GET unbekannt Status 404 Client unbekannt", zeile);
    }

    [Fact]
    public async Task Betriebszustand_wird_nicht_protokolliert()
    {
        Assert.Empty(await Protokoll("/health", "web/1.0.0"));
    }
}
