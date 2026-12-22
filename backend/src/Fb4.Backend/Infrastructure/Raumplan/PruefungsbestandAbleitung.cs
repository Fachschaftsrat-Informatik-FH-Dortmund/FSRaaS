using Fb4.Backend.Domain;
using Microsoft.EntityFrameworkCore;

namespace Fb4.Backend.Infrastructure.Raumplan;

/// <summary>
/// Leitet den Prüfungsbestand aus dem Raumplan (INT-009) ab — Requirements
/// „Ableitung des Prüfungsbestands aus dem Raumplan" und „Allgemeine
/// Aktualisierungsmeldung bei geändertem Prüfungsplan" (Capability
/// <c>backend-and-api</c>). Grundlage ist die ganze Lieferung, nicht nur der
/// 28-Tage-Zwischenspeicher: Prüfungen stehen im Median 55 Tage vorher im Raumplan,
/// die Anmeldefrist endet rund sieben Wochen vorher (INT-009-Spike, 2026-09-07).
/// </summary>
public class PruefungsbestandAbleitung(
    Fb4DbContext db, TimeProvider zeit, ILogger<PruefungsbestandAbleitung> logger)
{
    /// <summary>
    /// Zuletzt gemessene Abdeckung des offiziellen Prüfungsplans durch den Raumplan:
    /// 64 von 91 Modulen, SoSe 2026 (INT-009-Spike, 2026-09-07). Bewusst eine
    /// Konstante mit Quelle statt einer Konfiguration, die niemand nachpflegt —
    /// eine Nachmessung ist eine Codeänderung mit Spec-Bezug.
    /// </summary>
    public const decimal AbdeckungAnteil = 0.70m;

    public static readonly DateOnly AbdeckungGemessenAm = new(2026, 9, 7);

    /// <summary>
    /// Merkt den neuen Bestand im Change-Tracker vor; festgeschrieben wird er
    /// gemeinsam mit dem Raumplan (<see cref="RaumplanAnnahme"/>).
    /// </summary>
    public async Task VormerkenAsync(
        IReadOnlyList<GelieferterTermin> termine, DateTimeOffset von, DateTimeOffset abgerufenAm, CancellationToken ct)
    {
        var stand = await db.PruefungsbestandStand.FindAsync([PruefungsbestandStand.EinzigeId], ct);
        if (stand is null) db.PruefungsbestandStand.Add(stand = new PruefungsbestandStand());

        var alt = await db.Pruefungstermine.ToListAsync(ct);
        var neu = Ableiten(termine);

        if (alt.Count > 0 && neu.Count == 0)
            // Formal korrekt nach dem Prüfungszeitraum, aber auch das Bild einer
            // Namensänderung beim Fachbereich — nicht still übernehmen (SEC-F-060).
            logger.LogWarning(
                "Prüfungsbestand fällt von {Alt} auf 0 Prüfungen, obwohl die Lieferung {Termine} Termine enthält — " +
                "Namensmuster „Prüfung …\" prüfen, falls der Prüfungszeitraum nicht gerade vorüber ist.",
                alt.Count, termine.Count);

        if (stand.AbgerufenAm is null || Weicht(alt, neu, von))
        {
            stand.GeaendertAm = zeit.GetUtcNow();
            logger.LogInformation("Prüfungsbestand geändert: {Anzahl} Prüfungen", neu.Count);
        }

        db.Pruefungstermine.RemoveRange(alt);
        db.Pruefungstermine.AddRange(neu);
        stand.AbgerufenAm = abgerufenAm;
    }

    /// <summary>
    /// Erkennt Prüfungen und führt Einträge mit gleichem Namen, Beginn und Ende zu
    /// einem Termin mit allen Räumen zusammen. Nicht auflösbare Namen bleiben als
    /// Prüfung ohne Modulbezug und werden je Lieferung in einer Warnung gesammelt.
    /// </summary>
    List<PruefungsterminEintrag> Ableiten(IReadOnlyList<GelieferterTermin> termine)
    {
        var jeSchluessel = new Dictionary<(string, DateTimeOffset, DateTimeOffset), PruefungsterminEintrag>();
        var ohneModulbezug = new SortedSet<string>(StringComparer.Ordinal);

        foreach (var (t, beginn, ende) in termine)
        {
            if (PruefungsErkennung.Erkenne(t.Bezeichnung) is not { } erkannt) continue;
            var name = PruefungsErkennung.Normalisiert(t.Bezeichnung);
            if (erkannt.Modulnummer is null) ohneModulbezug.Add(name);

            var schluessel = (name, beginn, ende);
            if (!jeSchluessel.TryGetValue(schluessel, out var eintrag))
            {
                eintrag = new PruefungsterminEintrag
                {
                    Name = name,
                    Modulnummer = erkannt.Modulnummer,
                    Bezeichnung = erkannt.Bezeichnung,
                    Beginn = beginn,
                    Ende = ende,
                };
                jeSchluessel.Add(schluessel, eintrag);
            }
            foreach (var raum in RaumAufloesung.RaeumeFuer(t.RoomId, t.Bezeichnung))
                if (raum != RaumAufloesung.Pseudoraum && !eintrag.Raeume.Contains(raum))
                    eintrag.Raeume.Add(raum);
        }

        if (ohneModulbezug.Count > 0)
            logger.LogWarning(
                "{Anzahl} Prüfungseinträge ohne auflösbare Modulnummer, als Prüfung ohne Modulbezug geführt: {Namen}",
                ohneModulbezug.Count, string.Join(" | ", ohneModulbezug));

        foreach (var e in jeSchluessel.Values) e.Raeume.Sort(StringComparer.Ordinal);
        return jeSchluessel.Values.OrderBy(e => e.Beginn).ThenBy(e => e.Name, StringComparer.Ordinal).ToList();
    }

    /// <summary>
    /// Weicht der neue Bestand vom alten ab? Prüfungen, die vor Beginn des neuen
    /// Zeitraums endeten, fallen nur durch Zeitablauf heraus und zählen nicht.
    /// </summary>
    static bool Weicht(List<PruefungsterminEintrag> alt, List<PruefungsterminEintrag> neu, DateTimeOffset von)
    {
        var altRelevant = alt.Where(e => e.Ende > von).Select(Fingerabdruck).ToHashSet(StringComparer.Ordinal);
        var neuSet = neu.Select(Fingerabdruck).ToHashSet(StringComparer.Ordinal);
        return !altRelevant.SetEquals(neuSet);
    }

    static string Fingerabdruck(PruefungsterminEintrag e) => string.Join('\u001f',
        e.Modulnummer ?? "", e.Bezeichnung, e.Beginn.ToUnixTimeSeconds(), e.Ende.ToUnixTimeSeconds(),
        string.Join(',', e.Raeume.Order(StringComparer.Ordinal)));
}
