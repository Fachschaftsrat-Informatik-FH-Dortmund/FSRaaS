using System.Net;
using System.Net.Http.Json;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Tests.Infrastruktur;
using Xunit;

namespace Fb4.Backend.Tests;

/// <summary>Requirement „Auslieferung der Laufwege an Berechtigte" (Capability `backend-and-api`).</summary>
public class LaufwegeAuslieferungTests(TestAppFactory factory) : IClassFixture<TestAppFactory>
{
    async Task Pflegen(params Laufweg[] wege)
    {
        var redaktion = factory.CreateClientAls(Rolle.FsrRedaktion);
        var stand = await redaktion.GetAsync("/v1/verwaltung/laufwege");
        stand.EnsureSuccessStatusCode();
        var req = new HttpRequestMessage(HttpMethod.Put, "/v1/verwaltung/laufwege") { Content = JsonContent.Create(wege) };
        req.Headers.TryAddWithoutValidation("If-Match", stand.Headers.ETag!.Tag);
        (await redaktion.SendAsync(req)).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Auslieferung_der_Laufwege_an_Berechtigte_Abruf_liefert_alle_Eintraege()
    {
        await Pflegen(
            new Laufweg { VonRoomId = "C.E.40", NachRoomId = "TREPPE.C", Gewicht = 1.5m },
            new Laufweg { VonRoomId = "TREPPE.C", NachRoomId = "C.1.30", Gewicht = 2m });

        var response = await factory.CreateClientBerechtigt().GetAsync("/v1/raeume/laufwege");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var wege = await response.Content.ReadFromJsonAsync<List<Laufweg>>();
        Assert.Equal(2, wege!.Count);
        var erster = Assert.Single(wege, w => w.VonRoomId == "C.E.40");
        Assert.Equal("TREPPE.C", erster.NachRoomId);
        Assert.Equal(1.5m, erster.Gewicht);
    }

    [Fact]
    public async Task Auslieferung_der_Laufwege_an_Berechtigte_ohne_Pflege_leere_Liste()
    {
        await Pflegen();

        var response = await factory.CreateClientBerechtigt().GetAsync("/v1/raeume/laufwege");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Empty((await response.Content.ReadFromJsonAsync<List<Laufweg>>())!);
    }
}
