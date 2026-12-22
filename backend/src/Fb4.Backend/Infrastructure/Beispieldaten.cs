using System.Globalization;
using System.Text.Json;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Domain;
using Fb4.Backend.Infrastructure.Annahme;
using Fb4.Backend.Infrastructure.Auth;
using Fb4.Backend.Infrastructure.Raumplan;

namespace Fb4.Backend.Infrastructure;

/// <summary>
/// Erfundene Stundenplan- und Raumdaten für das Testkonto der Store-Prüfung
/// (Requirement „Beispieldaten für das Testkonto der Store-Prüfung"). Alles
/// entsteht aus einer Wochenvorlage, ohne Zugriff auf den Bestand.
/// </summary>
public static class Beispieldaten
{
    const string Studiengang = "BEISPIEL";

    sealed record Vorlage(
        string Modul, string Name, string Art, string Gruppe, DayOfWeek Tag,
        string Beginn, string Ende, string Raum, string Lehrende, string Semester);

    static readonly Raum[] Raeume =
    [
        new() { RoomId = "Z.0.01", Groesse = Raumgroesse.Gross, EkeyZugaenglich = false },
        new() { RoomId = "Z.0.02", Groesse = Raumgroesse.Mittel, EkeyZugaenglich = true },
        new() { RoomId = "Z.1.01", Groesse = Raumgroesse.Mittel, EkeyZugaenglich = false },
        new() { RoomId = "Z.1.02", Groesse = Raumgroesse.Klein, EkeyZugaenglich = true },
    ];

    static readonly Vorlage[] Woche =
    [
        new("90001", "Beispielmodul Programmieren", "V", "A-H", DayOfWeek.Monday, "1015", "1145", "Z.0.01", "Muster", "1"),
        new("90001", "Beispielmodul Programmieren", "P", "A-D", DayOfWeek.Tuesday, "0830", "1000", "Z.1.01", "Muster", "1"),
        new("90001", "Beispielmodul Programmieren", "P", "E-H", DayOfWeek.Tuesday, "1015", "1145", "Z.1.01", "Muster", "1"),
        new("90002", "Beispielmodul Mathematik", "V", "A-H", DayOfWeek.Wednesday, "1015", "1145", "Z.0.01", "Probe", "1"),
        new("90002", "Beispielmodul Mathematik", "Ü", "A-D", DayOfWeek.Thursday, "1200", "1330", "Z.0.02", "Probe", "1"),
        new("90002", "Beispielmodul Mathematik", "Ü", "E-H", DayOfWeek.Friday, "1015", "1145", "Z.0.02", "Probe", "1"),
        new("90003", "Beispielmodul Datenbanken", "V", "A-H", DayOfWeek.Monday, "1415", "1545", "Z.0.01", "Test", "3"),
        new("90003", "Beispielmodul Datenbanken", "P", "A-H", DayOfWeek.Thursday, "0830", "1000", "Z.1.02", "Test", "3"),
        new("90004", "Beispielmodul Softwaretechnik", "V", "A-H", DayOfWeek.Wednesday, "1415", "1545", "Z.0.02", "Vorlage", "3"),
    ];

    /// <summary>
    /// Beantwortet Anfragen des Testkontos. Steht vor der Autorisierung: Was hier
    /// fehlt, scheitert dort mit 403, weil das Testkonto die Berechtigung
    /// „FB4-Angehörige" nicht hat. Echte Daten erreicht es so nie.
    /// </summary>
    public static IApplicationBuilder UseBeispieldatenFuerTestkonto(this IApplicationBuilder app) => app.Use(async (http, next) =>
    {
        if (!http.User.IsInRole(AuthSetup.TestkontoRolle)
            || (http.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText is not { } muster
            || await AntwortAsync(http, muster) is not { } antwort)
        {
            await next(http);
            return;
        }
        http.Response.Headers.CacheControl = "private, no-store";
        await antwort.ExecuteAsync(http);
    });

    static async Task<IResult?> AntwortAsync(HttpContext http, string muster)
    {
        var jetzt = http.RequestServices.GetRequiredService<TimeProvider>().GetUtcNow();
        var standAlter = Aktualitaet.StandAlter(jetzt, jetzt);
        string Wert(string name) => http.Request.RouteValues[name]?.ToString() ?? "";

        switch ($"{http.Request.Method} {muster}")
        {
            case "GET /v1/raeume":
                return Results.Ok(Raeume);

            case "GET /v1/raeume/laufwege":
                return Results.Ok(new Laufweg[]
                {
                    new() { VonRoomId = "Z.0.01", NachRoomId = "Z.0.02", Gewicht = 1 },
                    new() { VonRoomId = "Z.0.01", NachRoomId = "Z.1.01", Gewicht = 2 },
                    new() { VonRoomId = "Z.1.01", NachRoomId = "Z.1.02", Gewicht = 1 },
                });

            case "GET /v1/raeume/uebersicht":
                var zeitpunkt = http.Request.Query["zeitpunkt"].ToString();
                var t = jetzt;
                if (zeitpunkt.Length > 0 && !DateTimeOffset.TryParse(
                        zeitpunkt, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out t))
                    throw ApiException.BadRequest("zeitpunkt_ungueltig", "Der Zeitpunkt muss als ISO-8601-Zeitangabe angegeben sein.");
                return Results.Ok(new { raeume = Raeume.Select(r => Status(r, t)).ToList(), standAlter });

            case "GET /v1/raeume/{roomId}/belegung":
                var datum = http.Request.Query["datum"].ToString();
                var tag = Ortstag(jetzt);
                if (datum.Length > 0 && !DateOnly.TryParseExact(
                        datum, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out tag))
                    throw ApiException.BadRequest("datum_ungueltig", "Das Datum muss im Format JJJJ-MM-TT angegeben sein.");
                return Results.Ok(new { termine = Belegung(Bekannt(Wert("roomId")), tag).ToList(), standAlter });

            case "GET /v1/raumplan/termine":
                return Results.Ok(new
                {
                    termine = Woche.Select(v => new RaumplanTermin
                    {
                        RoomId = v.Raum,
                        Wochentag = Kuerzel(v.Tag),
                        Beginn = v.Beginn,
                        Ende = v.Ende,
                        Bezeichnung = v.Name,
                        StudentSet = v.Gruppe,
                        Lehrende = v.Lehrende,
                    }).ToList(),
                    standAlter,
                });

            case "GET /v1/stundenplan/studiengaenge":
                return Results.Ok(new
                {
                    studiengaenge = new Studiengang[]
                    {
                        new() { Kurzname = Studiengang, Name = "Beispielstudiengang Informatik", Fachsemester = ["1", "3"] },
                    },
                    standAlter,
                });

            case "GET /v1/stundenplan/studiengaenge/{kurzname}/termine":
                if (Wert("kurzname") != Studiengang)
                    throw ApiException.NotFound("studiengang_unbekannt", "Diesen Studiengang gibt es im Bestand nicht.");
                return Results.Ok(new
                {
                    termine = Woche.Select(v => new Stundenplantermin
                    {
                        CourseId = v.Modul,
                        Name = v.Name,
                        CourseType = v.Art,
                        StudentSet = v.Gruppe,
                        Weekday = Kuerzel(v.Tag),
                        TimeBegin = v.Beginn,
                        TimeEnd = v.Ende,
                        RoomId = v.Raum,
                        LecturerName = v.Lehrende,
                        Grade = v.Semester,
                    }).ToList(),
                    standAlter,
                });

            case "GET /v1/stundenplan/pruefungsplan":
                return Results.Ok(new
                {
                    pruefungen = Pruefungen(jetzt),
                    vollstaendigkeit = new Pruefungsbestandsvollstaendigkeit
                    {
                        Quelle = "raumplan",
                        Vollstaendig = false,
                        AbdeckungAnteil = PruefungsbestandAbleitung.AbdeckungAnteil,
                        AbdeckungGemessenAm = PruefungsbestandAbleitung.AbdeckungGemessenAm,
                    },
                    standAlter,
                });

            case "GET /v1/stundenplan/pruefungsplan/stand":
                return Results.Ok(new { geaendertAm = RaumplanAnnahme.Tagesbeginn(Monatsbeginn(jetzt)) });

            case "POST /v1/raeume/{roomId}/besetzt-meldungen":
                Bekannt(Wert("roomId"));
                if (!Guid.TryParse(http.Request.Headers["Idempotency-Key"].ToString(), out var id) || id == Guid.Empty)
                    throw ApiException.BadRequest("idempotenz_schluessel_ungueltig",
                        "Der Kopf Idempotency-Key fehlt oder ist keine UUID.");
                BesetztMeldungEingabe? eingabe = null;
                try
                {
                    if (http.Request.HasJsonContentType())
                        eingabe = await http.Request.ReadFromJsonAsync<BesetztMeldungEingabe>(http.RequestAborted);
                }
                catch (JsonException)
                {
                    // Unlesbarer Rumpf: unten wie ein fehlender beantwortet.
                }
                if (eingabe is null || eingabe.GemeldetAm == default)
                    throw ApiException.BadRequest("gemeldet_am_fehlt", "Der Auslösezeitpunkt gemeldetAm fehlt.");
                var gemeldetAm = (eingabe.GemeldetAm > jetzt ? jetzt : eingabe.GemeldetAm).ToUniversalTime();
                return Results.Accepted(value: new BesetztMeldungQuittung
                {
                    MeldungId = id,
                    GueltigBis = gemeldetAm + BesetztMeldung.Gueltigkeit,
                });

            case "DELETE /v1/raeume/{roomId}/besetzt-meldungen/{meldungId:guid}":
                return Results.NoContent();

            default:
                return null;
        }
    }

    static string Bekannt(string roomId) =>
        Raeume.Any(r => r.RoomId == roomId)
            ? roomId
            : throw ApiException.NotFound("raum_unbekannt",
                "Dieser Raum ist weder im Raumplan noch in der gepflegten Raumliste bekannt.");

    static RaumStatus Status(Raum raum, DateTimeOffset t)
    {
        // Eine Woche voraus genügt: Die Vorlage wiederholt sich wöchentlich.
        var heute = Ortstag(t);
        var termine = Enumerable.Range(0, 8).SelectMany(n => Belegung(raum.RoomId, heute.AddDays(n))).ToList();
        var laufend = termine.FirstOrDefault(x => x.Beginn <= t && x.Ende > t);
        return new RaumStatus
        {
            RoomId = raum.RoomId,
            Zustand = laufend is null ? "frei" : "belegt",
            Groesse = raum.Groesse,
            EkeyZugaenglich = raum.EkeyZugaenglich,
            AktuellerTermin = laufend,
            NaechsterTermin = laufend is null ? termine.FirstOrDefault(x => x.Beginn > t) : null,
            BesetztMeldungen = 0,
        };
    }

    static IEnumerable<Raumtermin> Belegung(string roomId, DateOnly tag) =>
        Woche.Where(v => v.Raum == roomId && v.Tag == tag.DayOfWeek)
            .OrderBy(v => v.Beginn, StringComparer.Ordinal)
            .Select(v => new Raumtermin
            {
                RoomId = roomId,
                Beginn = Zeitpunkt(tag, v.Beginn),
                Ende = Zeitpunkt(tag, v.Ende),
                Bezeichnung = v.Name,
                Art = "lehrveranstaltung",
            });

    /// <summary>
    /// Am ersten Dienstag und Donnerstag des übernächsten Monats. Nur vom
    /// Kalendermonat abhängig, damit die App keine Verlegungen meldet.
    /// </summary>
    static List<Pruefungstermin> Pruefungen(DateTimeOffset jetzt)
    {
        var monat = Monatsbeginn(jetzt).AddMonths(2);
        return
        [
            Pruefung("90001", "Beispielmodul Programmieren", Erster(monat, DayOfWeek.Tuesday), "0900", "1100"),
            Pruefung("90003", "Beispielmodul Datenbanken", Erster(monat, DayOfWeek.Thursday).AddDays(7), "1300", "1430"),
        ];

        static Pruefungstermin Pruefung(string modul, string name, DateOnly tag, string beginn, string ende) => new()
        {
            Modulnummer = modul,
            Bezeichnung = name,
            Raeume = ["Z.0.01"],
            Beginn = Zeitpunkt(tag, beginn),
            Ende = Zeitpunkt(tag, ende),
        };

        static DateOnly Erster(DateOnly monat, DayOfWeek tag) =>
            monat.AddDays(((int)tag - (int)monat.DayOfWeek + 7) % 7);
    }

    static string Kuerzel(DayOfWeek tag) => tag.ToString()[..3];

    static DateOnly Ortstag(DateTimeOffset t) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(t, Endpoints.RaumplanEndpoints.Ortszeit).DateTime);

    static DateOnly Monatsbeginn(DateTimeOffset t)
    {
        var tag = Ortstag(t);
        return new DateOnly(tag.Year, tag.Month, 1);
    }

    static DateTimeOffset Zeitpunkt(DateOnly tag, string hhmm)
    {
        var lokal = tag.ToDateTime(TimeOnly.ParseExact(hhmm, "HHmm", CultureInfo.InvariantCulture));
        return new DateTimeOffset(lokal, Endpoints.RaumplanEndpoints.Ortszeit.GetUtcOffset(lokal)).ToUniversalTime();
    }
}
