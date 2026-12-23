using System.Globalization;
using Fb4.Backend.Contract.Generated;
using Microsoft.Extensions.Logging;

namespace Fb4.Abrufdienst;

/// <param name="Abgefragt">Abfrageschlüssel der gelieferten Räume, für den Probelauf.</param>
/// <param name="Unbekannt">Abfrageschlüssel, die die Quelle nicht kennt.</param>
/// <param name="Arten">Anzahl der Termine je <c>type</c> der Quelle, für den Probelauf.</param>
internal sealed record Raumergebnis(
    RaumplanLieferung Lieferung, IReadOnlyList<string> Abgefragt, IReadOnlyList<string> Unbekannt,
    IReadOnlyDictionary<string, int> Arten);

/// <summary>Requirement „Raumtermine liefern".</summary>
internal static class Raumabruf
{
    /// <summary>Sechs Abschnitte zu 31 Tagen: mehr als die verlangten 183.</summary>
    public const int Abschnitte = 6;
    public const int TageJeAbschnitt = 31;

    static readonly TimeZoneInfo Ortszeit = TimeZoneInfo.FindSystemTimeZoneById("Europe/Berlin");

    public static async Task<Raumergebnis> AbrufenAsync(
        FbwsClient quelle, TimeProvider zeit, IReadOnlyList<Raumschluessel> ausStundenplan,
        IReadOnlyList<string> zusaetzliche, ISet<string> auffaellig, ILogger logger, CancellationToken ct)
    {
        var abgerufenAm = zeit.GetUtcNow();
        var heute = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(abgerufenAm, Ortszeit).DateTime);
        var bis = heute.AddDays(Abschnitte * TageJeAbschnitt - 1);

        var abfragen = ausStundenplan
            .Concat(zusaetzliche.Select(r => new Raumschluessel(r.Replace(' ', '-'), null)))
            .DistinctBy(r => r.Abfrage, StringComparer.Ordinal)
            .ToList();

        var raeume = new List<string>();
        var termine = new List<RaumplanLieferungTermin>();
        var unbekannt = new List<string>();
        var arten = new SortedDictionary<string, int>(StringComparer.Ordinal);

        foreach (var raum in abfragen)
        {
            var kennung = raum.Kennung;
            var eigene = new List<RaumplanLieferungTermin>();
            var eigeneArten = new List<string>();
            var bekannt = true;

            for (var i = 0; i < Abschnitte; i++)
            {
                var von = heute.AddDays(i * TageJeAbschnitt);
                var ende = von.AddDays(TageJeAbschnitt - 1);
                var pfad = string.Create(CultureInfo.InvariantCulture,
                    $"fbws/rooms/api/{Uri.EscapeDataString(raum.Abfrage)}/events?from={von:yyyy-MM-dd}&to={ende:yyyy-MM-dd}");
                if (await quelle.HoleRaumAsync(pfad, ct) is not { } antwort)
                {
                    bekannt = false;
                    break;
                }

                var leser = new Leser(pfad, auffaellig);
                var room = leser.Pflicht(antwort, "room", "");
                var name = leser.Text(room, "name", "room");
                var gebaeude = leser.Text(room, "building", "room") + " ";
                kennung ??= name.StartsWith(gebaeude, StringComparison.Ordinal) ? name[gebaeude.Length..] : name;

                var j = 0;
                foreach (var e in leser.Liste(leser.Pflicht(antwort, "events", ""), "events"))
                {
                    var ort = $"events[{j++}]";
                    if (!DateOnly.TryParseExact(leser.Text(e, "date", ort), "yyyy-MM-dd",
                            CultureInfo.InvariantCulture, DateTimeStyles.None, out var datum))
                        throw leser.Fehler($"{ort}.date", "ist kein Datum JJJJ-MM-TT");
                    var termin = new RaumplanLieferungTermin
                    {
                        RoomId = kennung,
                        Datum = datum,
                        Beginn = leser.Text(e, "time_begin", ort),
                        Ende = leser.Text(e, "time_end", ort),
                        Bezeichnung = leser.Text(e, "name", ort),
                        StudentSet = leser.Optional(e, "group"),
                        Lehrende = leser.Optional(e, "lecturer"),
                        Note = OhneBuchungsvermerk(leser.Optional(e, "note")),
                    };
                    if (datum < von || datum > ende) continue;
                    eigene.Add(termin);
                    eigeneArten.Add(leser.Optional(e, "type") ?? "(ohne)");
                }
            }

            if (!bekannt)
            {
                unbekannt.Add(raum.Abfrage);
                logger.LogWarning("Die Quelle kennt den Raum {Raum} nicht; er fehlt in der Lieferung", raum.Abfrage);
                continue;
            }

            raeume.Add(kennung!);
            termine.AddRange(eigene);
            foreach (var art in eigeneArten) arten[art] = arten.GetValueOrDefault(art) + 1;
        }

        if (raeume.Count == 0)
            throw new AbrufFehler($"Keiner der {abfragen.Count} Räume ist abrufbar; es wird kein Raumplan geliefert.");

        var lieferung = new RaumplanLieferung
        {
            AbgerufenAm = abgerufenAm,
            Von = heute,
            Bis = bis,
            Raeume = raeume.Distinct(StringComparer.Ordinal).Where(r => r != "*").ToList(),
            Termine = termine,
        };
        return new Raumergebnis(
            lieferung, abfragen.Select(r => r.Abfrage).Except(unbekannt).Order(StringComparer.Ordinal).ToList(), unbekannt, arten);
    }

    /// <summary>Buchungsvermerke tragen Namen und werden nicht übertragen.</summary>
    static string? OhneBuchungsvermerk(string? note) =>
        note?.Trim().StartsWith("gebucht von", StringComparison.OrdinalIgnoreCase) == true ? null : note;
}
