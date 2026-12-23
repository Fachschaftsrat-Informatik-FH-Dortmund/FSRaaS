using System.Net;
using System.Net.Http.Json;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Domain;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Infrastructure.Raumplan;
using Fb4.Backend.Tests.Infrastruktur;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Fb4.Backend.Tests;

/// <summary>
/// Auflösung der Räume eines Termins, Requirements „Raumtermine des Abrufdienstes
/// annehmen" (Capability <c>backend-and-api</c>) und „Raum als belegt kennzeichnen"
/// (Capability <c>room-finder</c>, Pseudoraum).
/// </summary>
public class RaumtermineDesAbrufdienstesAnnehmenRaumaufloesung
{
    [Theory]
    [InlineData("IT-Landschaft – Planung und Umsetzung (von 09:00-16:30 Uhr, in den Räumen C.3.34 und C.3.32)", new[] { "C.3.34", "C.3.32" })]
    [InlineData("IT-Recht (in Raum A.2.02, 9:15-16:15 Uhr) [StgPO: INF-DS-19]", new[] { "A.2.02" })]
    [InlineData("Fortgeschrittenes Projektmanagement [StgPO: WIM-18] (in Raum C.E.44)", new[] { "C.E.44" })]
    [InlineData("Sprechstunde 43053 ohne Raumangabe 9:15", new[] { "*" })]
    public void Mehrere_Raeume_im_Namensfeld(string name, string[] erwartet)
    {
        Assert.Equal(erwartet, RaumAufloesung.RaeumeFuer("*", name));
    }

    [Fact]
    public void Echte_Raumkennung_hat_Vorrang_vor_dem_Namensfeld()
    {
        Assert.Equal(["A.E.01"], RaumAufloesung.RaeumeFuer("A.E.01", "Übung (in Raum C.E.44)"));
    }
}

/// <summary>
/// Requirement „Übersicht aller Räume im Raumplan-Zwischenspeicher" und
/// „Raumplan-Termine für lokalen Stundenplan-Abgleich" (Capability
/// <c>backend-and-api</c>); trägt „Übersicht aller Räume mit Belegungszustand"
/// (Capability <c>room-finder</c>).
/// </summary>
public class UebersichtAllerRaeumeImRaumplanZwischenspeicher
{
    static readonly DateTimeOffset Abruf = new(2026, 6, 10, 7, 30, 0, TimeSpan.Zero);
    static readonly DateTimeOffset T = new(2026, 6, 10, 8, 15, 0, TimeSpan.Zero);

    static async Task Befuellen(TestAppFactory factory, TimeSpan? alter = null)
    {
        factory.Uhr.Jetzt = Abruf + (alter ?? TimeSpan.FromMinutes(45));
        using var scope = factory.NewScope();
        var db = scope.ServiceProvider.GetRequiredService<Fb4DbContext>();
        db.RaumplanStand.Add(new RaumplanStand { AbgerufenAm = Abruf });
        db.RaumplanRaeume.AddRange(
            new RaumplanRaum { RoomId = "A.E.01" },
            new RaumplanRaum { RoomId = "Z.9.99" });
        db.RaumplanTermine.AddRange(
            new RaumplanTerminEintrag
            {
                RoomId = "A.E.01", Name = "Datenbanken", StudentSet = "A-P", Lehrende = "Prof. Beispiel",
                Beginn = T.AddMinutes(-15), Ende = T.AddMinutes(75), Weekday = "Wed",
                TimeBegin = "1000", TimeEnd = "1130", Note = "Bitte Laptop mitbringen",
            },
            new RaumplanTerminEintrag
            {
                RoomId = "C.E.44", Name = "Prüfung 42012 Programmieren",
                Beginn = T.AddMinutes(-30), Ende = T.AddMinutes(60), Weekday = "Wed",
                TimeBegin = "0945", TimeEnd = "1115",
            },
            new RaumplanTerminEintrag
            {
                RoomId = "Z.9.99", Name = "Später",
                Beginn = T.AddHours(3), Ende = T.AddHours(4), Weekday = "Wed",
                TimeBegin = "1315", TimeEnd = "1415",
            },
            new RaumplanTerminEintrag
            {
                RoomId = "*", Name = "Ohne Raum",
                Beginn = T.AddMinutes(-10), Ende = T.AddMinutes(10), Weekday = "Wed",
                TimeBegin = "1000", TimeEnd = "1020",
            });
        await db.SaveChangesAsync();
    }

    sealed record Uebersicht(List<RaumStatus> Raeume, StandAlter StandAlter);
    sealed record TermineAntwort(List<RaumplanTermin> Termine, StandAlter StandAlter);

    static string Zeitpunkt => Uri.EscapeDataString(T.ToString("o"));

    [Fact]
    public async Task Raumuebersicht_abrufen()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);

        var antwort = await factory.CreateClientBerechtigt().GetFromJsonAsync<Uebersicht>($"/v1/raeume/uebersicht?zeitpunkt={Zeitpunkt}");

        Assert.NotNull(antwort);
        Assert.Equal(["A.E.01", "C.E.44", "Z.9.99"], antwort!.Raeume.Select(r => r.RoomId));
        var a = antwort.Raeume.Single(r => r.RoomId == "A.E.01");
        Assert.Equal("belegt", a.Zustand);
        Assert.Equal("Datenbanken", a.AktuellerTermin!.Bezeichnung);
        Assert.Equal("lehrveranstaltung", a.AktuellerTermin.Art);
        Assert.Equal("Bitte Laptop mitbringen", a.AktuellerTermin.Note);
        Assert.Equal(Raumgroesse.Gross, a.Groesse);
        Assert.NotNull(a.EkeyZugaenglich);
        Assert.Equal(Abruf, antwort.StandAlter.AbgerufenAm);
        Assert.True(antwort.StandAlter.QuelleErreichbar);
    }

    [Fact]
    public async Task Raum_nur_im_Namensfeld_genannt_gilt_als_belegt()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);

        var antwort = await factory.CreateClientBerechtigt().GetFromJsonAsync<Uebersicht>($"/v1/raeume/uebersicht?zeitpunkt={Zeitpunkt}");

        var c = antwort!.Raeume.Single(r => r.RoomId == "C.E.44");
        Assert.Equal("belegt", c.Zustand);
        Assert.Equal("pruefung", c.AktuellerTermin!.Art);
        Assert.Null(c.Groesse);
        Assert.Null(c.EkeyZugaenglich);
    }

    [Fact]
    public async Task Freier_Raum_nennt_den_naechsten_Termin()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);

        var antwort = await factory.CreateClientBerechtigt().GetFromJsonAsync<Uebersicht>($"/v1/raeume/uebersicht?zeitpunkt={Zeitpunkt}");

        var z = antwort!.Raeume.Single(r => r.RoomId == "Z.9.99");
        Assert.Equal("frei", z.Zustand);
        Assert.Null(z.AktuellerTermin);
        Assert.Equal("Später", z.NaechsterTermin!.Bezeichnung);
        Assert.Equal(0, z.BesetztMeldungen);
    }

    [Fact]
    public async Task Noch_kein_Bestand()
    {
        using var factory = new TestAppFactory();
        var client = factory.CreateClientBerechtigt();

        var uebersicht = await client.GetAsync("/v1/raeume/uebersicht");
        var termine = await client.GetAsync("/v1/raumplan/termine");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, uebersicht.StatusCode);
        Assert.Equal("application/problem+json", uebersicht.Content.Headers.ContentType?.MediaType);
        Assert.Contains("raumplan_nicht_verfuegbar", await uebersicht.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.ServiceUnavailable, termine.StatusCode);
    }

    [Fact]
    public async Task Lieferung_bleibt_aus()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory, TimeSpan.FromHours(4));

        var antwort = await factory.CreateClientBerechtigt().GetFromJsonAsync<Uebersicht>($"/v1/raeume/uebersicht?zeitpunkt={Zeitpunkt}");

        Assert.Equal(Abruf, antwort!.StandAlter.AbgerufenAm);
        Assert.False(antwort.StandAlter.QuelleErreichbar);
        Assert.NotEmpty(antwort.Raeume);
    }

    [Fact]
    public async Task Raumplan_Termine_fuer_lokalen_Stundenplan_Abgleich()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);
        var client = factory.CreateClientBerechtigt();

        var alle = await client.GetFromJsonAsync<TermineAntwort>("/v1/raumplan/termine");

        Assert.Equal(["A.E.01", "C.E.44", "Z.9.99"], alle!.Termine.Select(t => t.RoomId));
        Assert.All(alle.Termine, t => Assert.Equal(4, t.Beginn.Length));
        Assert.Equal("Prof. Beispiel", alle.Termine[0].Lehrende);
        Assert.Equal(Abruf, alle.StandAlter.AbgerufenAm);
    }
}

/// <summary>
/// Requirement „Tagesbelegung eines Raums aus dem Raumplan-Zwischenspeicher"
/// (Capability <c>backend-and-api</c>), trägt „Belegung eines gewählten Raums
/// anzeigen" (Capability <c>room-finder</c>).
/// </summary>
public class TagesbelegungEinesRaumsAusDemRaumplanZwischenspeicher
{
    // 2026-06-10 ist ein Mittwoch; Berlin liegt im Juni bei UTC+2.
    static readonly DateTimeOffset Abruf = new(2026, 6, 10, 5, 0, 0, TimeSpan.Zero);

    static RaumplanTerminEintrag Eintrag(string roomId, string name, DateTimeOffset beginn, DateTimeOffset ende) => new()
    {
        RoomId = roomId, Name = name,
        Beginn = beginn, Ende = ende, Weekday = "Wed", TimeBegin = "0000", TimeEnd = "0000",
    };

    static async Task Befuellen(TestAppFactory factory)
    {
        using var scope = factory.NewScope();
        var db = scope.ServiceProvider.GetRequiredService<Fb4DbContext>();
        db.RaumplanStand.Add(new RaumplanStand { AbgerufenAm = Abruf });
        db.RaumplanRaeume.Add(new RaumplanRaum { RoomId = "Z.9.99" });
        db.RaumplanTermine.AddRange(
            // Reihenfolge absichtlich vertauscht: die Antwort sortiert nach Beginn.
            Eintrag("A.E.01", "Nachmittag", new(2026, 6, 10, 12, 0, 0, TimeSpan.Zero), new(2026, 6, 10, 13, 30, 0, TimeSpan.Zero)),
            Eintrag("A.E.01", "Vormittag", new(2026, 6, 10, 6, 15, 0, TimeSpan.Zero), new(2026, 6, 10, 7, 45, 0, TimeSpan.Zero)),
            // 23:30 Ortszeit am Vortag bis 00:30 Ortszeit — berührt den Tag.
            Eintrag("A.E.01", "Über Mitternacht", new(2026, 6, 9, 21, 30, 0, TimeSpan.Zero), new(2026, 6, 9, 22, 30, 0, TimeSpan.Zero)),
            // 01:00 UTC am 10. ist 03:00 Ortszeit am 10. — gehört dazu; 22:30 UTC am 10. ist 00:30 am 11. — nicht.
            Eintrag("A.E.01", "Nächster Tag", new(2026, 6, 10, 22, 30, 0, TimeSpan.Zero), new(2026, 6, 10, 23, 30, 0, TimeSpan.Zero)),
            Eintrag("C.E.44", "Aus dem Namensfeld", new(2026, 6, 10, 8, 0, 0, TimeSpan.Zero), new(2026, 6, 10, 9, 0, 0, TimeSpan.Zero)));
        await db.SaveChangesAsync();
    }

    sealed record Belegung(List<Raumtermin> Termine, StandAlter StandAlter);

    [Fact]
    public async Task Raum_mit_Terminen_am_Tag()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);

        var antwort = await factory.CreateClientBerechtigt().GetFromJsonAsync<Belegung>("/v1/raeume/A.E.01/belegung?datum=2026-06-10");

        Assert.Equal(["Über Mitternacht", "Vormittag", "Nachmittag"], antwort!.Termine.Select(t => t.Bezeichnung));
        Assert.Equal(Abruf, antwort.StandAlter.AbgerufenAm);
    }

    [Fact]
    public async Task Raum_allein_aus_dem_Namensfeld_hat_eine_Belegung()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);

        var antwort = await factory.CreateClientBerechtigt().GetFromJsonAsync<Belegung>("/v1/raeume/C.E.44/belegung?datum=2026-06-10");

        Assert.Equal("Aus dem Namensfeld", Assert.Single(antwort!.Termine).Bezeichnung);
    }

    [Fact]
    public async Task Nicht_kuratierter_Raum()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);

        var antwort = await factory.CreateClientBerechtigt().GetAsync("/v1/raeume/Z.9.99/belegung?datum=2026-06-10");

        Assert.Equal(HttpStatusCode.OK, antwort.StatusCode);
        Assert.Empty((await antwort.Content.ReadFromJsonAsync<Belegung>())!.Termine);
    }

    [Fact]
    public async Task Kuratierter_Raum_ohne_Raumplan_Eintrag_ist_bekannt()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);
        string kuratiert;
        using (var scope = factory.NewScope())
            kuratiert = scope.ServiceProvider.GetRequiredService<Fb4DbContext>().Raeume.Select(r => r.RoomId)
                .AsEnumerable().First(r => r is not ("A.E.01" or "C.E.44" or "Z.9.99"));

        var antwort = await factory.CreateClientBerechtigt().GetAsync($"/v1/raeume/{kuratiert}/belegung?datum=2026-06-10");

        Assert.Equal(HttpStatusCode.OK, antwort.StatusCode);
    }

    [Fact]
    public async Task Unbekannter_Raum()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);

        var antwort = await factory.CreateClientBerechtigt().GetAsync("/v1/raeume/X.0.00/belegung?datum=2026-06-10");

        Assert.Equal(HttpStatusCode.NotFound, antwort.StatusCode);
        Assert.Equal("application/problem+json", antwort.Content.Headers.ContentType?.MediaType);
        Assert.Contains("raum_unbekannt", await antwort.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Pseudoraum_ist_kein_Raum()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);

        var antwort = await factory.CreateClientBerechtigt().GetAsync("/v1/raeume/%2A/belegung?datum=2026-06-10");

        Assert.Equal(HttpStatusCode.NotFound, antwort.StatusCode);
    }

    [Fact]
    public async Task Kein_Bestand_vorhanden()
    {
        using var factory = new TestAppFactory();

        var antwort = await factory.CreateClientBerechtigt().GetAsync("/v1/raeume/A.E.01/belegung");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, antwort.StatusCode);
        Assert.Contains("raumplan_nicht_verfuegbar", await antwort.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Ungueltiges_Datum()
    {
        using var factory = new TestAppFactory();
        await Befuellen(factory);

        var antwort = await factory.CreateClientBerechtigt().GetAsync("/v1/raeume/A.E.01/belegung?datum=10.06.2026");

        Assert.Equal(HttpStatusCode.BadRequest, antwort.StatusCode);
    }
}
