using System.Globalization;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Domain;
using Fb4.Backend.Infrastructure.Annahme;
using Microsoft.EntityFrameworkCore;

namespace Fb4.Backend.Infrastructure.Raumplan;

/// <summary>Ein brauchbarer Termin der Lieferung mit seinen Zeitpunkten in UTC.</summary>
public sealed record GelieferterTermin(RaumplanLieferungTermin Termin, DateTimeOffset Beginn, DateTimeOffset Ende);

/// <summary>
/// Nimmt eine Raumplan-Lieferung (INT-009) an — Requirement „Raumtermine des
/// Abrufdienstes annehmen" (Capability <c>backend-and-api</c>). Zwischenspeicher
/// (28 Tage) und Prüfungsbestand (voller Zeitraum) werden in einem einzigen
/// <c>SaveChanges</c> ersetzt; jede Abweisung geschieht vor der ersten Änderung.
/// </summary>
public class RaumplanAnnahme(
    Fb4DbContext db,
    PruefungsbestandAbleitung pruefungen,
    TimeProvider zeit,
    ILogger<RaumplanAnnahme> logger)
{
    public static readonly TimeSpan Zwischenspeicher = TimeSpan.FromDays(28);

    /// <summary>Mindestabdeckung in Tagen, der laufende eingeschlossen.</summary>
    public const int Mindesttage = 183;

    static readonly TimeZoneInfo Ortszeit = TimeZoneInfo.FindSystemTimeZoneById("Europe/Berlin");

    // Ein Backend-Prozess: Gleichzeitige Lieferungen laufen nacheinander, sonst
    // verdoppelte sich der Bestand zwischen Lesen und Ersetzen.
    static readonly SemaphoreSlim Sperre = new(1, 1);

    /// <summary>Beginn des Kalendertags in Ortszeit, als UTC-Zeitpunkt.</summary>
    public static DateTimeOffset Tagesbeginn(DateOnly tag)
    {
        var lokal = tag.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified);
        return new DateTimeOffset(lokal, Ortszeit.GetUtcOffset(lokal)).ToUniversalTime();
    }

    public static DateOnly Ortstag(DateTimeOffset zeitpunkt) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(zeitpunkt, Ortszeit).DateTime);

    public async Task UebernehmenAsync(RaumplanUmschlag lieferung, CancellationToken ct)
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

    async Task ErsetzenAsync(RaumplanUmschlag lieferung, CancellationToken ct)
    {
        var jetzt = zeit.GetUtcNow();
        var heute = Ortstag(jetzt);
        var abgerufenAm = Lieferung.Zeitpunkt(lieferung.AbgerufenAm, jetzt);

        if (lieferung is not { Von: { } von, Bis: { } bis }
            || von > heute || bis < heute.AddDays(Mindesttage - 1))
            throw Lieferung.Unplausibel(
                $"Die Lieferung muss mindestens {Mindesttage} Tage ab {heute:yyyy-MM-dd} abdecken (von, bis).");

        var raeume = (lieferung.Raeume ?? [])
            .Select(r => r?.Trim())
            .Where(r => !string.IsNullOrEmpty(r) && r != RaumAufloesung.Pseudoraum && !r.Contains('\0'))
            .Select(r => r!)
            .Distinct(StringComparer.Ordinal)
            .ToList();
        if (raeume.Count == 0) throw Lieferung.Unplausibel("Die Lieferung nennt keine Räume.");
        if (lieferung.Termine is null) throw Lieferung.Unplausibel("termine fehlt.");

        var stand = await db.RaumplanStand.FindAsync([RaumplanStand.EinzigeId], ct);
        Lieferung.NichtAelter(abgerufenAm, stand?.AbgerufenAm);

        var termine = Brauchbare(lieferung.Termine, von, bis, heute);
        if (termine.Count == 0
            && (await db.RaumplanTermine.AnyAsync(ct) || await db.Pruefungstermine.AnyAsync(ct)))
            throw Lieferung.Unplausibel("Die Lieferung enthält keinen Termin, der Bestand führt aber Termine.");

        var cacheEnde = Tagesbeginn(heute) + Zwischenspeicher;
        var eintraege = termine.Where(t => t.Beginn < cacheEnde).SelectMany(Eintraege).ToList();

        db.RaumplanTermine.RemoveRange(await db.RaumplanTermine.ToListAsync(ct));
        db.RaumplanRaeume.RemoveRange(await db.RaumplanRaeume.ToListAsync(ct));
        db.RaumplanTermine.AddRange(eintraege);
        db.RaumplanRaeume.AddRange(raeume.Select(r => new RaumplanRaum { RoomId = r }));

        if (stand is null) db.RaumplanStand.Add(stand = new RaumplanStand());
        stand.AbgerufenAm = abgerufenAm;

        await pruefungen.VormerkenAsync(termine, Tagesbeginn(heute), abgerufenAm, ct);

        await db.SaveChangesAsync(ct);
        logger.LogInformation(
            "Raumplan angenommen: {Termine} Termine, {Eintraege} Raumeinträge, {Raeume} Räume (Stand {Stand:o})",
            termine.Count, eintraege.Count, raeume.Count, abgerufenAm);
    }

    /// <summary>
    /// Termine ab dem laufenden Tag mit auswertbarer Zeitangabe. Unbrauchbare werden
    /// übersprungen und gesammelt protokolliert, nicht still (SEC-F-060).
    /// </summary>
    List<GelieferterTermin> Brauchbare(
        IReadOnlyList<System.Text.Json.JsonElement> roh, DateOnly von, DateOnly bis, DateOnly heute)
    {
        var liste = new List<GelieferterTermin>(roh.Count);
        var verworfen = new List<string>();
        for (var i = 0; i < roh.Count; i++)
        {
            var t = Lieferung.Termin<RaumplanLieferungTermin>(roh[i], "roomId", "datum", "beginn", "ende", "bezeichnung");
            if (t is null || string.IsNullOrWhiteSpace(t.RoomId) || t.Datum < von || t.Datum > bis)
            {
                verworfen.Add(Lieferung.Stelle("termine", i));
                continue;
            }
            if (t.Datum < heute) continue;
            if (Zeitpunkt(t.Datum, t.Beginn) is not { } beginn || Zeitpunkt(t.Datum, t.Ende) is not { } ende || ende <= beginn)
            {
                verworfen.Add(Lieferung.Stelle("termine", i));
                continue;
            }
            liste.Add(new GelieferterTermin(t, beginn, ende));
        }

        if (verworfen.Count > 0)
            logger.LogWarning(
                "{Anzahl} Raumplan-Termine ohne auswertbare Angaben übersprungen, die ersten: {Stellen}",
                verworfen.Count, string.Join(", ", verworfen.Take(20)));
        return liste;
    }

    /// <summary>Ortszeit <c>HH:mm</c> nach UTC; null bei unmöglicher oder durch die Zeitumstellung fehlender Uhrzeit.</summary>
    static DateTimeOffset? Zeitpunkt(DateOnly tag, string uhrzeit)
    {
        if (!TimeOnly.TryParseExact(uhrzeit, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t))
            return null;
        var lokal = tag.ToDateTime(t, DateTimeKind.Unspecified);
        if (Ortszeit.IsInvalidTime(lokal)) return null;
        return new DateTimeOffset(lokal, Ortszeit.GetUtcOffset(lokal)).ToUniversalTime();
    }

    /// <summary>Je aufgelöstem Raum ein Eintrag.</summary>
    static IEnumerable<RaumplanTerminEintrag> Eintraege(GelieferterTermin g) =>
        RaumAufloesung.RaeumeFuer(g.Termin.RoomId, g.Termin.Bezeichnung).Select(raum => new RaumplanTerminEintrag
        {
            RoomId = raum,
            Name = g.Termin.Bezeichnung,
            Beginn = g.Beginn,
            Ende = g.Ende,
            Weekday = g.Termin.Datum.DayOfWeek.ToString()[..3],
            TimeBegin = g.Termin.Beginn.Replace(":", ""),
            TimeEnd = g.Termin.Ende.Replace(":", ""),
            StudentSet = Gesetzt(g.Termin.StudentSet),
            Lehrende = Gesetzt(g.Termin.Lehrende),
            Note = Gesetzt(g.Termin.Note),
        });

    static string? Gesetzt(string? wert) => string.IsNullOrWhiteSpace(wert) ? null : wert;
}
