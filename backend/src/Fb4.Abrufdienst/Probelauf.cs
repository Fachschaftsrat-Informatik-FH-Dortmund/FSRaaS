using System.Text;
using System.Text.RegularExpressions;

namespace Fb4.Abrufdienst;

/// <summary>Requirement „Probelauf ohne Lieferung". Gibt Zahlen aus, keine Personennamen.</summary>
internal static partial class Probelauf
{
    // Dasselbe Muster wie PruefungsErkennung im Backend.
    [GeneratedRegex(@"^Prüfung(?:en)?(?=\s|$)")]
    private static partial Regex Pruefung();

    public static async Task<int> AusfuehrenAsync(Durchlauf durchlauf, TextWriter ausgabe, CancellationToken ct)
    {
        var ergebnis = await durchlauf.AusfuehrenAsync(backend: null, ct);

        ausgabe.WriteLine("Probelauf, es wird nichts übertragen.");
        if (ergebnis.Stundenplan is { } stundenplan)
        {
            var termine = stundenplan.Lieferung.Studiengaenge.SelectMany(s => s.Termine).ToList();
            ausgabe.WriteLine($"Studiengänge: {stundenplan.Lieferung.Studiengaenge.Count}");
            ausgabe.WriteLine($"Stundenplantermine: {termine.Count}");
            ausgabe.WriteLine(
                $"Stundenplantermine ohne Raumzuordnung: {termine.Count(t => t.RoomId is null || t.RoomId.Trim() == "*")}");
        }
        else
        {
            ausgabe.WriteLine("Stundenplan: nicht abrufbar, siehe Protokoll.");
        }

        if (ergebnis.Raumplan is { } raumplan)
        {
            var termine = raumplan.Lieferung.Termine;
            ausgabe.WriteLine($"Räume: {raumplan.Lieferung.Raeume.Count}");
            ausgabe.WriteLine($"Raumtermine: {termine.Count}");
            ausgabe.WriteLine($"Prüfungen: {termine.Count(t =>
                Pruefung().IsMatch(t.Bezeichnung.Normalize(NormalizationForm.FormC).Trim()))}");
            ausgabe.WriteLine("Raumtermine je Art (type):");
            foreach (var (art, anzahl) in raumplan.Arten) ausgabe.WriteLine($"  {art}: {anzahl}");
            ausgabe.WriteLine($"Unbekannte Räume: {(raumplan.Unbekannt.Count == 0 ? "keine" : string.Join(", ", raumplan.Unbekannt))}");
            ausgabe.WriteLine("Räume für die Konfiguration:");
            for (var i = 0; i < raumplan.Abgefragt.Count; i++)
                ausgabe.WriteLine($"Abruf__ZusaetzlicheRaeume__{i}={raumplan.Abgefragt[i]}");
        }
        else
        {
            ausgabe.WriteLine("Raumplan: nicht abrufbar, siehe Protokoll.");
        }

        ausgabe.WriteLine(ergebnis.Erfolg ? "Alle Abrufe gelungen." : "Mindestens ein Abruf ist gescheitert.");
        return ergebnis.Erfolg ? 0 : 1;
    }
}
