using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Fb4.Abrufdienst.Tests;

public class StundenplanLiefern
{
    static string? Text(JsonElement e, string name) => e.GetProperty(name).GetString();

    [Fact]
    public async Task Vollstaendiger_Stundenplan()
    {
        var u = new Umgebung();

        Assert.True((await u.Lauf()).Erfolg);

        var lieferung = u.Backend.Lieferungen[0];
        Assert.Equal(("/v1/annahme/stundenplan", Umgebung.Schluessel, "fb4-app-abrufdienst/1.0"),
            (lieferung.Pfad, lieferung.Schluessel, lieferung.Kennung));
        Assert.Equal(Umgebung.Start, lieferung.Rumpf.GetProperty("abgerufenAm").GetDateTimeOffset());
        Assert.Equal(["XINF", "LEER"], u.Studiengaenge.Select(s => Text(s.GetProperty("studiengang"), "kurzname")));
        Assert.Equal(2, u.Stundenplantermine.Length);
        Assert.Equal(0, u.Studiengaenge[1].GetProperty("termine").GetArrayLength());
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData("NULL", null)]
    [InlineData("2030", "2030")]
    public async Task Pruefungsordnung(string? po, string? erwartet)
    {
        var u = new Umgebung();
        u.Quelle.Studiengaenge = [QuellenStub.Studiengang("XINF", po, 1)];

        await u.Lauf();

        Assert.Equal(erwartet, Text(u.Studiengaenge[0].GetProperty("studiengang"), "po"));
    }

    [Fact]
    public async Task Jedes_Fachsemester_einzeln_mit_kodierten_Pfadteilen()
    {
        var u = new Umgebung();
        u.Quelle.Studiengaenge = [QuellenStub.Studiengang("Ü B/C *", "2030", "*", 2, "4")];
        u.Quelle.Plaene["Ü B/C */*"] = [QuellenStub.Termin("Für alle")];

        Assert.True((await u.Lauf()).Erfolg);

        Assert.Equal(
            [
                "/fbws/timetable/api/courses/%C3%9C%20B%2FC%20*/*/events?set=*",
                "/fbws/timetable/api/courses/%C3%9C%20B%2FC%20*/2/events?set=*",
                "/fbws/timetable/api/courses/%C3%9C%20B%2FC%20*/4/events?set=*",
            ],
            u.Quelle.Aufrufe.Select(a => a.PfadUndAbfrage).Where(p => p.EndsWith("set=*")));
        Assert.Equal(["*", "2", "4"], u.Studiengaenge[0].GetProperty("studiengang").GetProperty("fachsemester")
            .EnumerateArray().Select(g => g.GetString()));
        Assert.Single(u.Stundenplantermine);
    }

    [Fact]
    public async Task Gleiche_Termine_nur_einmal()
    {
        var u = new Umgebung();
        u.Quelle.Plaene["XINF/3"] = [QuellenStub.Termin("Erfundene Grundlagen")];

        await u.Lauf();

        Assert.Single(u.Stundenplantermine);
    }

    [Fact]
    public async Task Felder_werden_umgewandelt()
    {
        var u = new Umgebung();
        u.ErsterTermin["lecturerName"] = "";
        u.ErsterTermin["timeBegin"] = 920;
        u.ErsterTermin["timeEnd"] = "1050";
        u.ErsterTermin["courseId"] = 90001;
        u.ErsterTermin["examinationReg"] = "";
        u.ErsterTermin["neuesFeld"] = new JsonObject();

        Assert.True((await u.Lauf()).Erfolg);

        var t = u.Stundenplantermine[0];
        Assert.Equal(("0920", "1050", "Erfunden", "1", "90001", "Z.1.01"),
            (Text(t, "timeBegin"), Text(t, "timeEnd"), Text(t, "lecturerName"), Text(t, "grade"),
                Text(t, "courseId"), Text(t, "roomId")));
        Assert.Null(Text(t, "note"));
        Assert.Null(Text(t, "examinationReg"));
        Assert.Equal(DateTimeOffset.FromUnixTimeSeconds(1780000000), t.GetProperty("gueltigVon").GetDateTimeOffset());
        Assert.Equal(DateTimeOffset.FromUnixTimeSeconds(1790000000), t.GetProperty("gueltigBis").GetDateTimeOffset());
    }

    [Fact]
    public async Task Beschreibung_wird_nie_uebernommen()
    {
        var u = new Umgebung();

        await u.Lauf();

        Assert.DoesNotContain("Niemand", u.Backend.Stundenplan.GetRawText());
    }

    [Fact]
    public async Task Fehlende_optionale_Felder()
    {
        var u = new Umgebung();
        foreach (var feld in new[] { "courseId", "lecturerName", "lecturerSurname", "grade", "examinationReg", "note", "dateBegin", "dateEnd" })
            u.ErsterTermin.Remove(feld);
        u.ErsterTermin["roomId"] = null;
        u.ErsterTermin["roomName"] = null;

        Assert.True((await u.Lauf()).Erfolg);

        Assert.Null(Text(u.Stundenplantermine[0], "lecturerName"));
        Assert.Null(Text(u.Stundenplantermine[0], "roomId"));
    }
}

public class RaumtermineLiefern
{
    [Fact]
    public async Task Raum_ohne_Termine()
    {
        var u = new Umgebung();

        await u.Lauf();

        Assert.Equal(["Z.1.01", "Z.2.02"], u.Raeume);
        var termin = Assert.Single(u.Raumtermine);
        Assert.Equal(("Z.1.01", "2026-06-10", "10:00", "11:30"), (
            termin.GetProperty("roomId").GetString(), termin.GetProperty("datum").GetString(),
            termin.GetProperty("beginn").GetString(), termin.GetProperty("ende").GetString()));
        Assert.Equal(("Erfundene Grundlagen", "A-Z", "N. Erfunden"), (
            termin.GetProperty("bezeichnung").GetString(), termin.GetProperty("studentSet").GetString(),
            termin.GetProperty("lehrende").GetString()));
    }

    // 23:30 UTC ist in Berlin schon der nächste Tag.
    [Theory]
    [InlineData("2026-06-10T08:00:00Z", "2026-06-10")]
    [InlineData("2026-06-10T23:30:00Z", "2026-06-11")]
    public async Task Sechs_Abschnitte_zu_31_Tagen_ab_heute_in_Berlin(string start, string heute)
    {
        var u = new Umgebung(DateTimeOffset.Parse(start, System.Globalization.CultureInfo.InvariantCulture));
        var ersterTag = DateOnly.Parse(heute, System.Globalization.CultureInfo.InvariantCulture);

        await u.Lauf();

        var erwartet = Enumerable.Range(0, 6).Select(i =>
            $"/fbws/rooms/api/XYZ1-Z.1.01/events?from={ersterTag.AddDays(31 * i):yyyy-MM-dd}&to={ersterTag.AddDays(31 * i + 30):yyyy-MM-dd}");
        Assert.Equal(erwartet, u.Quelle.Aufrufe.Select(a => a.PfadUndAbfrage).Where(p => p.Contains("XYZ1-Z.1.01/")));
        Assert.Equal(heute, u.Backend.Raumplan.GetProperty("von").GetString());
        Assert.Equal(ersterTag.AddDays(185).ToString("yyyy-MM-dd"), u.Backend.Raumplan.GetProperty("bis").GetString());
    }

    [Fact]
    public async Task Termine_ausserhalb_des_Abschnitts_werden_verworfen()
    {
        var u = new Umgebung();
        // Die Quelle liefert denselben Termin in jedem Abschnitt; er gehört nur in den zweiten.
        var fremd = QuellenStub.Raumtermin("Später", Umgebung.Heute.AddDays(40));
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath.Contains("/rooms/api/XYZ1-Z.2.02/")
            ? QuellenStub.Antwort(HttpStatusCode.OK, new JsonObject
            {
                ["room"] = new JsonObject { ["name"] = "XYZ1 Z.2.02", ["building"] = "XYZ1" },
                ["events"] = new JsonArray(fremd.DeepClone()),
            }.ToJsonString())
            : null;

        // Der Stub prüft das Cookie hier nicht; es geht nur um den Inhalt.
        Assert.True((await u.Lauf()).Erfolg);

        Assert.Single(u.Raumtermine, t => t.GetProperty("bezeichnung").GetString() == "Später");
    }

    [Fact]
    public async Task Zusaetzlich_konfigurierte_Raeume()
    {
        var u = new Umgebung(zusaetzlicheRaeume: ["XYZ2-Y.0.07", "XYZ1-Z.1.01"]);
        u.Quelle.Raeume["XYZ2-Y.0.07"] = ("XYZ2 Y.0.07", "XYZ2", [QuellenStub.Raumtermin("Nur gebucht", Umgebung.Heute)]);

        await u.Lauf();

        Assert.Equal(["Z.1.01", "Z.2.02", "Y.0.07"], u.Raeume);
        Assert.Equal(6, u.Quelle.Aufrufe.Count(a => a.Pfad.Contains("XYZ1-Z.1.01/")));
        Assert.Equal("Y.0.07", u.Raumtermine[^1].GetProperty("roomId").GetString());
    }

    [Theory]
    [InlineData("*", "XYZ1 Z.7.07")]
    [InlineData("", "XYZ1 Z.7.07")]
    [InlineData("Z.7.07", "")]
    [InlineData("Z.7.07", null)]
    [InlineData("Z.7.07", "XYZ1 *")]
    public async Task Pseudoraum_wird_nie_abgefragt(string roomId, string? roomName)
    {
        var u = new Umgebung();
        u.ErsterTermin["roomId"] = roomId;
        u.ErsterTermin["roomName"] = roomName;

        Assert.True((await u.Lauf()).Erfolg);

        Assert.Equal(["Z.2.02"], u.Raeume);
        Assert.DoesNotContain(u.Quelle.Aufrufe, a => a.Pfad.Contains("Z.7.07"));
    }

    [Fact]
    public async Task Unbekannter_Raum()
    {
        var u = new Umgebung();
        u.Quelle.Raeume.Remove("XYZ1-Z.2.02");

        Assert.True((await u.Lauf()).Erfolg);

        Assert.Equal(["Z.1.01"], u.Raeume);
        Assert.Contains(u.Protokoll.Zeilen, z => z.Text.Contains("XYZ1-Z.2.02") && z.Text.Contains("kennt"));
    }

    [Fact]
    public async Task Kein_Raum_abrufbar()
    {
        var u = new Umgebung();
        u.Quelle.Raeume.Clear();

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Equal(["/v1/annahme/stundenplan"], u.Backend.Pfade);
        Assert.Contains("Raumplan nicht geliefert", u.Protokoll.Alles);
    }
}

public class NurVollstaendigeLieferungen
{
    [Fact]
    public async Task Raeume_bleiben_bekannt_wenn_der_Stundenplan_sie_nicht_mehr_nennt()
    {
        var u = new Umgebung();
        await u.Lauf();
        foreach (var plan in u.Quelle.Plaene.Values) plan.Clear();

        var ergebnis = await u.Lauf();

        Assert.Equal(2, ergebnis.Raumplan!.Lieferung.Raeume.Count);
    }

    [Fact]
    public async Task Ein_Studiengang_nicht_abrufbar()
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath.Contains("/XINF/3/")
            ? new HttpResponseMessage(HttpStatusCode.InternalServerError)
            : null;

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Empty(u.Backend.Lieferungen);
    }

    [Theory]
    [InlineData("key", null)]
    [InlineData("name", "7")]
    [InlineData("grades", "\"*\"")]
    [InlineData("grades", "[{}]")]
    public async Task Pflichtfeld_eines_Studiengangs_fehlt(string feld, string? wert)
    {
        var u = new Umgebung();
        var studiengang = u.Quelle.Studiengaenge[0]!.AsObject();
        if (wert is null) studiengang.Remove(feld);
        else studiengang[feld] = JsonNode.Parse(wert);

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Empty(u.Backend.Lieferungen);
        Assert.Contains($"fbws/timetable/api/courses: Feld [0].{feld}", u.Protokoll.Alles);
    }

    [Theory]
    [InlineData("name", null)]
    [InlineData("courseType", "null")]
    [InlineData("studentSet", "[]")]
    [InlineData("weekday", null)]
    [InlineData("timeBegin", "true")]
    [InlineData("timeEnd", null)]
    [InlineData("roomId", null)]
    [InlineData("roomName", "7")]
    public async Task Pflichtfeld_eines_Termins_fehlt(string feld, string? wert)
    {
        var u = new Umgebung();
        if (wert is null) u.ErsterTermin.Remove(feld);
        else u.ErsterTermin[feld] = JsonNode.Parse(wert);

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Empty(u.Backend.Lieferungen);
        Assert.Contains($"courses/XINF/1/events?set=*: Feld events[0].{feld}", u.Protokoll.Alles);
    }

    [Theory]
    [InlineData("date", "\"10.06.2026\"")]
    [InlineData("time_begin", null)]
    [InlineData("time_end", "1130")]
    [InlineData("name", null)]
    public async Task Pflichtfeld_eines_Raumtermins_fehlt(string feld, string? wert)
    {
        var u = new Umgebung();
        var termin = u.Quelle.Raeume["XYZ1-Z.1.01"].Termine[0]!.AsObject();
        if (wert is null) termin.Remove(feld);
        else termin[feld] = JsonNode.Parse(wert);

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Equal(["/v1/annahme/stundenplan"], u.Backend.Pfade);
        Assert.Contains($"Feld events[0].{feld}", u.Protokoll.Alles);
    }

    [Theory]
    [InlineData("/courses", "{}")]
    [InlineData("/XINF/1/events", """{"termine":[]}""")]
    [InlineData("/XYZ1-Z.1.01/events", """{"events":[]}""")]
    [InlineData("/XYZ1-Z.1.01/events", "<html></html>")]
    public async Task Antwort_mit_anderer_Struktur(string pfad, string rumpf)
    {
        var u = new Umgebung();
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath.EndsWith(pfad)
            ? QuellenStub.Antwort(HttpStatusCode.OK, rumpf)
            : null;

        Assert.False((await u.Lauf()).Erfolg);

        Assert.DoesNotContain("/v1/annahme/raumplan", u.Backend.Pfade);
    }

    [Fact]
    public async Task Unerwarteter_Typ_eines_optionalen_Felds_wird_gemeldet()
    {
        var u = new Umgebung();
        u.ErsterTermin["note"] = new JsonArray("x");

        Assert.True((await u.Lauf()).Erfolg);

        Assert.Contains("unerwartetem Typ", u.Protokoll.Alles);
        Assert.Contains("note", u.Protokoll.Alles);
    }

    [Fact]
    public async Task Stundenplan_scheitert_Raeume_sind_bekannt()
    {
        var u = new Umgebung();
        await u.Lauf();
        u.Backend.Lieferungen.Clear();
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath.EndsWith("/courses")
            ? new HttpResponseMessage(HttpStatusCode.InternalServerError)
            : null;

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Equal(["/v1/annahme/raumplan"], u.Backend.Pfade);
        Assert.Equal(["Z.1.01", "Z.2.02"], u.Raeume);
    }

    [Fact]
    public async Task Stundenplan_scheitert_ohne_bekannte_Raeume()
    {
        var u = new Umgebung(zusaetzlicheRaeume: ["XYZ1-Z.1.01"]);
        u.Quelle.Stoerung = a => a.RequestUri!.AbsolutePath.EndsWith("/courses")
            ? new HttpResponseMessage(HttpStatusCode.InternalServerError)
            : null;

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Empty(u.Backend.Lieferungen);
        Assert.Contains("Ohne Stundenplan sind die Räume nicht bekannt", u.Protokoll.Alles);
    }

    [Fact]
    public async Task Abgelehnter_Stundenplan_haelt_die_Raeume_nicht_auf()
    {
        var u = new Umgebung();
        u.Backend.Antwort = pfad => pfad.EndsWith("/stundenplan")
            ? QuellenStub.Antwort(HttpStatusCode.UnprocessableEntity,
                """{"code":"lieferung_unplausibel","detail":"erfundene Begründung","status":422}""")
            : new HttpResponseMessage(HttpStatusCode.NoContent);

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Equal(["/v1/annahme/stundenplan", "/v1/annahme/raumplan"], u.Backend.Pfade);
        Assert.Contains("422 (code lieferung_unplausibel): erfundene Begründung", u.Protokoll.Alles);
    }

    [Theory]
    [InlineData(HttpStatusCode.BadGateway, 3)]
    [InlineData(HttpStatusCode.TooManyRequests, 1)]
    [InlineData(HttpStatusCode.RequestEntityTooLarge, 1)]
    public async Task Backend_wird_nur_bei_Stoerungen_erneut_beliefert(HttpStatusCode status, int versuche)
    {
        var u = new Umgebung();
        u.Backend.Antwort = _ => new HttpResponseMessage(status);

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Equal(versuche, u.Backend.Pfade.Count(p => p.EndsWith("/stundenplan")));
    }

    [Fact]
    public async Task Nicht_erreichbares_Backend_wird_zweimal_erneut_versucht()
    {
        var u = new Umgebung();
        u.Backend.Antwort = _ => throw new HttpRequestException("Stub: nicht erreichbar");

        Assert.False((await u.Lauf()).Erfolg);

        Assert.Equal(6, u.Backend.Lieferungen.Count);
        Assert.Contains("Backend: annahme/stundenplan nicht erreichbar", u.Protokoll.Alles);
    }
}
