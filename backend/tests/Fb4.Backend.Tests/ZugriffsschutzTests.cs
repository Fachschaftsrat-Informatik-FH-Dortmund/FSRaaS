using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Domain;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Infrastructure.Annahme;
using Fb4.Backend.Infrastructure.Auth;
using Fb4.Backend.Tests.Infrastruktur;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Fb4.Backend.Tests;

/// <summary>
/// Requirement „Zugriff auf Stundenplan- und Raumdaten nur für Berechtigte"
/// (Capability <c>backend-and-api</c>).
/// </summary>
public class ZugriffAufStundenplanUndRaumdatenNurFuerBerechtigte(TestAppFactory factory) : IClassFixture<TestAppFactory>
{
    const string Meldung = "/v1/raeume/A.E.01/besetzt-meldungen";

    /// <summary>
    /// Je geschütztem Endpunkt: Methode, Routenmuster, Aufruf und die Antwort für
    /// Berechtigte bei leerem Bestand.
    /// </summary>
    static readonly (string Methode, string Muster, string Pfad, HttpStatusCode Status, string? Code)[] Geschuetzt =
    [
        ("GET", "/v1/raeume", "/v1/raeume", HttpStatusCode.OK, null),
        ("GET", "/v1/raeume/laufwege", "/v1/raeume/laufwege", HttpStatusCode.OK, null),
        ("GET", "/v1/raeume/uebersicht", "/v1/raeume/uebersicht", HttpStatusCode.ServiceUnavailable, "raumplan_nicht_verfuegbar"),
        ("GET", "/v1/raeume/{roomId}/belegung", "/v1/raeume/A.E.01/belegung", HttpStatusCode.ServiceUnavailable, "raumplan_nicht_verfuegbar"),
        ("GET", "/v1/raumplan/termine", "/v1/raumplan/termine", HttpStatusCode.ServiceUnavailable, "raumplan_nicht_verfuegbar"),
        ("GET", "/v1/stundenplan/studiengaenge", "/v1/stundenplan/studiengaenge", HttpStatusCode.ServiceUnavailable, "stundenplan_nicht_verfuegbar"),
        ("GET", "/v1/stundenplan/studiengaenge/{kurzname}/termine", "/v1/stundenplan/studiengaenge/INPBPI/termine", HttpStatusCode.ServiceUnavailable, "stundenplan_nicht_verfuegbar"),
        ("GET", "/v1/stundenplan/pruefungsplan", "/v1/stundenplan/pruefungsplan", HttpStatusCode.ServiceUnavailable, "pruefungsbestand_nicht_verfuegbar"),
        ("GET", "/v1/stundenplan/pruefungsplan/stand", "/v1/stundenplan/pruefungsplan/stand", HttpStatusCode.OK, null),
        ("POST", "/v1/raeume/{roomId}/besetzt-meldungen", Meldung, HttpStatusCode.ServiceUnavailable, "raumplan_nicht_verfuegbar"),
        ("DELETE", "/v1/raeume/{roomId}/besetzt-meldungen/{meldungId:guid}", Meldung + "/5f0c1d2e-0000-4000-8000-000000000001", HttpStatusCode.NoContent, null),
    ];

    public static TheoryData<string, string, HttpStatusCode, string?> Aufrufe()
    {
        var daten = new TheoryData<string, string, HttpStatusCode, string?>();
        foreach (var g in Geschuetzt) daten.Add(g.Methode, g.Pfad, g.Status, g.Code);
        return daten;
    }

    public static TheoryData<string, string> Anfragen()
    {
        var daten = new TheoryData<string, string>();
        foreach (var g in Geschuetzt) daten.Add(g.Methode, g.Pfad);
        return daten;
    }

    static Task<HttpResponseMessage> Senden(HttpClient client, string methode, string pfad)
    {
        var anfrage = new HttpRequestMessage(new HttpMethod(methode), pfad);
        if (methode == "POST")
        {
            anfrage.Content = JsonContent.Create(new { gemeldetAm = DateTimeOffset.UtcNow });
            anfrage.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
        }
        return client.SendAsync(anfrage);
    }

    static async Task Abgewiesen(HttpResponseMessage antwort, HttpStatusCode status, string code)
    {
        Assert.Equal(status, antwort.StatusCode);
        Assert.Equal("application/problem+json", antwort.Content.Headers.ContentType?.MediaType);
        var rumpf = await antwort.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(code, rumpf.GetProperty("code").GetString());
        Assert.Null(antwort.Headers.ETag);
    }

    [Theory]
    [MemberData(nameof(Anfragen))]
    public async Task Abruf_ohne_Anmeldung(string methode, string pfad)
    {
        await Abgewiesen(await Senden(factory.CreateClient(), methode, pfad),
            HttpStatusCode.Unauthorized, "unauthenticated");
    }

    [Theory]
    [MemberData(nameof(Anfragen))]
    public async Task Angemeldet_ohne_Berechtigung(string methode, string pfad)
    {
        await Abgewiesen(await Senden(factory.CreateClientMitGruppen(), methode, pfad),
            HttpStatusCode.Forbidden, "nicht_berechtigt");
    }

    [Theory]
    [MemberData(nameof(Aufrufe))]
    public async Task Abruf_mit_Berechtigung(string methode, string pfad, HttpStatusCode status, string? code)
    {
        var antwort = await Senden(factory.CreateClientBerechtigt(), methode, pfad);

        Assert.Equal(status, antwort.StatusCode);
        if (code is not null) Assert.Contains(code, await antwort.Content.ReadAsStringAsync());
    }

    [Theory]
    [MemberData(nameof(Anfragen))]
    public async Task Der_Schluessel_des_Abrufdienstes_oeffnet_keinen_Endpunkt(string methode, string pfad)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add(AnnahmeSchluessel.Kopf, Lieferungen.Schluessel);

        await Abgewiesen(await Senden(client, methode, pfad), HttpStatusCode.Unauthorized, "unauthenticated");
    }

    [Theory]
    [InlineData("/v1/verwaltung/stammdaten")]
    [InlineData("/v1/verwaltung/rollen")]
    [InlineData("/v1/verwaltung/laufwege")]
    public async Task Der_Schluessel_des_Abrufdienstes_oeffnet_keine_Verwaltung(string pfad)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add(AnnahmeSchluessel.Kopf, Lieferungen.Schluessel);

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(pfad)).StatusCode);
    }

    [Fact]
    public async Task Verwaltungs_Endpunkte_behalten_ihren_Code()
    {
        var antwort = await factory.CreateClientBerechtigt().GetAsync("/v1/verwaltung/stammdaten");

        await Abgewiesen(antwort, HttpStatusCode.Forbidden, "forbidden");
    }

    [Fact]
    public async Task Raumliste_nicht_in_den_oeffentlichen_Stammdaten()
    {
        var daten = await factory.CreateClient().GetFromJsonAsync<JsonElement>("/v1/stammdaten");

        Assert.False(daten.TryGetProperty("raeume", out _));
        Assert.NotEmpty(daten.GetProperty("mensen").EnumerateArray());
        Assert.True(daten.TryGetProperty("links", out _));
        Assert.True(daten.TryGetProperty("semestertermine", out _));
        Assert.True(daten.TryGetProperty("ticketBildausschnitt", out _));

        // Die Pflege sieht weiter den vollständigen Bestand.
        var voll = await factory.CreateClientAls(Rolle.FsrRedaktion)
            .GetFromJsonAsync<Stammdaten>("/v1/verwaltung/stammdaten");
        Assert.NotEmpty(voll!.Raeume);
    }

    [Theory]
    [InlineData("/v1/stammdaten")]
    [InlineData("/v1/mensen")]
    [InlineData("/v1/mensen/verzeichnisse")]
    [InlineData("/v1/meldungen")]
    public async Task Ungeschuetzte_Bereiche(string pfad)
    {
        var antwort = await factory.CreateClient().GetAsync(pfad);

        Assert.NotEqual(HttpStatusCode.Unauthorized, antwort.StatusCode);
        Assert.NotEqual(HttpStatusCode.Forbidden, antwort.StatusCode);
    }

    /// <summary>Damit künftig kein Endpunkt versehentlich offen bleibt.</summary>
    [Fact]
    public void Anonym_erreichbar_ist_nur_die_ausdrueckliche_Liste()
    {
        var endpunkte = factory.Services.GetServices<EndpointDataSource>()
            .SelectMany(q => q.Endpoints)
            .OfType<RouteEndpoint>()
            .Where(e => e.RoutePattern.RawText!.StartsWith("/v1/", StringComparison.Ordinal))
            .Select(e => (
                Name: $"{string.Join(",", e.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods)} {e.RoutePattern.RawText}",
                Anonym: e.Metadata.GetMetadata<IAllowAnonymous>() is not null
                        || e.Metadata.GetMetadata<IAuthorizeData>() is null,
                Richtlinien: e.Metadata.GetOrderedMetadata<IAuthorizeData>().Select(a => a.Policy).ToList()))
            .ToList();

        Assert.Equal(
            [
                "GET /v1/meldungen",
                "GET /v1/mensen",
                "GET /v1/mensen/verzeichnisse",
                "GET /v1/mensen/{mensaId}/oeffnungszeiten",
                "GET /v1/mensen/{mensaId}/speiseplan/{datum}",
                "GET /v1/mensen/{mensaId}/speiseplan/{datum}/bewertungen",
                "GET /v1/stammdaten",
            ],
            endpunkte.Where(e => e.Anonym).Select(e => e.Name).Order(StringComparer.Ordinal));

        // Die Annahme verlangt allein den Schlüssel des Abrufdienstes, und dieser
        // öffnet sonst nichts.
        Assert.Equal(
            ["PUT /v1/annahme/raumplan", "PUT /v1/annahme/stundenplan"],
            endpunkte.Where(e => e.Richtlinien.Contains(AnnahmeSchluessel.Schema))
                .Select(e => e.Name).Order(StringComparer.Ordinal));

        // Jede Richtlinie ist benannt; bloß ein Konto genügt nur dort, wo „konto" steht.
        Assert.All(endpunkte.Where(e => !e.Anonym), e => Assert.All(e.Richtlinien, r => Assert.NotNull(r)));

        Assert.Equal(
            [
                "DELETE /v1/bewertungen/{bewertungId:guid}",
                "DELETE /v1/konto/daten",
                "GET /v1/bewertungen",
                "POST /v1/bewertungen",
                "PUT /v1/bewertungen/{bewertungId:guid}",
            ],
            endpunkte.Where(e => e.Richtlinien.Contains(AuthSetup.KontoPolicy))
                .Select(e => e.Name).Order(StringComparer.Ordinal));

        Assert.Equal(
            Geschuetzt.Select(g => $"{g.Methode} {g.Muster}").Order(StringComparer.Ordinal),
            endpunkte.Where(e => !e.Anonym && e.Richtlinien.Contains(AuthSetup.Fb4AngehoerigePolicy))
                .Select(e => e.Name).Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task HTTP_Cache_Header_der_geschuetzten_Antwort()
    {
        var client = factory.CreateClientBerechtigt();

        var erste = await client.GetAsync("/v1/raeume");
        var anfrage = new HttpRequestMessage(HttpMethod.Get, "/v1/raeume");
        anfrage.Headers.TryAddWithoutValidation("If-None-Match", erste.Headers.ETag!.ToString());
        var zweite = await client.SendAsync(anfrage);

        Assert.Equal(HttpStatusCode.OK, erste.StatusCode);
        Assert.Equal(HttpStatusCode.NotModified, zweite.StatusCode);
        Assert.All([erste, zweite], a =>
        {
            Assert.True(a.Headers.CacheControl!.Private);
            Assert.True(a.Headers.CacheControl.NoCache);
        });
        Assert.False((await client.GetAsync("/v1/mensen")).Headers.CacheControl!.Private);
    }
}

/// <summary>
/// Requirement „Berechtigung „FB4-Angehörige" aus dem Identitätsanbieter"
/// (Capability <c>identity-and-moderation</c>).
/// </summary>
public class BerechtigungFb4AngehoerigeAusDemIdentitaetsanbieter
{
    [Theory]
    [InlineData("FB4-Studierende", HttpStatusCode.OK)]
    [InlineData("FSR-Redaktion", HttpStatusCode.OK)]
    [InlineData("Moderation", HttpStatusCode.OK)]
    [InlineData("Studierende", HttpStatusCode.Forbidden)]
    [InlineData("fb4-studierende", HttpStatusCode.Forbidden)]
    public async Task Gruppe_entscheidet_ueber_die_Berechtigung(string gruppe, HttpStatusCode status)
    {
        using var factory = new TestAppFactory();

        var antwort = await factory.CreateClientMitGruppen(gruppe).GetAsync("/v1/raeume");

        Assert.Equal(status, antwort.StatusCode);
    }

    [Fact]
    public async Task Gruppenname_ist_konfigurierbar()
    {
        using var basis = new TestAppFactory();
        var factory = basis.WithWebHostBuilder(b => b.UseSetting("Authentik:StudierendeGruppe", "Andere"));
        async Task<HttpStatusCode> Abruf(string gruppe)
        {
            var client = factory.CreateClient();
            client.DefaultRequestHeaders.Authorization = new("Bearer", basis.TokenMit(gruppe));
            return (await client.GetAsync("/v1/raeume")).StatusCode;
        }

        Assert.Equal(HttpStatusCode.OK, await Abruf("Andere"));
        Assert.Equal(HttpStatusCode.Forbidden, await Abruf(TestAppFactory.StudierendeGruppe));
    }
}

/// <summary>
/// Requirement „Kein Festhalten von Abrufen der Stundenplan- und Raumdaten"
/// (Capability <c>security-and-privacy</c>).
/// </summary>
public class KeinFesthaltenVonAbrufenDerStundenplanUndRaumdaten
{
    /// <summary>„konto-test" und „Testkonto" stehen im Prüf-Token.</summary>
    static void OhneKennung(string text)
    {
        Assert.DoesNotContain("konto-test", text, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Testkonto", text, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("eyJ", text);
    }

    [Fact]
    public async Task Abruf_der_Raumbelegung()
    {
        using var basis = new TestAppFactory();
        var sammler = new Protokollsammler();
        var client = basis.Anmelden(
            basis.WithWebHostBuilder(b => b.ConfigureLogging(l => l.AddProvider(sammler))).CreateClient());

        await client.GetAsync("/v1/raeume/A.E.01/belegung");

        Assert.NotEmpty(sammler.Zeilen);
        Assert.All(sammler.Zeilen, OhneKennung);
    }

    [Fact]
    public async Task Besetzt_Meldung_einer_angemeldeten_Person()
    {
        using var u = new BesetztMeldungUmgebung();

        Assert.Equal(HttpStatusCode.Accepted, (await u.Melden("A.E.01")).StatusCode);

        OhneKennung(JsonSerializer.Serialize(Assert.Single(u.Gespeichert())));
    }
}
