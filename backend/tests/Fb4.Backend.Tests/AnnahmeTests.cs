using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Endpoints;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Infrastructure.Annahme;
using Fb4.Backend.Infrastructure.Raumplan;
using Fb4.Backend.Tests.Infrastruktur;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Fb4.Backend.Tests;

/// <summary>Gemeinsames für die Annahme-Tests.</summary>
static class Annahme
{
    // Mittwoch, 2026-06-10, 10:00 Ortszeit (08:00 UTC).
    public static readonly DateTimeOffset Jetzt = new(2026, 6, 10, 8, 0, 0, TimeSpan.Zero);
    public static readonly DateOnly Heute = new(2026, 6, 10);

    public static TestAppFactory Start()
    {
        var factory = new TestAppFactory();
        factory.Uhr.Jetzt = Jetzt;
        return factory;
    }

    public static object Termin(string name, string roomId = "A.E.01", int tag = 0, string beginn = "10:00", string ende = "11:30") =>
        Lieferungen.Raumtermin(roomId, name, Heute.AddDays(tag), beginn, ende, studentSet: "A-P");

    public static Dictionary<string, object?> Raumplan(params object[] termine) => Lieferungen.Raumplan(Jetzt, termine);

    public static Dictionary<string, object?> Grundplan() =>
        Raumplan(Termin("Datenbanken"), Termin("Prüfung 42012 Programmieren", "B.1.01", tag: 60));

    public static T Mit<T>(this TestAppFactory factory, Func<Fb4DbContext, T> abfrage)
    {
        using var scope = factory.NewScope();
        return abfrage(scope.ServiceProvider.GetRequiredService<Fb4DbContext>());
    }

    /// <summary>Alles, was eine Lieferung ändern kann.</summary>
    public static string Bestand(this TestAppFactory factory) => factory.Mit(db => JsonSerializer.Serialize(new object[]
    {
        db.RaumplanTermine.AsNoTracking().AsEnumerable().Select(t => $"{t.RoomId} {t.Name} {t.Beginn:o}").Order().ToList(),
        db.RaumplanRaeume.AsNoTracking().Select(r => r.RoomId).AsEnumerable().Order().ToList(),
        db.Pruefungstermine.AsNoTracking().AsEnumerable().Select(p => $"{p.Name} {p.Beginn:o}").Order().ToList(),
        db.StundenplanStudiengaenge.AsNoTracking().AsEnumerable().Select(s => s.Kurzname + s.Termine).Order().ToList(),
        db.RaumplanStand.AsNoTracking().Select(s => s.AbgerufenAm).FirstOrDefault()!,
        db.PruefungsbestandStand.AsNoTracking().Select(s => s.AbgerufenAm).FirstOrDefault()!,
        db.StundenplanStand.AsNoTracking().Select(s => s.AbgerufenAm).FirstOrDefault()!,
    }));

    public static async Task Erwarte(HttpResponseMessage antwort, HttpStatusCode status, string code)
    {
        var rumpf = await antwort.Content.ReadAsStringAsync();
        Assert.True(status == antwort.StatusCode, $"{(int)antwort.StatusCode}: {rumpf}");
        Assert.Equal("application/problem+json", antwort.Content.Headers.ContentType?.MediaType);
        Assert.Equal(code, JsonDocument.Parse(rumpf).RootElement.GetProperty("code").GetString());
    }

    public static async Task Angenommen(Task<HttpResponseMessage> senden)
    {
        var antwort = await senden;
        Assert.True(HttpStatusCode.NoContent == antwort.StatusCode, await antwort.Content.ReadAsStringAsync());
    }

    public static Task Unplausibel(HttpResponseMessage antwort) =>
        Erwarte(antwort, HttpStatusCode.UnprocessableEntity, "lieferung_unplausibel");
}

public class AnnahmeVonHochschuldatenNurMitEigenemSchluessel
{
    [Theory]
    [InlineData("raumplan", null)]
    [InlineData("raumplan", "")]
    [InlineData("raumplan", "falsch")]
    [InlineData("stundenplan", null)]
    [InlineData("stundenplan", "falsch")]
    public async Task Falscher_Schluessel(string art, string? schluessel)
    {
        using var factory = Annahme.Start();
        var vorher = factory.Bestand();

        // Ein kaputter Rumpf belegt: Ohne Schlüssel wird er gar nicht erst gelesen.
        var antwort = await factory.CreateClient().Senden(art, new StringContent("{kaputt"), schluessel);

        await Annahme.Erwarte(antwort, HttpStatusCode.Unauthorized, "schluessel_ungueltig");
        Assert.Equal(vorher, factory.Bestand());
    }

    [Fact]
    public async Task Schluessel_zum_Lesen_verwendet()
    {
        using var factory = Annahme.Start();
        var client = factory.CreateClient();
        await Annahme.Angenommen(client.Liefern("raumplan", Annahme.Grundplan()));
        client.DefaultRequestHeaders.Add(AnnahmeSchluessel.Kopf, Lieferungen.Schluessel);

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/v1/raeume/uebersicht")).StatusCode);
    }

    [Theory]
    [InlineData("FSR-Redaktion")]
    [InlineData("Moderation")]
    [InlineData(TestAppFactory.StudierendeGruppe)]
    public async Task Benutzerkonto_liefert(string gruppe)
    {
        using var factory = Annahme.Start();
        var client = factory.CreateClientMitGruppen(gruppe);

        var antwort = await client.Liefern("raumplan", Annahme.Grundplan(), schluessel: null);

        await Annahme.Erwarte(antwort, HttpStatusCode.Unauthorized, "schluessel_ungueltig");
    }

    [Theory]
    [InlineData("", "")]
    [InlineData("", Lieferungen.Schluessel)]
    [InlineData("kein-hash", Lieferungen.Schluessel)]
    [InlineData("abcd", Lieferungen.Schluessel)]
    public async Task Kein_Schluessel_konfiguriert(string hash, string schluessel)
    {
        using var basis = Annahme.Start();
        var client = basis.WithWebHostBuilder(b => b.UseSetting(AnnahmeSchluessel.HashSchluessel, hash)).CreateClient();

        var antwort = await client.Liefern("raumplan", Annahme.Grundplan(), schluessel);

        await Annahme.Erwarte(antwort, HttpStatusCode.Unauthorized, "schluessel_ungueltig");
    }

    [Fact]
    public async Task Hash_in_Grossbuchstaben_gilt_und_der_Schluessel_wird_nicht_protokolliert()
    {
        using var basis = Annahme.Start();
        var sammler = new Protokollsammler();
        var client = basis.WithWebHostBuilder(b => b
            .UseSetting(AnnahmeSchluessel.HashSchluessel, Lieferungen.Hash(Lieferungen.Schluessel).ToUpperInvariant())
            .ConfigureLogging(l => l.AddProvider(sammler).SetMinimumLevel(LogLevel.Trace))).CreateClient();

        await Annahme.Angenommen(client.Liefern("raumplan", Annahme.Grundplan()));
        await client.Liefern("raumplan", Annahme.Grundplan(), "falscher-schluessel");

        Assert.NotEmpty(sammler.Zeilen);
        Assert.All(sammler.Zeilen, z =>
        {
            Assert.DoesNotContain(Lieferungen.Schluessel, z);
            Assert.DoesNotContain("falscher-schluessel", z);
        });
    }

    [Fact]
    public async Task Eigener_Zaehler_der_Ratenbegrenzung()
    {
        using var basis = Annahme.Start();
        var client = basis.WithWebHostBuilder(b => b.UseSetting($"{Ratenbegrenzung.Abschnitt}:Anzahl", "1")).CreateClient();

        await Annahme.Angenommen(client.Liefern("raumplan", Annahme.Grundplan()));
        var zweite = await client.Liefern("raumplan", Annahme.Grundplan());

        Assert.Equal(HttpStatusCode.TooManyRequests, zweite.StatusCode);
    }

    [Theory]
    [InlineData("raumplan")]
    [InlineData("stundenplan")]
    public async Task Zu_grosser_Rumpf(string art)
    {
        using var factory = Annahme.Start();
        var rumpf = new ByteArrayContent(new byte[AnnahmeEndpoints.MaxBytes + 1]);

        var antwort = await factory.CreateClient().Senden(art, rumpf);

        await Annahme.Erwarte(antwort, HttpStatusCode.RequestEntityTooLarge, "lieferung_zu_gross");
    }

    [Theory]
    [InlineData("raumplan", "")]
    [InlineData("raumplan", "{kaputt")]
    [InlineData("raumplan", "null")]
    [InlineData("raumplan", "[]")]
    [InlineData("raumplan", """{"abgerufenAm":"gestern"}""")]
    [InlineData("stundenplan", """{"studiengaenge":{}}""")]
    [InlineData("stundenplan", """{"abgerufenAm":"2026-06-10T08:00:00Z","studiengaenge":[{"studiengang":{"kurzname":5}}]}""")]
    [InlineData("stundenplan", """{"abgerufenAm":"2026-06-10T08:00:00Z","studiengaenge":[{"studiengang":{"kurzname":"\ud800"}}]}""")]
    public async Task Kaputtes_JSON(string art, string rumpf)
    {
        using var factory = Annahme.Start();

        var antwort = await factory.CreateClient().Senden(art, new StringContent(rumpf, Encoding.UTF8, "application/json"));

        await Annahme.Erwarte(antwort, HttpStatusCode.BadRequest, "lieferung_unlesbar");
    }

    [Theory]
    [InlineData("raumplan", "{}")]
    [InlineData("raumplan", """{"abgerufenAm":null,"von":null,"bis":null,"raeume":null,"termine":null}""")]
    [InlineData("raumplan", """{"abgerufenAm":"2026-06-10T08:00:00Z","von":"2026-06-10","bis":"2027-06-10","raeume":[null],"termine":[null]}""")]
    [InlineData("raumplan", """{"abgerufenAm":"2026-06-10T08:00:00Z","von":"2026-06-10","bis":"2027-06-10","raeume":["A.E.01"],"termine":null}""")]
    [InlineData("stundenplan", "{}")]
    [InlineData("stundenplan", """{"abgerufenAm":"2026-06-10T08:00:00Z","studiengaenge":[null]}""")]
    [InlineData("stundenplan", """{"abgerufenAm":"2026-06-10T08:00:00Z","studiengaenge":[{"studiengang":null,"termine":[]}]}""")]
    [InlineData("stundenplan", """{"abgerufenAm":"2026-06-10T08:00:00Z","studiengaenge":[{"studiengang":{"kurzname":null,"name":null},"termine":[]}]}""")]
    [InlineData("stundenplan", """{"abgerufenAm":"2026-06-10T08:00:00Z","studiengaenge":[{"studiengang":{"kurzname":"A","name":"A"},"termine":null}]}""")]
    public async Task Fehlende_Pflichtstruktur(string art, string rumpf)
    {
        using var factory = Annahme.Start();

        var antwort = await factory.CreateClient().Senden(art, new StringContent(rumpf, Encoding.UTF8, "application/json"));

        await Annahme.Unplausibel(antwort);
    }
}

public class RaumtermineDesAbrufdienstesAnnehmen
{
    [Fact]
    public async Task Vollstaendige_Lieferung()
    {
        using var factory = Annahme.Start();
        var client = factory.CreateClient();
        await Annahme.Angenommen(client.Liefern("raumplan", Annahme.Raumplan(Annahme.Termin("Alt", "C.E.44"))));

        factory.Uhr.Jetzt = Annahme.Jetzt.AddHours(1);
        var neu = Lieferungen.Raumplan(Annahme.Jetzt.AddHours(1),
            Annahme.Termin("Datenbanken"),
            Annahme.Termin("Später", tag: 27), Annahme.Termin("Zu spät für den Zwischenspeicher", tag: 28));
        await Annahme.Angenommen(client.Liefern("raumplan", neu));

        Assert.Equal(["Datenbanken", "Später"],
            factory.Mit(db => db.RaumplanTermine.OrderBy(t => t.Beginn).Select(t => t.Name).ToList()));
        Assert.Equal(["A.E.01", "B.1.01", "C.E.44", "Online"],
            factory.Mit(db => db.RaumplanRaeume.Select(r => r.RoomId).ToList()).Order(StringComparer.Ordinal));
        Assert.Equal(Annahme.Jetzt.AddHours(1), factory.Mit(db => db.RaumplanStand.Single().AbgerufenAm));
        var eintrag = factory.Mit(db => db.RaumplanTermine.OrderBy(t => t.Beginn).First());
        Assert.Equal(("Wed", "1000", "1130", "Prof. Beispiel", null),
            (eintrag.Weekday, eintrag.TimeBegin, eintrag.TimeEnd, eintrag.Lehrende, eintrag.Note));
        Assert.Equal(TimeSpan.Zero, eintrag.Beginn.Offset);
    }

    [Fact]
    public async Task Wiederholte_und_gleichzeitige_Lieferungen_verdoppeln_nichts()
    {
        using var factory = Annahme.Start();
        var client = factory.CreateClient();

        var antworten = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => client.Liefern("raumplan", Annahme.Grundplan())));

        Assert.All(antworten, a => Assert.Equal(HttpStatusCode.NoContent, a.StatusCode));
        Assert.Equal(1, factory.Mit(db => db.RaumplanTermine.Count()));
        Assert.Equal(1, factory.Mit(db => db.Pruefungstermine.Count()));
        Assert.Equal(4, factory.Mit(db => db.RaumplanRaeume.Count()));
    }

    [Theory]
    [InlineData(0, 181)]
    [InlineData(1, 250)]
    public async Task Zeitraum_zu_kurz(int vonTage, int bisTage)
    {
        using var factory = Annahme.Start();
        var client = factory.CreateClient();
        await Annahme.Angenommen(client.Liefern("raumplan", Annahme.Grundplan()));
        var vorher = factory.Bestand();

        var lieferung = Annahme.Raumplan(Annahme.Termin("Neu", tag: 1));
        lieferung["von"] = Annahme.Heute.AddDays(vonTage).ToString("yyyy-MM-dd");
        lieferung["bis"] = Annahme.Heute.AddDays(bisTage).ToString("yyyy-MM-dd");

        await Annahme.Unplausibel(await client.Liefern("raumplan", lieferung));
        Assert.Equal(vorher, factory.Bestand());
    }

    [Fact]
    public async Task Leere_Lieferung_bei_gefuelltem_Zwischenspeicher()
    {
        using var factory = Annahme.Start();
        var client = factory.CreateClient();
        await Annahme.Angenommen(client.Liefern("raumplan", Annahme.Grundplan()));
        var vorher = factory.Bestand();

        await Annahme.Unplausibel(await client.Liefern("raumplan", Annahme.Raumplan()));
        // Nur Vergangenes zählt ebenso wenig.
        await Annahme.Unplausibel(await client.Liefern("raumplan", new Dictionary<string, object?>(
            Annahme.Raumplan(Annahme.Termin("Gestern", tag: -1))) { ["von"] = "2026-06-01" }));

        Assert.Equal(vorher, factory.Bestand());
    }

    [Fact]
    public async Task Keine_Raeume()
    {
        using var factory = Annahme.Start();
        var lieferung = Annahme.Grundplan();
        lieferung["raeume"] = new[] { "*", " " };

        await Annahme.Unplausibel(await factory.CreateClient().Liefern("raumplan", lieferung));
        Assert.Equal(0, factory.Mit(db => db.RaumplanTermine.Count()));
    }

    [Fact]
    public async Task Aeltere_Lieferung()
    {
        using var factory = Annahme.Start();
        var client = factory.CreateClient();
        await Annahme.Angenommen(client.Liefern("raumplan", Annahme.Grundplan()));
        var vorher = factory.Bestand();

        var alt = Lieferungen.Raumplan(Annahme.Jetzt.AddMinutes(-1), Annahme.Termin("Alt"));

        await Annahme.Unplausibel(await client.Liefern("raumplan", alt));
        Assert.Equal(vorher, factory.Bestand());
    }

    [Fact]
    public async Task Abrufzeitpunkt_in_der_Zukunft()
    {
        using var factory = Annahme.Start();
        var client = factory.CreateClient();
        var lieferung = Annahme.Grundplan();

        lieferung["abgerufenAm"] = Annahme.Jetzt.AddMinutes(6);
        await Annahme.Unplausibel(await client.Liefern("raumplan", lieferung));

        lieferung["abgerufenAm"] = Annahme.Jetzt.AddMinutes(4);
        await Annahme.Angenommen(client.Liefern("raumplan", lieferung));
    }

    [Fact]
    public async Task Raum_aus_dem_Namensfeld()
    {
        using var factory = Annahme.Start();

        await Annahme.Angenommen(factory.CreateClient().Liefern("raumplan", Annahme.Raumplan(
            Annahme.Termin("IT-Landschaft (in den Räumen C.3.34 und C.3.32)", "*"))));

        Assert.Equal(["C.3.32", "C.3.34"],
            factory.Mit(db => db.RaumplanTermine.Select(t => t.RoomId).ToList()).Order());
    }

    [Fact]
    public async Task Buchungsvermerk_wird_nicht_gespeichert()
    {
        using var factory = Annahme.Start();
        // description steht nicht im Vertrag und kann Klarnamen tragen (INT-009).
        var termin = JsonSerializer.Deserialize<JsonElement>(
            """{"roomId":"A.E.01","datum":"2026-06-10","beginn":"10:00","ende":"11:00","bezeichnung":"Datenbanken","description":"gebucht von Erika Mustermann"}""");

        await Annahme.Angenommen(factory.CreateClient().Liefern("raumplan", Annahme.Raumplan(termin)));

        Assert.DoesNotContain("Mustermann", factory.Mit(db => JsonSerializer.Serialize(db.RaumplanTermine.ToList())));
    }

    [Theory]
    [InlineData("""{"roomId":"A.E.01","datum":"2026-06-11","beginn":"11:00","ende":"10:00","bezeichnung":"x"}""")]
    [InlineData("""{"roomId":"A.E.01","datum":"2026-06-11","beginn":"10:00","ende":"10:00","bezeichnung":"x"}""")]
    [InlineData("""{"roomId":"A.E.01","datum":"2026-06-11","beginn":"25:00","ende":"26:00","bezeichnung":"x"}""")]
    [InlineData("""{"roomId":"A.E.01","datum":"2026-06-31","beginn":"10:00","ende":"11:00","bezeichnung":"x"}""")]
    [InlineData("""{"roomId":"A.E.01","datum":"2027-06-11","beginn":"10:00","ende":"11:00","bezeichnung":"x"}""")]
    [InlineData("""{"roomId":"A.E.01","datum":"2026-06-11","beginn":1000,"ende":"11:00","bezeichnung":"x"}""")]
    [InlineData("""{"roomId":null,"datum":"2026-06-11","beginn":"10:00","ende":"11:00","bezeichnung":"x"}""")]
    [InlineData("""{"roomId":"A.E.01","datum":"2026-06-11","beginn":"10:00","ende":"11:00"}""")]
    [InlineData("""{"roomId":"A.E.01","datum":"2026-06-11","beginn":"10:00","ende":"11:00","bezeichnung":"a\u0000b"}""")]
    [InlineData("""{"roomId":"A.E.01","datum":"2026-06-11","beginn":"10:00","ende":"11:00","bezeichnung":"x","note":7}""")]
    [InlineData("null")]
    public async Task Termin_ohne_auswertbare_Zeitangabe(string kaputt)
    {
        using var basis = Annahme.Start();
        var sammler = new Protokollsammler();
        var client = basis.WithWebHostBuilder(b => b.ConfigureLogging(l => l.AddProvider(sammler))).CreateClient();

        await Annahme.Angenommen(client.Liefern("raumplan",
            Annahme.Raumplan(JsonSerializer.Deserialize<JsonElement>(kaputt), Annahme.Termin("Datenbanken"))));

        Assert.Equal("Datenbanken", basis.Mit(db => db.RaumplanTermine.Single().Name));
        Assert.Contains(sammler.Zeilen, z => z.Contains("übersprungen") && z.Contains("termine[0]"));
    }

    [Fact]
    public async Task Zeitumstellung()
    {
        // Sommerzeit 2027 beginnt am 28. März; 02:30 gibt es an dem Tag nicht.
        using var factory = new TestAppFactory();
        var jetzt = new DateTimeOffset(2027, 3, 26, 8, 0, 0, TimeSpan.Zero);
        factory.Uhr.Jetzt = jetzt;
        object Am(string name, int tag, string beginn, string ende) =>
            Lieferungen.Raumtermin("A.E.01", name, new DateOnly(2027, 3, tag), beginn, ende);

        await Annahme.Angenommen(factory.CreateClient().Liefern("raumplan", Lieferungen.Raumplan(jetzt,
            Am("Davor", 27, "10:00", "11:30"), Am("Lücke", 28, "02:30", "04:00"), Am("Danach", 29, "10:00", "11:30"))));

        var client = factory.CreateClientBerechtigt();
        async Task<Raumtermin> Belegung(int tag) => Assert.Single((await client.GetFromJsonAsync<Tag>(
            $"/v1/raeume/A.E.01/belegung?datum=2027-03-{tag}"))!.Termine);
        Assert.Equal(new DateTimeOffset(2027, 3, 27, 10, 0, 0, TimeSpan.FromHours(1)), (await Belegung(27)).Beginn);
        Assert.Equal(new DateTimeOffset(2027, 3, 29, 10, 0, 0, TimeSpan.FromHours(2)), (await Belegung(29)).Beginn);
        var termine = await client.GetFromJsonAsync<JsonElement>("/v1/raumplan/termine");
        Assert.All(termine.GetProperty("termine").EnumerateArray(), t => Assert.Equal("1000", t.GetProperty("beginn").GetString()));
        Assert.Equal(2, factory.Mit(db => db.RaumplanTermine.Count()));
    }

    sealed record Tag(List<Raumtermin> Termine);
}

public class StundenplandatenAnnehmenUndAusliefern
{
    sealed record Liste(List<Studiengang> Studiengaenge, StandAlter StandAlter);
    sealed record Termine(
        [property: System.Text.Json.Serialization.JsonPropertyName("termine")] List<Stundenplantermin> Eintraege,
        StandAlter StandAlter);

    static object Grundbestand() => Lieferungen.Stundenplan(Annahme.Jetzt,
        Lieferungen.Studiengang("INPBPI",
            Lieferungen.Stundenplantermin("Datenbanken", grade: "2", studentSet: "A-P"),
            Lieferungen.Stundenplantermin("Softwaretechnik", "Tue", grade: "4", studentSet: "C5-E")),
        Lieferungen.Studiengang("Blockwoche1"));

    static async Task<(TestAppFactory, HttpClient)> Geliefert(object? lieferung = null)
    {
        var factory = Annahme.Start();
        await Annahme.Angenommen(factory.CreateClient().Liefern("stundenplan", lieferung ?? Grundbestand()));
        return (factory, factory.CreateClientBerechtigt());
    }

    [Fact]
    public async Task Studiengaenge_abrufen()
    {
        var (factory, client) = await Geliefert();
        using var _ = factory;

        var antwort = await client.GetFromJsonAsync<Liste>("/v1/stundenplan/studiengaenge");

        Assert.Equal(["Blockwoche1", "INPBPI"], antwort!.Studiengaenge.Select(s => s.Kurzname));
        var s = antwort.Studiengaenge[1];
        Assert.Equal(("Studiengang INPBPI", "2019"), (s.Name, s.Po));
        Assert.Equal(["2", "4"], s.Fachsemester);
        Assert.Equal(Annahme.Jetzt, antwort.StandAlter.AbgerufenAm);
        Assert.True(antwort.StandAlter.QuelleErreichbar);
    }

    [Fact]
    public async Task Termine_eines_Studiengangs()
    {
        var (factory, client) = await Geliefert();
        using var _ = factory;

        var antwort = await client.GetFromJsonAsync<Termine>("/v1/stundenplan/studiengaenge/INPBPI/termine");

        Assert.Equal(["Datenbanken", "Softwaretechnik"], antwort!.Eintraege.Select(t => t.Name));
        Assert.Equal(["A-P", "C5-E"], antwort.Eintraege.Select(t => t.StudentSet));
        Assert.Equal(["2", "4"], antwort.Eintraege.Select(t => t.Grade));
        Assert.Equal(("42012", "A.E.01", "0800"),
            (antwort.Eintraege[0].CourseId, antwort.Eintraege[0].RoomId, antwort.Eintraege[0].TimeBegin));
    }

    [Fact]
    public async Task Studiengang_ohne_Termine()
    {
        var (factory, client) = await Geliefert();
        using var _ = factory;

        var antwort = await client.GetFromJsonAsync<Termine>("/v1/stundenplan/studiengaenge/Blockwoche1/termine");

        Assert.Empty(antwort!.Eintraege);
    }

    [Fact]
    public async Task Unbekannter_Studiengang()
    {
        var (factory, client) = await Geliefert();
        using var _ = factory;

        var antwort = await client.GetAsync("/v1/stundenplan/studiengaenge/GIBTSNICHT/termine");

        await Annahme.Erwarte(antwort, HttpStatusCode.NotFound, "studiengang_unbekannt");
    }

    [Theory]
    [InlineData("/v1/stundenplan/studiengaenge")]
    [InlineData("/v1/stundenplan/studiengaenge/INPBPI/termine")]
    public async Task Noch_keine_Lieferung(string pfad)
    {
        using var factory = Annahme.Start();

        var antwort = await factory.CreateClientBerechtigt().GetAsync(pfad);

        await Annahme.Erwarte(antwort, HttpStatusCode.ServiceUnavailable, "stundenplan_nicht_verfuegbar");
    }

    [Theory]
    [InlineData("WFPB *")]
    [InlineData("INF/WI")]
    [InlineData("Ü+Ä?#1")]
    [InlineData("100% A.B:C")]
    public async Task Kurzname_mit_Sonderzeichen(string kurzname)
    {
        var (factory, client) = await Geliefert(Lieferungen.Stundenplan(Annahme.Jetzt,
            Lieferungen.Studiengang(kurzname, Lieferungen.Stundenplantermin("Datenbanken"))));
        using var _ = factory;

        var antwort = await client.GetFromJsonAsync<Termine>(
            $"/v1/stundenplan/studiengaenge/{Uri.EscapeDataString(kurzname)}/termine");

        Assert.Single(antwort!.Eintraege);
    }

    [Fact]
    public async Task Lieferung_ohne_Termine()
    {
        var (factory, _) = await Geliefert();
        using var __ = factory;
        var vorher = factory.Bestand();

        var antwort = await factory.CreateClient().Liefern("stundenplan",
            Lieferungen.Stundenplan(Annahme.Jetzt, Lieferungen.Studiengang("INPBPI")));

        await Annahme.Unplausibel(antwort);
        Assert.Equal(vorher, factory.Bestand());
    }

    [Fact]
    public async Task Unplausible_Lieferungen_behalten_den_Bestand()
    {
        var (factory, _) = await Geliefert();
        using var __ = factory;
        var client = factory.CreateClient();
        var vorher = factory.Bestand();
        var termin = Lieferungen.Stundenplantermin("Neu");
        object[] studiengang = [Lieferungen.Studiengang("INPBPI", termin)];

        object[] unplausibel =
        [
            Lieferungen.Stundenplan(Annahme.Jetzt),
            Lieferungen.Stundenplan(Annahme.Jetzt, [.. studiengang, .. studiengang]),
            Lieferungen.Stundenplan(Annahme.Jetzt.AddMinutes(6), studiengang),
            Lieferungen.Stundenplan(Annahme.Jetzt.AddMinutes(-1), studiengang),
        ];
        foreach (var lieferung in unplausibel)
            await Annahme.Unplausibel(await client.Liefern("stundenplan", lieferung));

        Assert.Equal(vorher, factory.Bestand());
    }

    [Fact]
    public async Task Neue_Lieferung_ersetzt_den_ganzen_Bestand()
    {
        var (factory, client) = await Geliefert();
        using var _ = factory;

        // Gleicher Abrufzeitpunkt: eine Wiederholung ist erlaubt.
        await Annahme.Angenommen(factory.CreateClient().Liefern("stundenplan", Grundbestand()));
        await Annahme.Angenommen(factory.CreateClient().Liefern("stundenplan", Lieferungen.Stundenplan(Annahme.Jetzt,
            Lieferungen.Studiengang("INPBPI", Lieferungen.Stundenplantermin("Neu")))));

        var liste = await client.GetFromJsonAsync<Liste>("/v1/stundenplan/studiengaenge");
        Assert.Equal("INPBPI", Assert.Single(liste!.Studiengaenge).Kurzname);
        var termine = await client.GetFromJsonAsync<Termine>("/v1/stundenplan/studiengaenge/INPBPI/termine");
        Assert.Equal("Neu", Assert.Single(termine!.Eintraege).Name);
    }

    [Fact]
    public async Task Unbrauchbare_Termine_werden_uebersprungen()
    {
        using var basis = Annahme.Start();
        var sammler = new Protokollsammler();
        var factory = basis.WithWebHostBuilder(b => b.ConfigureLogging(l => l.AddProvider(sammler)));
        object[] termine =
        [
            Lieferungen.Stundenplantermin("Gut"),
            Lieferungen.Stundenplantermin(""),
            Lieferungen.Stundenplantermin("Wochentag", "Montag"),
            Lieferungen.Stundenplantermin("Uhrzeit", timeBegin: "800"),
            Lieferungen.Stundenplantermin("Stunde", timeEnd: "2500"),
            Lieferungen.Stundenplantermin("Rückwärts", timeBegin: "1000", timeEnd: "0900"),
            new { name = "Ohne Art", studentSet = "A", weekday = "Mon", timeBegin = "0800", timeEnd = "0900" },
            new { name = 5 },
            "kein Objekt",
        ];

        await Annahme.Angenommen(factory.CreateClient().Liefern("stundenplan",
            Lieferungen.Stundenplan(Annahme.Jetzt, Lieferungen.Studiengang("INPBPI", termine))));

        var gespeichert = basis.Mit(db => db.StundenplanStudiengaenge.Single().Termine);
        Assert.Equal("Gut", Assert.Single(JsonDocument.Parse(gespeichert).RootElement.EnumerateArray()).GetProperty("name").GetString());
        Assert.Contains(sammler.Zeilen, z => z.StartsWith("8 unbrauchbare") && z.Contains("INPBPI[1]"));
    }
}

public class AusbleibendeLieferungenErkennen
{
    static async Task<TestAppFactory> Geliefert()
    {
        var factory = Annahme.Start();
        var client = factory.CreateClient();
        await Annahme.Angenommen(client.Liefern("raumplan", Annahme.Grundplan()));
        await Annahme.Angenommen(client.Liefern("stundenplan", Lieferungen.Stundenplan(Annahme.Jetzt,
            Lieferungen.Studiengang("INPBPI", Lieferungen.Stundenplantermin("Datenbanken")))));
        return factory;
    }

    static async Task<JsonElement> Lauf(TestAppFactory factory, AnnahmeUeberwachungJob job)
    {
        using var abbruch = new CancellationTokenSource();
        await job.StartAsync(abbruch.Token);
        var jobs = factory.Services.GetRequiredService<JobStatusRegistry>();
        for (var i = 0; i < 500 && jobs.Snapshot().Count == 0; i++) await Task.Delay(10);
        await job.StopAsync(default);

        var health = await factory.CreateClient().GetFromJsonAsync<JsonElement>("/health");
        return Assert.Single(health.GetProperty("jobs").EnumerateArray());
    }

    static AnnahmeUeberwachungJob Job(TestAppFactory factory, ILogger<AnnahmeUeberwachungJob>? logger = null,
        string? hash = null) => new(
        factory.Services.GetRequiredService<IServiceScopeFactory>(),
        new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?> { [AnnahmeSchluessel.HashSchluessel] = hash ?? Lieferungen.Hash("x") }).Build(),
        factory.Uhr,
        factory.Services.GetRequiredService<JobStatusRegistry>(),
        logger ?? NullLogger<AnnahmeUeberwachungJob>.Instance);

    [Theory]
    [InlineData("/v1/raeume/uebersicht")]
    [InlineData("/v1/raeume/A.E.01/belegung")]
    [InlineData("/v1/raumplan/termine")]
    [InlineData("/v1/stundenplan/pruefungsplan")]
    [InlineData("/v1/stundenplan/studiengaenge")]
    [InlineData("/v1/stundenplan/studiengaenge/INPBPI/termine")]
    public async Task Abrufdienst_faellt_kurz_aus(string pfad)
    {
        using var factory = await Geliefert();
        var client = factory.CreateClientBerechtigt();
        factory.Uhr.Jetzt = Annahme.Jetzt.AddHours(3);
        var frisch = await client.GetAsync(pfad);
        Assert.True((await frisch.Content.ReadFromJsonAsync<JsonElement>())
            .GetProperty("standAlter").GetProperty("quelleErreichbar").GetBoolean());

        factory.Uhr.Jetzt = Annahme.Jetzt.AddHours(4);
        var anfrage = new HttpRequestMessage(HttpMethod.Get, pfad);
        anfrage.Headers.TryAddWithoutValidation("If-None-Match", frisch.Headers.ETag!.ToString());
        var alt = await client.SendAsync(anfrage);

        Assert.Equal(HttpStatusCode.OK, alt.StatusCode);
        Assert.NotEqual(frisch.Headers.ETag, alt.Headers.ETag);
        var stand = (await alt.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("standAlter");
        Assert.False(stand.GetProperty("quelleErreichbar").GetBoolean());
        Assert.Equal(Annahme.Jetzt, stand.GetProperty("abgerufenAm").GetDateTimeOffset());
    }

    [Fact]
    public async Task Abrufdienst_faellt_laenger_aus()
    {
        using var factory = await Geliefert();
        factory.Uhr.Jetzt = Annahme.Jetzt.AddHours(25);
        var sammler = new Protokollsammler();
        using var protokoll = LoggerFactory.Create(l => l.AddProvider(sammler));

        var job = await Lauf(factory, Job(factory, protokoll.CreateLogger<AnnahmeUeberwachungJob>()));

        Assert.Equal(AnnahmeUeberwachungJob.JobName, job.GetProperty("job").GetString());
        Assert.False(job.GetProperty("succeeded").GetBoolean());
        var meldung = job.GetProperty("error").GetString()!;
        Assert.Contains("Raumplan", meldung);
        Assert.Contains("Prüfungsbestand", meldung);
        Assert.Contains("Stundenplan", meldung);
        Assert.Contains(sammler.Zeilen, z => z.Contains("fehlgeschlagen"));
    }

    [Fact]
    public async Task Innerhalb_eines_Tages_kein_Fehler()
    {
        using var factory = await Geliefert();
        factory.Uhr.Jetzt = Annahme.Jetzt.AddHours(24);

        await Job(factory).RunOnceForTestAsync();
    }

    [Fact]
    public async Task Annahme_noch_nicht_eingerichtet()
    {
        using var factory = Annahme.Start();
        var job = Job(factory, hash: "");
        factory.Uhr.Jetzt = Annahme.Jetzt.AddDays(30);

        Assert.True((await Lauf(factory, job)).GetProperty("succeeded").GetBoolean());
    }

    [Fact]
    public async Task Nie_geliefert_zaehlt_ab_dem_Start()
    {
        using var factory = Annahme.Start();
        var job = Job(factory);

        factory.Uhr.Jetzt = Annahme.Jetzt.AddHours(23);
        await job.RunOnceForTestAsync();

        factory.Uhr.Jetzt = Annahme.Jetzt.AddHours(25);
        var fehler = await Assert.ThrowsAsync<InvalidOperationException>(() => job.RunOnceForTestAsync());
        Assert.Contains("noch nie geliefert", fehler.Message);
    }
}

/// <summary>
/// Requirement „Raum als besetzt melden": PostgreSQL nimmt nur UTC, die
/// In-Memory-Datenbank der Tests jeden Offset.
/// </summary>
public class RaumAlsBesetztMeldenMitOrtszeit
{
    [Fact]
    public async Task Ausloesezeitpunkt_wird_in_UTC_gespeichert()
    {
        using var u = new BesetztMeldungUmgebung();
        var ortszeit = BesetztMeldungUmgebung.Start.AddMinutes(-5).ToOffset(TimeSpan.FromHours(2));

        Assert.Equal(HttpStatusCode.Accepted, (await u.Melden("A.E.01", gemeldetAm: ortszeit)).StatusCode);

        var gespeichert = Assert.Single(u.Gespeichert()).GemeldetAm;
        Assert.Equal(TimeSpan.Zero, gespeichert.Offset);
        Assert.Equal(ortszeit, gespeichert);
    }
}
