extern alias abruf;

using System.Net.Http.Json;
using System.Text.Json;
using abruf::Fb4.Abrufdienst;
using Fb4.Abrufdienst.Tests;
using Fb4.Backend.Tests.Infrastruktur;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Fb4.Backend.Tests;

/// <summary>Requirements „Stundenplan liefern" und „Raumtermine liefern" bis zum Lesepfad.</summary>
public class StundenplanUndRaumtermineLiefern
{
    [Fact]
    public async Task Der_Abrufdienst_liefert_an_das_Backend_und_die_Daten_sind_lesbar()
    {
        using var factory = Annahme.Start();
        var uhr = new SprungUhr(Annahme.Jetzt);
        var quelle = new QuellenStub(uhr) { Studiengaenge = [QuellenStub.Studiengang("XINF", "2030", 1)] };
        quelle.Plaene["XINF/1"] = [QuellenStub.Termin("Erfundene Grundlagen")];
        quelle.Raeume["XYZ1-Z.1.01"] = ("XYZ1 Z.1.01", "XYZ1",
        [
            QuellenStub.Raumtermin("Erfundene Grundlagen", Annahme.Heute, note: "gebucht von Testperson Niemand"),
            QuellenStub.Raumtermin("Prüfung 90001 Erfunden", Annahme.Heute.AddDays(60)),
        ]);

        var optionen = new AbrufOptionen(
            new Uri("https://quelle.test/"), new Uri("https://backend.test/v1/"), Lieferungen.Schluessel, []);
        var backend = factory.CreateClient();
        backend.BaseAddress = new Uri(backend.BaseAddress!, "v1/");
        var durchlauf = new Durchlauf(
            new FbwsClient(Netz.Client(optionen.QuelleUrl, Netz.QuelleTimeout, quelle), uhr, NullLogger<FbwsClient>.Instance),
            optionen, uhr, NullLogger<Durchlauf>.Instance);

        var ergebnis = await durchlauf.AusfuehrenAsync(
            new BackendClient(backend, Lieferungen.Schluessel, uhr, NullLogger<BackendClient>.Instance),
            CancellationToken.None);

        Assert.True(ergebnis.Erfolg);
        var client = factory.CreateClientBerechtigt();
        Task<JsonElement> Lesen(string pfad) => client.GetFromJsonAsync<JsonElement>(pfad);

        var studiengang = Assert.Single((await Lesen("/v1/stundenplan/studiengaenge"))
            .GetProperty("studiengaenge").EnumerateArray());
        Assert.Equal("XINF", studiengang.GetProperty("kurzname").GetString());
        var termin = Assert.Single((await Lesen("/v1/stundenplan/studiengaenge/XINF/termine"))
            .GetProperty("termine").EnumerateArray());
        Assert.Equal("0815", termin.GetProperty("timeBegin").GetString());

        Assert.Contains("Z.1.01", (await Lesen("/v1/raeume/uebersicht")).GetRawText());
        var belegung = await Lesen("/v1/raeume/Z.1.01/belegung?datum=2026-06-10");
        Assert.Single(belegung.GetProperty("termine").EnumerateArray());
        Assert.DoesNotContain("Niemand", belegung.GetRawText());
        Assert.Single((await Lesen("/v1/raumplan/termine")).GetProperty("termine").EnumerateArray());
        Assert.Contains("90001", (await Lesen("/v1/stundenplan/pruefungsplan")).GetRawText());
    }
}
