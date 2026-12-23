using System.Net;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Logging;

namespace Fb4.Abrufdienst.Tests;

public class StuendlicherDurchlauf
{
    /// <summary>Startet den Takt und hält beim ersten langen Warten an.</summary>
    static async Task<TimeSpan> ErstesWarten(Umgebung u, int durchlauf = 1)
    {
        var gemeldet = new TaskCompletionSource<TimeSpan>(TaskCreationOptions.RunContinuationsAsynchronously);
        var lange = 0;
        u.Uhr.Anhalten = dauer =>
        {
            if (dauer < TimeSpan.FromMinutes(5) || ++lange < durchlauf) return false;
            gemeldet.TrySetResult(dauer);
            return true;
        };
        using var takt = new Takt(u.Durchlauf, u.Lieferant, u.Uhr, new Logger<Takt>(u.Protokoll));
        await takt.StartAsync(CancellationToken.None);
        var warten = await gemeldet.Task.WaitAsync(TimeSpan.FromSeconds(30));
        await takt.StopAsync(CancellationToken.None);
        return warten;
    }

    [Fact]
    public async Task Eine_Stunde_nach_Beginn_des_gelungenen_Durchlaufs()
    {
        var u = new Umgebung();

        var warten = await ErstesWarten(u);

        Assert.Equal(2, u.Backend.Lieferungen.Count);
        Assert.Equal(Umgebung.Start + TimeSpan.FromHours(1), u.Uhr.GetUtcNow() + warten);
    }

    [Fact]
    public async Task Durchlauf_scheitert()
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = _ => new HttpResponseMessage(HttpStatusCode.Forbidden);

        Assert.Equal(TimeSpan.FromMinutes(10), await ErstesWarten(u));
    }

    [Fact]
    public async Task Nach_einem_gescheiterten_Durchlauf_laeuft_der_Dienst_weiter()
    {
        var u = new Umgebung();
        var erster = true;
        u.Quelle.Stoerung = _ =>
        {
            if (!erster) return null;
            erster = false;
            throw new InvalidOperationException("unerwartet");
        };

        var warten = await ErstesWarten(u, durchlauf: 2);

        Assert.Contains(TimeSpan.FromMinutes(10), u.Uhr.Pausen);
        Assert.True(warten > TimeSpan.FromMinutes(50));
        Assert.Equal(2, u.Backend.Lieferungen.Count);
    }
}

public class KeineVertraulichenAngabenImProtokoll
{
    [Fact]
    public async Task Backend_lehnt_den_Schluessel_ab()
    {
        var u = new Umgebung();
        // Selbst wenn die Antwort den Schlüssel wiederholte.
        u.Backend.Antwort = _ => QuellenStub.Antwort(HttpStatusCode.Unauthorized,
            $$"""{"code":"schluessel_ungueltig","detail":"Schlüssel {{Umgebung.Schluessel}} ist falsch"}""");

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Contains("401 (code schluessel_ungueltig)", u.Protokoll.Alles);
        Assert.DoesNotContain(Umgebung.Schluessel, u.Protokoll.Alles);
        Assert.DoesNotContain(QuellenStub.CookieName, u.Protokoll.Alles);
    }

    [Fact]
    public async Task Fehler_der_Quelle_ohne_Cookie()
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath.Contains("/rooms/")
            ? QuellenStub.Fehler(HttpStatusCode.Unauthorized, "session.required")
            : null;

        Assert.False((await u.Lauf()).Erfolg);

        Assert.DoesNotContain(QuellenStub.CookieName, u.Protokoll.Alles);
    }

    [Theory]
    [InlineData("gebucht von Testperson Niemand", null)]
    [InlineData("  Gebucht VON Testperson Niemand", null)]
    [InlineData("Bitte Laptop mitbringen", "Bitte Laptop mitbringen")]
    public async Task Buchungsvermerk(string note, string? erwartet)
    {
        var u = new Umgebung();
        u.Quelle.Raeume["XYZ1-Z.1.01"].Termine[0]!.AsObject()["note"] = JsonValue.Create(note);

        await u.Lauf();

        Assert.Equal(erwartet, Assert.Single(u.Raumtermine).GetProperty("note").GetString());
        Assert.DoesNotContain("Niemand", u.Protokoll.Alles);
    }

    [Fact]
    public async Task Je_Lieferung_eine_Zeile_mit_Anzahlen()
    {
        var u = new Umgebung();

        await u.Lauf();

        Assert.Equal(
            ["Stundenplan geliefert: 2 Studiengänge, 2 Termine", "Raumplan geliefert: 2 Räume, 1 Termine"],
            u.Protokoll.Zeilen.Where(z => z.Stufe == LogLevel.Information).Select(z => z.Text));
    }
}

public class ProbelaufOhneLieferung
{
    [Fact]
    public async Task Probelauf_auf_einem_neuen_Server()
    {
        var u = new Umgebung(zusaetzlicheRaeume: ["XYZ9-Q.0.00"]);
        u.Quelle.Raeume["XYZ1-Z.2.02"].Termine.Add(
            QuellenStub.Raumtermin("Prüfung 90001 Erfunden", Umgebung.Heute.AddDays(40), type: "exam"));
        u.Quelle.Raeume["XYZ1-Z.2.02"].Termine.Add(
            QuellenStub.Raumtermin("Prüfungsvorbereitung", Umgebung.Heute.AddDays(41)));
        u.Quelle.Plaene["XINF/1"].Add(QuellenStub.Termin("Ohne Raum", "*", null));
        var ausgabe = new StringWriter();

        var code = await Probelauf.AusfuehrenAsync(u.Durchlauf, ausgabe, CancellationToken.None);

        Assert.Equal(0, code);
        Assert.Empty(u.Backend.Lieferungen);
        var text = ausgabe.ToString().ReplaceLineEndings("\n");
        foreach (var zeile in new[]
        {
            "Studiengänge: 2", "Stundenplantermine: 3", "Stundenplantermine ohne Raumzuordnung: 1", "Räume: 2",
            "Raumtermine: 3", "Prüfungen: 1", "  exam: 1", "  lecture: 2", "Unbekannte Räume: XYZ9-Q.0.00",
            "Abruf__ZusaetzlicheRaeume__0=XYZ1-Z.1.01", "Abruf__ZusaetzlicheRaeume__1=XYZ1-Z.2.02",
        })
            Assert.Contains(zeile + "\n", text);
        Assert.DoesNotContain("Erfunden", text);
        Assert.DoesNotContain("Niemand", text);
    }

    [Fact]
    public async Task Probelauf_mit_gescheitertem_Abruf()
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath.Contains("/rooms/")
            ? new HttpResponseMessage(HttpStatusCode.Forbidden)
            : null;
        var ausgabe = new StringWriter();

        var code = await Probelauf.AusfuehrenAsync(u.Durchlauf, ausgabe, CancellationToken.None);

        Assert.NotEqual(0, code);
        Assert.Empty(u.Backend.Lieferungen);
        Assert.Contains("Studiengänge: 2", ausgabe.ToString());
        Assert.Contains("Raumplan: nicht abrufbar", ausgabe.ToString());
    }
}
