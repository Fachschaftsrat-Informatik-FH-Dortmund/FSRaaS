using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Domain;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Tests.Infrastruktur;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Fb4.Backend.Tests;

/// <summary>
/// Gemeinsamer Aufbau der Bewertungs-Tests (Change <c>mensa-bewertungen</c>): Backend
/// mit In-Memory-Datenbank, stellbarer Uhr und je Konto einem Client. Die Konten
/// haben bewusst keine Gruppe.
/// </summary>
public sealed class BewertungUmgebung : IDisposable
{
    public static readonly DateTimeOffset Start = new(2026, 6, 10, 10, 0, 0, TimeSpan.Zero);
    public const string Gericht = "bolognese | spaghetti";
    public const string Speiseplan = "/v1/mensen/Mensa/speiseplan/2026-06-10";

    const string Tagesplan = """
    {"canteen":{"id":341,"name":"Hauptmensa"},"date":"2026-06-10","categories":[
      {"id":101,"name":"Menü 1","meals":[
        {"id":1,"name":"Bolognese","nameEn":"sauce bolognese",
         "lines":["Bolognese","Spaghetti"],"linesEn":["sauce bolognese","spaghetti"],
         "prices":{"student":3.30,"staff":5.40,"guest":6.50},"tags":[],"additives":[]},
        {"id":2,"name":"Pommes","nameEn":"fries","lines":["Pommes"],"linesEn":["fries"],
         "prices":{"student":1.00,"staff":1.50,"guest":2.00},"tags":[],"additives":[]}]}]}
    """;

    public TestAppFactory Basis { get; } = new();
    public BesetztMeldungUmgebung.Uhr Zeit { get; } = new(Start);
    public WebApplicationFactory<Program> Factory { get; }
    public Protokollsammler Protokoll { get; } = new();

    public BewertungUmgebung(int? ratenAnzahl = null)
    {
        Factory = Basis.WithWebHostBuilder(b =>
        {
            if (ratenAnzahl is { } anzahl)
                b.UseSetting($"{Ratenbegrenzung.AbschnittKonto}:Anzahl", anzahl.ToString());
            b.ConfigureLogging(l => l.AddProvider(Protokoll));
            b.ConfigureTestServices(s => s.AddSingleton<TimeProvider>(Zeit));
        });
        Basis.Quelle.Zuruecksetzen();
        Basis.Quelle.Antwortet("canteens/341/menu/2026-06-10", Tagesplan);
    }

    public HttpClient Ohne() => Factory.CreateClient();

    public HttpClient Konto(string? sub = "konto-a")
    {
        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", Basis.TokenFuer(sub));
        return client;
    }

    public Task<HttpResponseMessage> Abgeben(
        int stufe = 2, Guid? schluessel = null, DateTimeOffset? am = null,
        string gericht = Gericht, string konto = "konto-a")
    {
        var anfrage = new HttpRequestMessage(HttpMethod.Post, "/v1/bewertungen")
        {
            Content = JsonContent.Create(new { gerichtSchluessel = gericht, stufe, abgegebenAm = am ?? Zeit.Jetzt }),
        };
        anfrage.Headers.Add("Idempotency-Key", (schluessel ?? Guid.NewGuid()).ToString());
        return Konto(konto).SendAsync(anfrage);
    }

    public Task<HttpResponseMessage> Aendern(Guid id, int stufe, string konto = "konto-a") =>
        Konto(konto).PutAsJsonAsync($"/v1/bewertungen/{id}", new { stufe });

    public Task<HttpResponseMessage> Loeschen(Guid id, string konto = "konto-a") =>
        Konto(konto).DeleteAsync($"/v1/bewertungen/{id}");

    sealed record Eigene(List<Bewertung> Bewertungen);

    public async Task<List<Bewertung>> EigeneVon(string konto = "konto-a") =>
        (await Konto(konto).GetFromJsonAsync<Eigene>("/v1/bewertungen"))!.Bewertungen;

    sealed record Tagesuebersicht(List<Bewertungsuebersicht> Bewertungen);

    public async Task<List<Bewertungsuebersicht>> Uebersichten() =>
        (await Ohne().GetFromJsonAsync<Tagesuebersicht>(Speiseplan + "/bewertungen"))!.Bewertungen;

    public List<BewertungEintrag> Gespeichert()
    {
        using var scope = Factory.Services.CreateScope();
        return scope.ServiceProvider.GetRequiredService<Fb4DbContext>().Bewertungen.AsNoTracking().ToList();
    }

    public void Dispose()
    {
        Factory.Dispose();
        Basis.Dispose();
    }

    public static async Task Fehler(HttpResponseMessage antwort, HttpStatusCode status, string code)
    {
        Assert.Equal(status, antwort.StatusCode);
        Assert.Equal("application/problem+json", antwort.Content.Headers.ContentType?.MediaType);
        var rumpf = await antwort.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(code, rumpf.GetProperty("code").GetString());
    }
}

/// <summary>Requirement „Bewertung eines Gerichts in drei Stufen" (Capability <c>canteen-ratings</c>).</summary>
public class BewertungEinesGerichtsInDreiStufen
{
    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    public async Task Jede_der_drei_Stufen_wird_gespeichert(int stufe)
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();

        var antwort = await u.Abgeben(stufe, id);

        Assert.Equal(HttpStatusCode.Created, antwort.StatusCode);
        Assert.Equal(
            new Bewertung { Id = id, GerichtSchluessel = BewertungUmgebung.Gericht, Stufe = stufe, AbgegebenAm = BewertungUmgebung.Start },
            await antwort.Content.ReadFromJsonAsync<Bewertung>());
        Assert.Equal(stufe, Assert.Single(u.Gespeichert()).Stufe);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(4)]
    [InlineData(-1)]
    public async Task Andere_Stufen_werden_abgelehnt(int stufe)
    {
        using var u = new BewertungUmgebung();

        await BewertungUmgebung.Fehler(await u.Abgeben(stufe), HttpStatusCode.BadRequest, "stufe_ungueltig");

        Assert.Empty(u.Gespeichert());
    }

    [Theory]
    [InlineData("""{"gerichtSchluessel":"pommes","abgegebenAm":"2026-06-10T10:00:00Z"}""", "stufe_ungueltig")]
    [InlineData("""{"stufe":2,"abgegebenAm":"2026-06-10T10:00:00Z"}""", "gericht_ungueltig")]
    [InlineData("""{"gerichtSchluessel":"  ","stufe":2,"abgegebenAm":"2026-06-10T10:00:00Z"}""", "gericht_ungueltig")]
    [InlineData("""{"gerichtSchluessel":"pommes","stufe":2}""", "abgegeben_am_ungueltig")]
    public async Task Unvollstaendige_Eingabe(string rumpf, string code)
    {
        using var u = new BewertungUmgebung();
        var anfrage = new HttpRequestMessage(HttpMethod.Post, "/v1/bewertungen")
        {
            Content = new StringContent(rumpf, System.Text.Encoding.UTF8, "application/json"),
        };
        anfrage.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());

        await BewertungUmgebung.Fehler(await u.Konto().SendAsync(anfrage), HttpStatusCode.BadRequest, code);
    }

    [Fact]
    public async Task Gerichtsschluessel_bis_500_Zeichen()
    {
        using var u = new BewertungUmgebung();

        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben(gericht: new string('a', 500))).StatusCode);
        await BewertungUmgebung.Fehler(await u.Abgeben(gericht: new string('b', 501)),
            HttpStatusCode.BadRequest, "gericht_ungueltig");
    }

    [Fact]
    public async Task Ohne_Idempotenz_Schluessel()
    {
        using var u = new BewertungUmgebung();

        var antwort = await u.Konto().PostAsJsonAsync("/v1/bewertungen",
            new { gerichtSchluessel = "pommes", stufe = 2, abgegebenAm = BewertungUmgebung.Start });

        await BewertungUmgebung.Fehler(antwort, HttpStatusCode.BadRequest, "idempotenz_schluessel_ungueltig");
    }
}

/// <summary>Requirement „Eine Bewertung je Konto, Gericht und Kalendertag" (Capability <c>backend-and-api</c>).</summary>
public class EineBewertungJeKontoGerichtUndKalendertag
{
    [Fact]
    public async Task Offline_abgegebene_Bewertung()
    {
        using var u = new BewertungUmgebung();

        var gestern = await u.Abgeben(am: BewertungUmgebung.Start.AddDays(-1));
        var heute = await u.Abgeben();

        Assert.Equal(HttpStatusCode.Created, gestern.StatusCode);
        Assert.Equal(HttpStatusCode.Created, heute.StatusCode);
        Assert.Equal([new DateOnly(2026, 6, 9), new DateOnly(2026, 6, 10)], u.Gespeichert().Select(b => b.Tag).Order());
    }

    /// <summary>
    /// Nacheinander; das gleichzeitige Eintreffen sichert der eindeutige Index, den
    /// die In-Memory-Datenbank nicht prüft (mit PostgreSQL geprüft).
    /// </summary>
    [Fact]
    public async Task Zwei_Geraete_zugleich()
    {
        using var u = new BewertungUmgebung();

        await u.Abgeben(3);
        await BewertungUmgebung.Fehler(await u.Abgeben(1), HttpStatusCode.Conflict, "bereits_bewertet");

        Assert.Equal(3, Assert.Single(u.Gespeichert()).Stufe);
    }

    [Fact]
    public void Eindeutiger_Index_ueber_Konto_Gericht_und_Tag()
    {
        using var u = new BewertungUmgebung();
        using var scope = u.Factory.Services.CreateScope();
        var entitaet = scope.ServiceProvider.GetRequiredService<Fb4DbContext>()
            .Model.FindEntityType(typeof(BewertungEintrag))!;

        var index = Assert.Single(entitaet.GetIndexes(), i => i.IsUnique);
        Assert.Equal(["KontoId", "GerichtSchluessel", "Tag"], index.Properties.Select(p => p.Name));
    }

    [Fact]
    public async Task Zeitpunkt_ausserhalb_des_Fensters()
    {
        using var u = new BewertungUmgebung();
        var grenze = BewertungUmgebung.Start.AddDays(-8);

        await BewertungUmgebung.Fehler(await u.Abgeben(am: grenze.AddSeconds(-1)),
            HttpStatusCode.BadRequest, "abgegeben_am_ungueltig");
        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben(am: grenze)).StatusCode);
    }

    [Fact]
    public async Task Zeitpunkt_in_der_Zukunft_gilt_als_Eingang()
    {
        using var u = new BewertungUmgebung();

        await u.Abgeben(am: BewertungUmgebung.Start.AddDays(3));

        var gespeichert = Assert.Single(u.Gespeichert());
        Assert.Equal(BewertungUmgebung.Start, gespeichert.AbgegebenAm);
        Assert.Equal(new DateOnly(2026, 6, 10), gespeichert.Tag);
    }

    [Fact]
    public async Task Zeitpunkt_mit_Zonenversatz_wird_in_UTC_gespeichert()
    {
        using var u = new BewertungUmgebung();

        await u.Abgeben(am: new DateTimeOffset(2026, 6, 10, 0, 30, 0, TimeSpan.FromHours(2)));

        var gespeichert = Assert.Single(u.Gespeichert());
        Assert.Equal(TimeSpan.Zero, gespeichert.AbgegebenAm.Offset);
        Assert.Equal(new DateOnly(2026, 6, 10), gespeichert.Tag);
    }

    [Theory]
    [InlineData("2026-06-09T21:59:00Z", "2026-06-09T22:01:00Z", "2026-06-09")] // Sommerzeit
    [InlineData("2026-12-09T22:59:00Z", "2026-12-09T23:01:00Z", "2026-12-09")] // Winterzeit
    public async Task Tageswechsel_um_Mitternacht_Berliner_Zeit(string davor, string danach, string ersterTag)
    {
        using var u = new BewertungUmgebung();
        var spaet = DateTimeOffset.Parse(davor);
        u.Zeit.Jetzt = spaet.AddHours(2);

        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben(am: spaet)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben(am: DateTimeOffset.Parse(danach))).StatusCode);

        var erster = DateOnly.Parse(ersterTag);
        Assert.Equal([erster, erster.AddDays(1)], u.Gespeichert().Select(b => b.Tag).Order());
    }

    [Fact]
    public async Task Zwei_Konten_bewerten_dasselbe_Gericht_am_selben_Tag()
    {
        using var u = new BewertungUmgebung();

        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben(konto: "konto-a")).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben(konto: "konto-b")).StatusCode);
    }
}

/// <summary>Requirement „Sperre einer zweiten Bewertung am selben Tag" (Capability <c>canteen-ratings</c>).</summary>
public class SperreEinerZweitenBewertungAmSelbenTag
{
    [Fact]
    public async Task Zweite_Bewertung_am_selben_Tag_wird_abgelehnt()
    {
        using var u = new BewertungUmgebung();
        await u.Abgeben(am: BewertungUmgebung.Start.AddHours(-2));

        await BewertungUmgebung.Fehler(await u.Abgeben(), HttpStatusCode.Conflict, "bereits_bewertet");
    }

    [Fact]
    public async Task Anderes_Gericht_und_naechster_Tag_bleiben_frei()
    {
        using var u = new BewertungUmgebung();
        await u.Abgeben();

        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben(gericht: "pommes")).StatusCode);
        u.Zeit.Jetzt = BewertungUmgebung.Start.AddDays(1);
        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben()).StatusCode);
    }
}

/// <summary>Requirement „Idempotente Bewertungsabgabe" (Capability <c>backend-and-api</c>).</summary>
public class IdempotenteBewertungsabgabe
{
    [Fact]
    public async Task Wiederholung_liefert_den_heutigen_Stand()
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();
        await u.Abgeben(1, id);
        await u.Aendern(id, 3);

        var antwort = await u.Abgeben(1, id);

        Assert.Equal(HttpStatusCode.OK, antwort.StatusCode);
        Assert.Equal(3, (await antwort.Content.ReadFromJsonAsync<Bewertung>())!.Stufe);
        Assert.Single(u.Gespeichert());
    }

    [Fact]
    public async Task Wiederholung_scheitert_nicht_an_der_Frist()
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();
        await u.Abgeben(schluessel: id);
        u.Zeit.Jetzt = BewertungUmgebung.Start.AddDays(30);

        var antwort = await u.Abgeben(schluessel: id, am: BewertungUmgebung.Start);

        Assert.Equal(HttpStatusCode.OK, antwort.StatusCode);
    }

    [Theory]
    [InlineData("konto-b", BewertungUmgebung.Gericht)]
    [InlineData("konto-a", "pommes")]
    public async Task Kennung_anderweitig_verwendet(string konto, string gericht)
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();
        await u.Abgeben(schluessel: id);

        var antwort = await u.Abgeben(schluessel: id, konto: konto, gericht: gericht);

        await BewertungUmgebung.Fehler(antwort, HttpStatusCode.Conflict, "idempotenz_konflikt");
        Assert.Single(u.Gespeichert());
    }
}

/// <summary>Requirement „Ändern der eigenen Bewertung" (Capability <c>canteen-ratings</c>).</summary>
public class AendernDerEigenenBewertung
{
    [Fact]
    public async Task Am_selben_Tag_umentscheiden()
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();
        await u.Abgeben(1, id);
        u.Zeit.Jetzt = BewertungUmgebung.Start.AddHours(1);

        var antwort = await u.Aendern(id, 3);

        Assert.Equal(HttpStatusCode.OK, antwort.StatusCode);
        var geaendert = await antwort.Content.ReadFromJsonAsync<Bewertung>();
        Assert.Equal(3, geaendert!.Stufe);
        Assert.Equal(BewertungUmgebung.Start, geaendert.AbgegebenAm);
        var gespeichert = Assert.Single(u.Gespeichert());
        Assert.Equal((3, new DateOnly(2026, 6, 10)), (gespeichert.Stufe, gespeichert.Tag));
    }

    [Fact]
    public async Task Fremde_Bewertung()
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();
        await u.Abgeben(1, id);

        await BewertungUmgebung.Fehler(await u.Aendern(id, 3, "konto-b"), HttpStatusCode.NotFound, "bewertung_unbekannt");
        await BewertungUmgebung.Fehler(await u.Aendern(Guid.NewGuid(), 3), HttpStatusCode.NotFound, "bewertung_unbekannt");
        Assert.Equal(1, Assert.Single(u.Gespeichert()).Stufe);
    }

    /// <summary>Backend-Anteil: Die bestehende Kennung steht über den Abruf bereit.</summary>
    [Fact]
    public async Task Am_selben_Tag_bereits_auf_einem_anderen_Geraet_bewertet()
    {
        using var u = new BewertungUmgebung();
        await u.Abgeben(1);
        await BewertungUmgebung.Fehler(await u.Abgeben(3), HttpStatusCode.Conflict, "bereits_bewertet");

        var bestehende = Assert.Single(await u.EigeneVon());

        Assert.Equal(HttpStatusCode.OK, (await u.Aendern(bestehende.Id, 3)).StatusCode);
        Assert.Equal(3, Assert.Single(u.Gespeichert()).Stufe);
    }

    [Theory]
    [InlineData("""{"stufe":4}""")]
    [InlineData("{}")]
    public async Task Ungueltige_Stufe(string rumpf)
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();
        await u.Abgeben(schluessel: id);

        var antwort = await u.Konto().PutAsync($"/v1/bewertungen/{id}",
            new StringContent(rumpf, System.Text.Encoding.UTF8, "application/json"));

        await BewertungUmgebung.Fehler(antwort, HttpStatusCode.BadRequest, "stufe_ungueltig");
    }
}

/// <summary>Requirement „Löschen der eigenen Bewertung" (Capability <c>canteen-ratings</c>).</summary>
public class LoeschenDerEigenenBewertung
{
    [Fact]
    public async Task Eigene_Bewertung_loeschen()
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();
        await u.Abgeben(schluessel: id);

        Assert.Equal(HttpStatusCode.NoContent, (await u.Loeschen(id)).StatusCode);
        Assert.Empty(u.Gespeichert());
        Assert.Equal(HttpStatusCode.NoContent, (await u.Loeschen(id)).StatusCode);
    }

    [Fact]
    public async Task Fruehere_Bewertungen_desselben_Gerichts()
    {
        using var u = new BewertungUmgebung();
        var frueher = Guid.NewGuid();
        var mitte = Guid.NewGuid();
        var spaeter = Guid.NewGuid();
        var anderes = Guid.NewGuid();
        var fremd = Guid.NewGuid();
        await u.Abgeben(3, frueher, BewertungUmgebung.Start.AddDays(-2));
        await u.Abgeben(2, mitte, BewertungUmgebung.Start.AddDays(-1));
        await u.Abgeben(1, spaeter);
        await u.Abgeben(3, anderes, BewertungUmgebung.Start.AddDays(-2), "pommes");
        await u.Abgeben(3, fremd, BewertungUmgebung.Start.AddDays(-2), konto: "konto-b");

        await u.Loeschen(mitte);

        // Die spätere bleibt: Gelöscht wird bis einschließlich der genannten.
        Assert.Equal(new[] { spaeter, anderes, fremd }.Order(), u.Gespeichert().Select(b => b.Id).Order());
    }

    [Fact]
    public async Task Fremde_Bewertung_bleibt_unberuehrt()
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();
        await u.Abgeben(schluessel: id);

        Assert.Equal(HttpStatusCode.NoContent, (await u.Loeschen(id, "konto-b")).StatusCode);
        Assert.Single(u.Gespeichert());
    }
}

/// <summary>Requirement „Abruf der eigenen Bewertungen" (Capability <c>backend-and-api</c>).</summary>
public class AbrufDerEigenenBewertungen
{
    [Fact]
    public async Task Eigene_Bewertungen_auf_einem_neuen_Geraet()
    {
        using var u = new BewertungUmgebung();
        var letzte = Guid.NewGuid();
        var pommes = Guid.NewGuid();
        await u.Abgeben(1, am: BewertungUmgebung.Start.AddDays(-1));
        await u.Abgeben(3, letzte);
        await u.Abgeben(2, pommes, gericht: "pommes");
        await u.Abgeben(1, gericht: "fremd", konto: "konto-b");

        var antwort = await u.Konto().GetAsync("/v1/bewertungen");

        Assert.True(antwort.Headers.CacheControl!.NoStore);
        Assert.Null(antwort.Headers.ETag);
        var eigene = await u.EigeneVon();
        Assert.Equal([letzte, pommes], eigene.Select(b => b.Id));
        Assert.Equal([3, 2], eigene.Select(b => b.Stufe));
    }
}

/// <summary>
/// Requirement „Bewertungen je Speiseplan-Tag ohne Konto" (Capability <c>backend-and-api</c>).
/// </summary>
public class BewertungenJeSpeiseplanTagOhneKonto
{
    [Fact]
    public async Task Bewertungen_eines_Tages_lesen()
    {
        using var u = new BewertungUmgebung();
        await u.Abgeben(3, am: BewertungUmgebung.Start.AddDays(-1));
        await u.Abgeben(2);
        await u.Abgeben(1, konto: "konto-b");
        await u.Abgeben(3, gericht: "nicht im plan");

        var uebersicht = Assert.Single(await u.Uebersichten());

        Assert.Equal(BewertungUmgebung.Gericht, uebersicht.GerichtSchluessel);
        Assert.Equal(new Bewertungsmittel { Durchschnitt = 2m, Anzahl = 3 }, uebersicht.Gesamt);
        Assert.Equal(new Bewertungsmittel { Durchschnitt = 1.5m, Anzahl = 2 }, uebersicht.Heute);
    }

    [Fact]
    public async Task Heute_noch_keine_Bewertung()
    {
        using var u = new BewertungUmgebung();
        await u.Abgeben(3, am: BewertungUmgebung.Start.AddDays(-1));

        var rumpf = await u.Ohne().GetStringAsync(BewertungUmgebung.Speiseplan + "/bewertungen");

        Assert.Contains("\"heute\":null", rumpf);
    }

    /// <summary>„Heute" ist der Berliner Kalendertag, nicht der Tag des Speiseplans.</summary>
    [Fact]
    public async Task Heute_wechselt_um_Mitternacht_Berliner_Zeit()
    {
        using var u = new BewertungUmgebung();
        await u.Abgeben();

        u.Zeit.Jetzt = new(2026, 6, 10, 21, 59, 0, TimeSpan.Zero);
        Assert.NotNull(Assert.Single(await u.Uebersichten()).Heute);

        u.Zeit.Jetzt = new(2026, 6, 10, 22, 1, 0, TimeSpan.Zero);
        Assert.Null(Assert.Single(await u.Uebersichten()).Heute);
    }

    [Fact]
    public async Task Antwort_nennt_weder_Konto_noch_einzelne_Bewertung()
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();
        await u.Abgeben(schluessel: id);

        var rumpf = await u.Ohne().GetStringAsync(BewertungUmgebung.Speiseplan + "/bewertungen");

        Assert.DoesNotContain("konto", rumpf, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(id.ToString(), rumpf);
    }

    [Fact]
    public async Task Schluessel_haengt_nicht_von_der_Sprache_ab()
    {
        using var u = new BewertungUmgebung();
        var anfrage = new HttpRequestMessage(HttpMethod.Get, BewertungUmgebung.Speiseplan);
        anfrage.Headers.Add("Accept-Language", "en");
        var plan = await (await u.Ohne().SendAsync(anfrage)).Content.ReadFromJsonAsync<JsonElement>();
        var schluessel = plan.GetProperty("gerichte")[0].GetProperty("schluessel").GetString()!;

        await u.Abgeben(gericht: schluessel);

        Assert.Equal(schluessel, Assert.Single(await u.Uebersichten()).GerichtSchluessel);
    }

    [Fact]
    public async Task Unveraenderter_Bestand_antwortet_304_in_stabiler_Reihenfolge()
    {
        using var u = new BewertungUmgebung();
        await u.Abgeben(gericht: "pommes");
        await u.Abgeben();
        var client = u.Ohne();

        var erste = await client.GetAsync(BewertungUmgebung.Speiseplan + "/bewertungen");
        var anfrage = new HttpRequestMessage(HttpMethod.Get, BewertungUmgebung.Speiseplan + "/bewertungen");
        anfrage.Headers.TryAddWithoutValidation("If-None-Match", erste.Headers.ETag!.ToString());

        Assert.Equal(HttpStatusCode.NotModified, (await client.SendAsync(anfrage)).StatusCode);
        Assert.Equal("no-cache", erste.Headers.CacheControl!.ToString());
        Assert.Equal([BewertungUmgebung.Gericht, "pommes"],
            (await u.Uebersichten()).Select(x => x.GerichtSchluessel));
    }

    [Theory]
    [InlineData("/v1/mensen/GibtEsNicht/speiseplan/2026-06-10/bewertungen", HttpStatusCode.NotFound, "mensa_unbekannt")]
    [InlineData("/v1/mensen/Mensa/speiseplan/gestern/bewertungen", HttpStatusCode.BadRequest, "datum_ungueltig")]
    public async Task Pruefungen_wie_beim_Speiseplan(string pfad, HttpStatusCode status, string code)
    {
        using var u = new BewertungUmgebung();

        await BewertungUmgebung.Fehler(await u.Ohne().GetAsync(pfad), status, code);
    }
}

/// <summary>
/// Requirement „Serverseitige Speicherung von Mensa-Bewertungen" (Capability <c>backend-and-api</c>).
/// </summary>
public class ServerseitigeSpeicherungVonMensaBewertungen
{
    [Fact]
    public async Task Bewertung_abgesendet()
    {
        using var u = new BewertungUmgebung();

        await u.Abgeben();

        Assert.Single(u.Gespeichert());
    }

    [Fact]
    public void Gespeicherte_Angaben()
    {
        using var u = new BewertungUmgebung();
        using var scope = u.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<Fb4DbContext>();

        var spalten = db.Model.FindEntityType(typeof(BewertungEintrag))!.GetProperties().Select(p => p.Name).Order();

        Assert.Equal(["AbgegebenAm", "GerichtSchluessel", "Id", "KontoId", "Stufe", "Tag"], spalten);
    }
}

/// <summary>
/// Requirement „Kontofreies Lesen, Konto nur beim Schreibpfad" (Capability <c>canteen-ratings</c>).
/// </summary>
public class KontofreiesLesenKontoNurBeimSchreibpfad
{
    const string Id = "/v1/bewertungen/5f0c1d2e-0000-4000-8000-000000000001";

    public static TheoryData<string, string> Kontopfade() => new()
    {
        { "GET", "/v1/bewertungen" },
        { "POST", "/v1/bewertungen" },
        { "PUT", Id },
        { "DELETE", Id },
    };

    static HttpRequestMessage Anfrage(string methode, string pfad)
    {
        var anfrage = new HttpRequestMessage(new HttpMethod(methode), pfad);
        if (methode is "POST" or "PUT")
            anfrage.Content = JsonContent.Create(new { gerichtSchluessel = "pommes", stufe = 2, abgegebenAm = BewertungUmgebung.Start });
        anfrage.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
        return anfrage;
    }

    [Theory]
    [MemberData(nameof(Kontopfade))]
    public async Task Ohne_Konto_abgewiesen(string methode, string pfad)
    {
        using var u = new BewertungUmgebung();

        await BewertungUmgebung.Fehler(await u.Ohne().SendAsync(Anfrage(methode, pfad)),
            HttpStatusCode.Unauthorized, "unauthenticated");
    }

    [Theory]
    [MemberData(nameof(Kontopfade))]
    public async Task Token_ohne_Konto_Kennung_abgewiesen(string methode, string pfad)
    {
        using var u = new BewertungUmgebung();

        await BewertungUmgebung.Fehler(await u.Konto(sub: null).SendAsync(Anfrage(methode, pfad)),
            HttpStatusCode.Forbidden, "forbidden");
        Assert.Empty(u.Gespeichert());
    }

    [Fact]
    public async Task Konto_ohne_FB4_Gruppe_darf_bewerten()
    {
        using var u = new BewertungUmgebung();

        // Die Konten dieser Tests tragen keine Gruppe.
        Assert.Equal(HttpStatusCode.Forbidden, (await u.Konto().GetAsync("/v1/raeume")).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben()).StatusCode);
    }

    [Fact]
    public async Task Lesen_ohne_Konto()
    {
        using var u = new BewertungUmgebung();

        var antwort = await u.Ohne().GetAsync(BewertungUmgebung.Speiseplan + "/bewertungen");

        Assert.Equal(HttpStatusCode.OK, antwort.StatusCode);
    }
}

/// <summary>Requirement „Ratenbegrenzung je Konto" (Capability <c>backend-and-api</c>).</summary>
public class RatenbegrenzungJeKonto
{
    [Fact]
    public async Task Zu_viele_Bewertungen_je_Konto()
    {
        using var u = new BewertungUmgebung(ratenAnzahl: 3);
        var id = Guid.NewGuid();
        await u.Abgeben(schluessel: id);
        await u.Aendern(id, 3);
        await u.Loeschen(id);

        var abgewiesen = await u.Abgeben();

        await BewertungUmgebung.Fehler(abgewiesen, HttpStatusCode.TooManyRequests, "zu_viele_anfragen");
        Assert.InRange(abgewiesen.Headers.RetryAfter!.Delta!.Value, TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(600));
        Assert.Contains("Konto", await abgewiesen.Content.ReadAsStringAsync());
        Assert.Empty(u.Gespeichert());
        var warnung = Assert.Single(u.Protokoll.Zeilen, z => z.Contains("Ratenbegrenzung"));
        Assert.Contains("je Konto", warnung);
        Assert.DoesNotContain(u.Protokoll.Zeilen, z => z.Contains("konto-a"));
    }

    [Fact]
    public async Task Anderes_Konto_an_derselben_Adresse()
    {
        using var u = new BewertungUmgebung(ratenAnzahl: 1);
        await u.Abgeben(konto: "konto-a");
        Assert.Equal(HttpStatusCode.TooManyRequests, (await u.Abgeben(konto: "konto-a", gericht: "pommes")).StatusCode);

        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben(konto: "konto-b")).StatusCode);
    }

    [Fact]
    public async Task Lesen_der_eigenen_Bewertungen_zaehlt_nicht()
    {
        using var u = new BewertungUmgebung(ratenAnzahl: 1);
        for (var i = 0; i < 3; i++) await u.EigeneVon();

        Assert.Equal(HttpStatusCode.Created, (await u.Abgeben()).StatusCode);
    }
}
