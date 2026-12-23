using System.Net;
using Xunit;

namespace Fb4.Backend.Tests;

/// <summary>Requirement „Trennen der Bewertungen vom Konto" (Capability <c>backend-and-api</c>).</summary>
public class TrennenDerBewertungenVomKonto
{
    const string Pfad = "/v1/konto/daten";

    [Fact]
    public async Task Konto_mit_Bewertungen()
    {
        using var u = new BewertungUmgebung();
        (await u.Abgeben(3)).EnsureSuccessStatusCode();
        (await u.Abgeben(1, gericht: "pommes")).EnsureSuccessStatusCode();
        (await u.Abgeben(2, am: u.Zeit.Jetzt.AddDays(-1))).EnsureSuccessStatusCode();
        var vorher = u.Gespeichert().OrderBy(b => b.Id)
            .Select(b => (b.Id, b.GerichtSchluessel, b.Stufe, b.AbgegebenAm, b.Tag)).ToList();
        var uebersichtVorher = (await u.Uebersichten())
            .Select(b => (b.GerichtSchluessel, b.Gesamt.Durchschnitt, b.Gesamt.Anzahl, b.Heute?.Durchschnitt, b.Heute?.Anzahl)).ToList();

        var antwort = await u.Konto().DeleteAsync(Pfad);

        Assert.Equal(HttpStatusCode.NoContent, antwort.StatusCode);
        var nachher = u.Gespeichert();
        Assert.All(nachher, b => Assert.Null(b.KontoId));
        Assert.Equal(vorher, nachher.OrderBy(b => b.Id)
            .Select(b => (b.Id, b.GerichtSchluessel, b.Stufe, b.AbgegebenAm, b.Tag)));
        Assert.NotEmpty(uebersichtVorher);
        Assert.Equal(uebersichtVorher, (await u.Uebersichten())
            .Select(b => (b.GerichtSchluessel, b.Gesamt.Durchschnitt, b.Gesamt.Anzahl, b.Heute?.Durchschnitt, b.Heute?.Anzahl)));
        Assert.Empty(await u.EigeneVon());
    }

    [Fact]
    public async Task Bewertungen_anderer_Konten()
    {
        using var u = new BewertungUmgebung();
        (await u.Abgeben(3)).EnsureSuccessStatusCode();
        (await u.Abgeben(1, konto: "konto-b")).EnsureSuccessStatusCode();

        (await u.Konto().DeleteAsync(Pfad)).EnsureSuccessStatusCode();

        Assert.Single(await u.EigeneVon("konto-b"));
        Assert.Single(u.Gespeichert(), b => b.KontoId == "konto-b");
    }

    [Fact]
    public async Task Wiederholter_Aufruf()
    {
        using var u = new BewertungUmgebung();
        (await u.Abgeben(3)).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.NoContent, (await u.Konto().DeleteAsync(Pfad)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await u.Konto().DeleteAsync(Pfad)).StatusCode);
    }

    [Fact]
    public async Task Eine_getrennte_Bewertung_laesst_sich_nicht_mehr_aendern_oder_loeschen()
    {
        using var u = new BewertungUmgebung();
        var id = Guid.NewGuid();
        (await u.Abgeben(3, id)).EnsureSuccessStatusCode();
        (await u.Konto().DeleteAsync(Pfad)).EnsureSuccessStatusCode();

        await BewertungUmgebung.Fehler(await u.Aendern(id, 1), HttpStatusCode.NotFound, "bewertung_unbekannt");
        await u.Loeschen(id);

        Assert.Equal(3, Assert.Single(u.Gespeichert()).Stufe);
    }

    [Fact]
    public async Task Ohne_Anmeldung()
    {
        using var u = new BewertungUmgebung();
        (await u.Abgeben(3)).EnsureSuccessStatusCode();

        await BewertungUmgebung.Fehler(await u.Ohne().DeleteAsync(Pfad), HttpStatusCode.Unauthorized, "unauthenticated");

        Assert.Equal("konto-a", Assert.Single(u.Gespeichert()).KontoId);
    }
}
