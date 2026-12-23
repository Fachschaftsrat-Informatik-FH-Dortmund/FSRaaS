using Microsoft.Extensions.Logging;

namespace Fb4.Abrufdienst;

internal sealed record Durchlaufergebnis(Stundenplanergebnis? Stundenplan, Raumergebnis? Raumplan, bool Erfolg);

/// <summary>
/// Ein Durchlauf: Stundenplan und Raumtermine sind getrennte Lieferungen
/// (Requirement „Nur vollständige Lieferungen").
/// </summary>
internal sealed class Durchlauf(
    FbwsClient quelle, AbrufOptionen optionen, TimeProvider zeit, ILogger<Durchlauf> logger)
{
    // Alle seit dem Start im Stundenplan genannten Räume. Sie bleiben, wenn der Plan zum
    // Semesterwechsel dünn wird: Fehlende Räume verschwänden sonst aus der Raumsuche.
    readonly Dictionary<string, Raumschluessel> bekannteRaeume = new(StringComparer.Ordinal);

    /// <param name="backend">Null im Probelauf: abrufen, nichts übertragen.</param>
    public async Task<Durchlaufergebnis> AusfuehrenAsync(BackendClient? backend, CancellationToken ct)
    {
        quelle.SitzungVerwerfen();
        var auffaellig = new SortedSet<string>(StringComparer.Ordinal);
        Stundenplanergebnis? stundenplan = null;
        Raumergebnis? raumplan = null;
        var erfolg = true;

        try
        {
            stundenplan = await Stundenplanabruf.AbrufenAsync(quelle, zeit, auffaellig, ct);
            foreach (var raum in stundenplan.Raeume) bekannteRaeume[raum.Abfrage] = raum;
            if (backend is not null)
            {
                await backend.LiefernAsync("stundenplan", stundenplan.Lieferung, ct);
                logger.LogInformation("Stundenplan geliefert: {Studiengaenge} Studiengänge, {Termine} Termine",
                    stundenplan.Lieferung.Studiengaenge.Count,
                    stundenplan.Lieferung.Studiengaenge.Sum(s => s.Termine.Count));
            }
        }
        catch (Exception e) when (!ct.IsCancellationRequested)
        {
            erfolg = false;
            Melden("Stundenplan", e);
        }

        try
        {
            // Nur die konfigurierten Räume wären ein Bruchteil und ersetzten im Backend den ganzen Bestand.
            if (stundenplan is null && bekannteRaeume.Count == 0)
                throw new AbrufFehler("Ohne Stundenplan sind die Räume nicht bekannt.");
            raumplan = await Raumabruf.AbrufenAsync(
                quelle, zeit, [.. bekannteRaeume.Values], optionen.ZusaetzlicheRaeume, auffaellig, logger, ct);
            if (backend is not null)
            {
                await backend.LiefernAsync("raumplan", raumplan.Lieferung, ct);
                logger.LogInformation("Raumplan geliefert: {Raeume} Räume, {Termine} Termine",
                    raumplan.Lieferung.Raeume.Count, raumplan.Lieferung.Termine.Count);
            }
        }
        catch (Exception e) when (!ct.IsCancellationRequested)
        {
            erfolg = false;
            Melden("Raumplan", e);
        }

        if (auffaellig.Count > 0)
            logger.LogWarning("Felder mit unerwartetem Typ wurden ausgelassen: {Felder}",
                string.Join(", ", auffaellig.Take(20)));
        return new Durchlaufergebnis(stundenplan, raumplan, erfolg);
    }

    void Melden(string lieferung, Exception e)
    {
        if (e is AbrufFehler) logger.LogError("{Lieferung} nicht geliefert: {Meldung}", lieferung, e.Message);
        else logger.LogError(e, "{Lieferung} nicht geliefert", lieferung);
    }
}
