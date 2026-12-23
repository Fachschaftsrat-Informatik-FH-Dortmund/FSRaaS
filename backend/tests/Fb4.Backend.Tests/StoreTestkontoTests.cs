using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Infrastructure.Annahme;
using Fb4.Backend.Infrastructure.Auth;
using Fb4.Backend.Infrastructure.Raumplan;
using Fb4.Backend.Tests.Infrastruktur;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Fb4.Backend.Tests;

/// <summary>
/// Requirements „Beispieldaten für das Testkonto der Store-Prüfung" (Capability
/// <c>backend-and-api</c>) und „Testkonto der Store-Prüfung" (Capability
/// <c>identity-and-moderation</c>).
/// </summary>
public class BeispieldatenFuerDasTestkontoDerStorePruefung(TestAppFactory factory) : IClassFixture<TestAppFactory>
{
    // Mittwoch, 13. Januar 2027, 10:30 Uhr Ortszeit: Z.0.01 ist laut Vorlage belegt.
    static readonly DateTimeOffset Mittwoch = new(2027, 1, 13, 9, 30, 0, TimeSpan.Zero);

    static readonly string[] Lesepfade =
    [
        "/v1/raeume", "/v1/raeume/laufwege", "/v1/raeume/uebersicht", "/v1/raeume/Z.0.01/belegung",
        "/v1/raumplan/termine", "/v1/stundenplan/studiengaenge",
        "/v1/stundenplan/studiengaenge/BEISPIEL/termine", "/v1/stundenplan/pruefungsplan",
        "/v1/stundenplan/pruefungsplan/stand",
    ];

    (HttpClient Client, IServiceProvider Dienste) Testkonto(TestUhr uhr, params string[] weitereGruppen)
    {
        var fabrik = factory.WithWebHostBuilder(b => b.ConfigureTestServices(s =>
        {
            s.RemoveAll<TimeProvider>();
            s.AddSingleton<TimeProvider>(uhr);
        }));
        var client = fabrik.CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new("Bearer", factory.TokenMit(["Store-Pruefung", .. weitereGruppen]));
        return (client, fabrik.Services);
    }

    [Fact]
    public async Task Abruf_mit_echtem_Bestand()
    {
        var jetzt = DateTimeOffset.UtcNow;
        var heute = RaumplanAnnahme.Ortstag(jetzt);
        (await factory.CreateClient().Liefern("raumplan", Lieferungen.Raumplan(jetzt,
            Lieferungen.Raumtermin("A.E.01", "ECHT Vorlesung", heute.AddDays(1), "08:00", "09:30"),
            Lieferungen.Raumtermin("A.E.01", "Prüfung ECHT", heute.AddDays(2), "08:00", "09:30")))).EnsureSuccessStatusCode();
        (await factory.CreateClient().Liefern("stundenplan", Lieferungen.Stundenplan(jetzt,
            Lieferungen.Studiengang("ECHT", Lieferungen.Stundenplantermin("ECHT Vorlesung"))))).EnsureSuccessStatusCode();
        Assert.Contains("ECHT", await factory.CreateClientBerechtigt().GetStringAsync("/v1/stundenplan/studiengaenge"));

        // Auch mit zusätzlicher Gruppe der Studierenden.
        foreach (var client in new[]
                 {
                     factory.CreateClientMitGruppen("Store-Pruefung"),
                     factory.CreateClientMitGruppen("FB4-Studierende", "Store-Pruefung"),
                 })
            foreach (var pfad in Lesepfade)
            {
                var antwort = await client.GetAsync(pfad);
                var text = await antwort.Content.ReadAsStringAsync();

                Assert.True(antwort.StatusCode == HttpStatusCode.OK, $"{pfad}: {antwort.StatusCode}");
                Assert.DoesNotContain("ECHT", text);
                Assert.DoesNotContain("A.E.01", text);
                Assert.True(antwort.Headers.CacheControl!.NoStore);
            }

        Assert.Equal(HttpStatusCode.NotFound, (await factory.CreateClientMitGruppen("Store-Pruefung")
            .GetAsync("/v1/raeume/A.E.01/belegung")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await factory.CreateClientMitGruppen("Store-Pruefung")
            .GetAsync("/v1/stundenplan/studiengaenge/ECHT/termine")).StatusCode);
    }

    [Fact]
    public async Task Stimmige_Beispieldaten()
    {
        var (client, _) = Testkonto(new TestUhr(Mittwoch));
        var plan = (await client.GetFromJsonAsync<JsonElement>("/v1/stundenplan/studiengaenge/BEISPIEL/termine"))
            .GetProperty("termine").Deserialize<List<Stundenplantermin>>(JsonSerializerOptions.Web)!;
        var raeume = (await client.GetFromJsonAsync<JsonElement>("/v1/raeume")).EnumerateArray()
            .Select(r => r.GetProperty("roomId").GetString()!).ToList();
        Assert.All(plan, t => Assert.Contains(t.RoomId!, raeume));

        // Halbstündlich über eine Woche: belegt genau dann, wenn die Vorlage es sagt.
        for (var t = Mittwoch; t < Mittwoch.AddDays(7); t = t.AddMinutes(30))
        {
            var ort = t.AddHours(1); // Winterzeit
            var hhmm = ort.ToString("HHmm");
            var belegt = plan.Where(p => p.Weekday == ort.DayOfWeek.ToString()[..3]
                    && string.CompareOrdinal(p.TimeBegin, hhmm) <= 0 && string.CompareOrdinal(p.TimeEnd, hhmm) > 0)
                .Select(p => p.RoomId!).ToHashSet();
            var uebersicht = await client.GetFromJsonAsync<JsonElement>(
                "/v1/raeume/uebersicht?zeitpunkt=" + Uri.EscapeDataString(t.ToString("o")));

            Assert.All(uebersicht.GetProperty("raeume").EnumerateArray(), r =>
            {
                var raum = r.GetProperty("roomId").GetString()!;
                Assert.Equal(belegt.Contains(raum) ? "belegt" : "frei", r.GetProperty("zustand").GetString());
                // Jeder Raum der Vorlage hat binnen einer Woche einen nächsten Termin.
                Assert.NotEqual(JsonValueKind.Null, r.GetProperty(belegt.Contains(raum) ? "aktuellerTermin" : "naechsterTermin").ValueKind);
            });
        }

        var belegung = await client.GetFromJsonAsync<JsonElement>("/v1/raeume/Z.0.01/belegung?datum=2027-01-13");
        var termin = Assert.Single(belegung.GetProperty("termine").EnumerateArray());
        Assert.Equal(new DateTimeOffset(2027, 1, 13, 9, 15, 0, TimeSpan.Zero), termin.GetProperty("beginn").GetDateTimeOffset());
    }

    [Fact]
    public async Task Pruefungstermine_bleiben_stehen()
    {
        var uhr = new TestUhr(Mittwoch);
        var (client, _) = Testkonto(uhr);
        async Task<(string, string)> Lesen() => (
            (await client.GetFromJsonAsync<JsonElement>("/v1/stundenplan/pruefungsplan")).GetProperty("pruefungen").GetRawText(),
            await client.GetStringAsync("/v1/stundenplan/pruefungsplan/stand"));

        var erste = await Lesen();
        uhr.Jetzt = Mittwoch.AddDays(18);
        Assert.Equal(erste, await Lesen());

        var beginn = JsonDocument.Parse(erste.Item1).RootElement[0].GetProperty("beginn").GetDateTimeOffset();
        Assert.True(beginn > Mittwoch.AddDays(28));
        Assert.NotEqual(DayOfWeek.Sunday, beginn.DayOfWeek);
    }

    [Fact]
    public async Task Besetzt_Meldung_des_Testkontos()
    {
        var (client, dienste) = Testkonto(new TestUhr(Mittwoch));
        var id = Guid.NewGuid();
        HttpRequestMessage Meldung(string raum, HttpContent? rumpf) =>
            new(HttpMethod.Post, $"/v1/raeume/{raum}/besetzt-meldungen")
            {
                Content = rumpf,
                Headers = { { "Idempotency-Key", id.ToString() } },
            };

        var antwort = await client.SendAsync(Meldung("Z.0.01", JsonContent.Create(new { gemeldetAm = Mittwoch })));

        Assert.Equal(HttpStatusCode.Accepted, antwort.StatusCode);
        Assert.Equal(id, (await antwort.Content.ReadFromJsonAsync<BesetztMeldungQuittung>())!.MeldungId);
        using (var bereich = dienste.CreateScope())
            Assert.False(bereich.ServiceProvider.GetRequiredService<Fb4DbContext>().BesetztMeldungen.Any(m => m.Id == id));
        Assert.Equal(HttpStatusCode.NoContent,
            (await client.DeleteAsync($"/v1/raeume/Z.0.01/besetzt-meldungen/{id}")).StatusCode);

        Assert.Equal(HttpStatusCode.NotFound,
            (await client.SendAsync(Meldung("A.E.01", JsonContent.Create(new { gemeldetAm = Mittwoch })))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.SendAsync(Meldung("Z.0.01", null))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.SendAsync(
            Meldung("Z.0.01", new StringContent("{", null, "application/json")))).StatusCode);
    }

    [Theory]
    [InlineData("/v1/verwaltung/stammdaten")]
    [InlineData("/v1/verwaltung/laufwege")]
    [InlineData("/v1/verwaltung/rollen")]
    public async Task Testkonto_mit_weiterer_Gruppe(string pfad)
    {
        var client = factory.CreateClientMitGruppen("FSR-Redaktion", "Moderation", "Store-Pruefung");

        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(pfad)).StatusCode);
    }

    /// <summary>Damit ein neuer geschützter Endpunkt bewusst Beispieldaten bekommt oder hier auffällt.</summary>
    [Fact]
    public async Task Jeder_geschuetzte_Lesepfad_hat_Beispieldaten()
    {
        var geschuetzt = factory.Services.GetServices<EndpointDataSource>().SelectMany(q => q.Endpoints).OfType<RouteEndpoint>()
            .Where(e => e.Metadata.GetOrderedMetadata<IAuthorizeData>().Any(a => a.Policy == AuthSetup.Fb4AngehoerigePolicy)
                && e.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods.Contains("GET"))
            .Select(e => e.RoutePattern.RawText!.Replace("{roomId}", "Z.0.01").Replace("{kurzname}", "BEISPIEL"));

        Assert.Equal(Lesepfade.Order(StringComparer.Ordinal), geschuetzt.Order(StringComparer.Ordinal));
        // Ohne die Gruppe bleibt der Weg zu; Beispieldaten sind kein Ersatz für die Anmeldung.
        Assert.Equal(HttpStatusCode.Forbidden, (await factory.CreateClientMitGruppen().GetAsync("/v1/raeume")).StatusCode);
    }
}
