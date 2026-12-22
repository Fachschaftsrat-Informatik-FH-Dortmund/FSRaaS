using System.Globalization;
using System.Text.Json;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Domain;
using Fb4.Backend.Infrastructure.Annahme;
using Microsoft.EntityFrameworkCore;

namespace Fb4.Backend.Infrastructure.Stundenplan;

/// <summary>
/// Nimmt eine Stundenplan-Lieferung (INT-001, INT-002) an — Requirement
/// „Stundenplandaten annehmen und ausliefern" (Capability <c>backend-and-api</c>).
/// Immer der vollständige Bestand; jede Abweisung geschieht vor der ersten Änderung.
/// </summary>
public class StundenplanAnnahme(Fb4DbContext db, TimeProvider zeit, ILogger<StundenplanAnnahme> logger)
{
    static readonly string[] Wochentage = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    // Gleichzeitige Lieferungen laufen nacheinander (ein Backend-Prozess).
    static readonly SemaphoreSlim Sperre = new(1, 1);

    public async Task UebernehmenAsync(StundenplanUmschlag lieferung, CancellationToken ct)
    {
        await Sperre.WaitAsync(ct);
        try
        {
            await ErsetzenAsync(lieferung, ct);
        }
        finally
        {
            Sperre.Release();
        }
    }

    async Task ErsetzenAsync(StundenplanUmschlag lieferung, CancellationToken ct)
    {
        var abgerufenAm = Lieferung.Zeitpunkt(lieferung.AbgerufenAm, zeit.GetUtcNow());
        var (neu, anzahl) = Eintraege(lieferung);

        var stand = await db.StundenplanStand.FindAsync([StundenplanStand.EinzigeId], ct);
        Lieferung.NichtAelter(abgerufenAm, stand?.AbgerufenAm);

        var alt = await db.StundenplanStudiengaenge.ToListAsync(ct);
        if (anzahl == 0 && alt.Any(s => s.Termine != "[]"))
            throw Lieferung.Unplausibel("Die Lieferung enthält keinen Termin, der Bestand führt aber Termine.");

        db.StundenplanStudiengaenge.RemoveRange(alt);
        db.StundenplanStudiengaenge.AddRange(neu);
        if (stand is null) db.StundenplanStand.Add(stand = new StundenplanStand());
        stand.AbgerufenAm = abgerufenAm;

        await db.SaveChangesAsync(ct);
        logger.LogInformation(
            "Stundenplan angenommen: {Studiengaenge} Studiengänge, {Termine} Termine (Stand {Stand:o})",
            neu.Count, anzahl, abgerufenAm);
    }

    /// <summary>
    /// Prüft die Struktur der Lieferung und übernimmt die brauchbaren Termine;
    /// unbrauchbare werden übersprungen und gesammelt protokolliert (SEC-F-060).
    /// </summary>
    (List<StundenplanStudiengang> Studiengaenge, int Termine) Eintraege(StundenplanUmschlag lieferung)
    {
        if (lieferung.Studiengaenge is not { Count: > 0 })
            throw Lieferung.Unplausibel("Die Lieferung enthält keine Studiengänge.");

        var liste = new List<StundenplanStudiengang>(lieferung.Studiengaenge.Count);
        var kurznamen = new HashSet<string>(StringComparer.Ordinal);
        var verworfen = new List<string>();
        var anzahl = 0;
        foreach (var eintrag in lieferung.Studiengaenge)
        {
            var kurzname = eintrag?.Studiengang?.Kurzname?.Trim();
            var name = eintrag?.Studiengang?.Name;
            var po = eintrag?.Studiengang?.Po;
            var fachsemester = (eintrag?.Studiengang?.Fachsemester ?? []).Where(f => f is not null).ToList();
            if (eintrag?.Termine is null || string.IsNullOrEmpty(kurzname) || string.IsNullOrWhiteSpace(name))
                throw Lieferung.Unplausibel("Jeder Studiengang braucht kurzname, name und eine Terminliste.");
            if (new[] { kurzname, name, po ?? "" }.Concat(fachsemester).Any(w => w.Contains('\0')))
                throw Lieferung.Unplausibel("Ein Studiengang enthält ein Nullzeichen.");
            if (!kurznamen.Add(kurzname))
                throw Lieferung.Unplausibel($"Der Kurzname „{kurzname}“ kommt mehrfach vor.");

            var termine = new List<Stundenplantermin>(eintrag.Termine.Count);
            for (var i = 0; i < eintrag.Termine.Count; i++)
            {
                if (Brauchbar(eintrag.Termine[i]) is { } termin) termine.Add(termin);
                else verworfen.Add(Lieferung.Stelle(kurzname, i));
            }
            anzahl += termine.Count;
            liste.Add(new StundenplanStudiengang
            {
                Kurzname = kurzname,
                Name = name,
                Po = po,
                Fachsemester = fachsemester,
                Termine = JsonSerializer.Serialize(termine, JsonSerializerOptions.Web),
            });
        }

        if (verworfen.Count > 0)
            logger.LogWarning(
                "{Anzahl} unbrauchbare Stundenplan-Termine übersprungen, die ersten: {Stellen}",
                verworfen.Count, string.Join(", ", verworfen.Take(20)));
        return (liste, anzahl);
    }

    static Stundenplantermin? Brauchbar(JsonElement element)
    {
        var t = Lieferung.Termin<Stundenplantermin>(
            element, "name", "courseType", "studentSet", "weekday", "timeBegin", "timeEnd");
        return t is not null
            && !string.IsNullOrWhiteSpace(t.Name)
            && !string.IsNullOrWhiteSpace(t.CourseType)
            && Wochentage.Contains(t.Weekday)
            && Uhrzeit(t.TimeBegin) is { } beginn && Uhrzeit(t.TimeEnd) is { } ende && ende > beginn
                ? t
                : null;
    }

    static TimeOnly? Uhrzeit(string hhmm) =>
        TimeOnly.TryParseExact(hhmm, "HHmm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t) ? t : null;
}
