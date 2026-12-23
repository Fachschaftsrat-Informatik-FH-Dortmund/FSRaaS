using System.Net;
using Microsoft.Extensions.Configuration;

namespace Fb4.Abrufdienst.Tests;

public class NurAusgehendeVerbindungen
{
    static AbrufOptionen Lesen(bool probelauf, params (string Name, string Wert)[] werte) => AbrufOptionen.Lesen(
        new ConfigurationBuilder().AddInMemoryCollection(
            werte.Select(w => new KeyValuePair<string, string?>("Abruf:" + w.Name, w.Wert))).Build(),
        probelauf);

    [Theory]
    [InlineData("QuelleUrl", "http://quelle.test/")]
    [InlineData("BackendUrl", "http://backend.test/v1/")]
    [InlineData("BackendUrl", "backend.test")]
    public void Unverschluesselte_Adresse_konfiguriert(string eintrag, string wert)
    {
        var fehler = Assert.Throws<KonfigurationsFehler>(
            () => Lesen(false, (eintrag, wert), ("Schluessel", Umgebung.Schluessel)));

        Assert.Contains("Abruf:" + eintrag, fehler.Message);
        Assert.DoesNotContain(Umgebung.Schluessel, fehler.Message);
    }

    [Theory]
    [InlineData("")]
    [InlineData("mit leerzeichen")]
    [InlineData("umlaut-ä")]
    public void Schluessel_fehlt_oder_ist_unbrauchbar(string schluessel)
    {
        var fehler = Assert.Throws<KonfigurationsFehler>(() => Lesen(false, ("Schluessel", schluessel)));

        Assert.Contains("Abruf:Schluessel", fehler.Message);
        if (schluessel.Length > 0) Assert.DoesNotContain(schluessel, fehler.Message);
    }

    [Fact]
    public void Standardwerte_und_zusaetzliche_Raeume()
    {
        var optionen = Lesen(false, ("Schluessel", Umgebung.Schluessel),
            ("BackendUrl", "https://backend.test/v1"), ("ZusaetzlicheRaeume:0", "XYZ1-Z.9.09"));

        Assert.Equal("https://ws.inf.fh-dortmund.de/", optionen.QuelleUrl.ToString());
        Assert.Equal("https://backend.test/v1/", optionen.BackendUrl.ToString());
        Assert.Equal(["XYZ1-Z.9.09"], optionen.ZusaetzlicheRaeume);
        Assert.DoesNotContain(Umgebung.Schluessel, optionen.ToString());
    }

    [Fact]
    public void Probelauf_braucht_keinen_Schluessel() => Assert.Null(Lesen(true).Schluessel);

    [Fact]
    public void Kein_Weiterleiten_und_kein_automatisches_Cookie()
    {
        using var handler = Netz.Handler();

        Assert.False(handler.AllowAutoRedirect);
        Assert.False(handler.UseCookies);
    }

    [Fact]
    public void Kein_Webserver_und_kein_Port() => Assert.DoesNotContain(
        typeof(AbrufOptionen).Assembly.GetReferencedAssemblies(), a => a.Name!.StartsWith("Microsoft.AspNetCore"));

    [Theory]
    [InlineData("/fbws/timetable", HttpStatusCode.Found)]
    [InlineData("/fbws/timetable/api/courses", HttpStatusCode.MovedPermanently)]
    public async Task Quelle_leitet_weiter(string pfad, HttpStatusCode status)
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = a =>
        {
            if (a.RequestUri!.AbsolutePath != pfad) return null;
            var antwort = new HttpResponseMessage(status);
            antwort.Headers.Location = new Uri("https://anderswo.test/");
            return antwort;
        };

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Empty(u.Backend.Lieferungen);
        Assert.Contains(((int)status).ToString(), u.Protokoll.Alles);
        Assert.Single(u.Quelle.Aufrufe, a => a.Pfad == pfad);
    }

    [Fact]
    public async Task Backend_leitet_weiter()
    {
        var u = new Umgebung();
        u.Backend.Antwort = _ => new HttpResponseMessage(HttpStatusCode.TemporaryRedirect);

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Equal(["/v1/annahme/stundenplan", "/v1/annahme/raumplan"], u.Backend.Pfade);
    }
}

public class SchonenderUmgangMitDerQuelle
{
    [Fact]
    public async Task Mindestens_600_ms_zwischen_zwei_Aufrufen_auch_ueber_Durchlaeufe()
    {
        var u = new Umgebung();

        await u.Lauf();
        await u.Lauf();

        var zeiten = u.Quelle.Aufrufe.Select(a => a.Zeit).ToList();
        Assert.All(zeiten.Zip(zeiten.Skip(1)), p => Assert.True(p.Second - p.First >= FbwsClient.Abstand));
    }

    [Theory]
    [InlineData(null, 60)]
    [InlineData(5, 60)]
    [InlineData(120, 120)]
    [InlineData(86400, 600)]
    public async Task Grenze_der_Quelle_erreicht(int? retryAfter, int erwarteteSekunden)
    {
        var u = new Umgebung();
        var einmal = true;
        u.Quelle.Stoerung = a =>
        {
            if (!einmal || !a.RequestUri!.AbsolutePath.EndsWith("/courses")) return null;
            einmal = false;
            var antwort = QuellenStub.Fehler(HttpStatusCode.TooManyRequests, "rate_limited");
            if (retryAfter is { } s) antwort.Headers.RetryAfter = new(TimeSpan.FromSeconds(s));
            return antwort;
        };

        Assert.True((await u.Lauf()).Erfolg);

        Assert.Contains(TimeSpan.FromSeconds(erwarteteSekunden), u.Uhr.Pausen);
        Assert.DoesNotContain(u.Uhr.Pausen, p => p > TimeSpan.FromMinutes(10));
    }

    [Fact]
    public async Task Grenze_der_Quelle_bleibt_erreicht()
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath.EndsWith("/courses")
            ? QuellenStub.Fehler(HttpStatusCode.TooManyRequests, "rate_limited")
            : null;

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Equal(4, u.Quelle.Aufrufe.Count(a => a.Pfad.EndsWith("/courses")));
        Assert.Empty(u.Backend.Lieferungen);
    }

    [Theory]
    [InlineData("503")]
    [InlineData("netz")]
    [InlineData("timeout")]
    public async Task Stoerungen_werden_zweimal_wiederholt(string art)
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = a => !a.RequestUri!.AbsolutePath.EndsWith("/courses") ? null : art switch
        {
            "503" => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable),
            "netz" => throw new HttpRequestException("Stub: nicht erreichbar"),
            _ => throw new TaskCanceledException("Stub: Zeitüberschreitung"),
        };

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Equal(3, u.Quelle.Aufrufe.Count(a => a.Pfad.EndsWith("/courses")));
        Assert.Contains(TimeSpan.FromSeconds(5), u.Uhr.Pausen);
        Assert.Contains(TimeSpan.FromSeconds(15), u.Uhr.Pausen);
    }

    [Fact]
    public async Task Andere_Fehler_werden_nicht_wiederholt_und_HTML_ist_lesbar()
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath.EndsWith("/courses")
            ? QuellenStub.Antwort(HttpStatusCode.Forbidden, "<html>gesperrt</html>")
            : null;

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Single(u.Quelle.Aufrufe, a => a.Pfad.EndsWith("/courses"));
        Assert.Contains("fbws/timetable/api/courses antwortet mit 403", u.Protokoll.Alles);
    }
}

public class SitzungErneuern
{
    [Fact]
    public async Task Gleichbleibende_Kennung_und_Accept_nur_bei_der_Schnittstelle()
    {
        var u = new Umgebung();

        await u.Lauf();

        Assert.Equal("/fbws/timetable", u.Quelle.Aufrufe[0].Pfad);
        Assert.Equal(1, u.Quelle.Sitzungen);
        Assert.All(u.Quelle.Aufrufe, a => Assert.Equal("fb4-app-abrufdienst/1.0", a.Kennung));
        Assert.All(u.Quelle.Aufrufe.Skip(1), a => Assert.Equal("application/json", a.Accept));
    }

    [Fact]
    public async Task Sitzung_laeuft_waehrend_eines_Abrufs_ab()
    {
        var u = new Umgebung();
        var einmal = true;
        u.Quelle.Stoerung = a =>
        {
            if (einmal && a.RequestUri!.AbsolutePath.Contains("/XINF/3/"))
            {
                einmal = false;
                u.Quelle.Gueltig = null;
            }
            return null;
        };

        Assert.True((await u.Lauf()).Erfolg);

        Assert.Equal(2, u.Quelle.Sitzungen);
        Assert.Equal(2, u.Quelle.Aufrufe.Count(a => a.Pfad.Contains("/XINF/3/")));
        Assert.Equal(2, u.Backend.Lieferungen.Count);
    }

    [Fact]
    public async Task Neue_Sitzung_hilft_nicht()
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath.EndsWith("/courses")
            ? QuellenStub.Fehler(HttpStatusCode.Unauthorized, "session.required")
            : null;

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Equal(2, u.Quelle.Aufrufe.Count(a => a.Pfad.EndsWith("/courses")));
        Assert.Empty(u.Backend.Lieferungen);
        Assert.Contains("session.required", u.Protokoll.Alles);
    }

    [Theory]
    [InlineData(HttpStatusCode.OK)]
    [InlineData(HttpStatusCode.Forbidden)]
    public async Task Ohne_Cookie_kein_Abruf(HttpStatusCode status)
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath == "/fbws/timetable"
            ? new HttpResponseMessage(status)
            : null;

        Assert.False((await u.Lauf()).Erfolg);

        Assert.All(u.Quelle.Aufrufe, a => Assert.Equal("/fbws/timetable", a.Pfad));
        Assert.Contains("keine Sitzung", u.Protokoll.Alles);
    }
}
