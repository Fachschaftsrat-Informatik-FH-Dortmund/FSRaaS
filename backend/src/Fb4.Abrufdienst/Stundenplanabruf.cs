using System.Globalization;
using System.Text.Json;
using Fb4.Backend.Contract.Generated;

namespace Fb4.Abrufdienst;

/// <summary>Ein abzufragender Raum: Schlüssel der Quelle und Kennung in der Lieferung.</summary>
/// <param name="Kennung">Null bei zusätzlich konfigurierten Räumen; dann nennt sie die Antwort.</param>
internal sealed record Raumschluessel(string Abfrage, string? Kennung);

internal sealed record Stundenplanergebnis(StundenplanLieferung Lieferung, IReadOnlyList<Raumschluessel> Raeume);

/// <summary>Requirement „Stundenplan liefern".</summary>
internal static class Stundenplanabruf
{
    const string Studiengaenge = "fbws/timetable/api/courses";

    public static async Task<Stundenplanergebnis> AbrufenAsync(
        FbwsClient quelle, TimeProvider zeit, ISet<string> auffaellig, CancellationToken ct)
    {
        var abgerufenAm = zeit.GetUtcNow();
        var raeume = new Dictionary<string, Raumschluessel>(StringComparer.Ordinal);
        var liste = new List<StudiengangLieferung>();

        var leser = new Leser(Studiengaenge, auffaellig);
        var i = 0;
        foreach (var eintrag in leser.Liste(await quelle.HoleAsync(Studiengaenge, ct), "(Antwort)"))
        {
            var stelle = $"[{i++}]";
            var key = leser.Text(eintrag, "key", stelle);
            var name = leser.Text(eintrag, "name", stelle);
            var fachsemester = leser.Liste(leser.Pflicht(eintrag, "grades", stelle), $"{stelle}.grades")
                .Select(g => Leser.Wert(g, zahlErlaubt: true) ?? throw leser.Fehler($"{stelle}.grades", "hat den falschen Typ"))
                .ToList();
            var po = leser.Optional(eintrag, "po");

            var termine = new List<Stundenplantermin>();
            foreach (var grade in fachsemester.Distinct(StringComparer.Ordinal))
            {
                var pfad = $"{Studiengaenge}/{Teil(key)}/{Teil(grade)}/events?set=*";
                var antwort = new Leser(pfad, auffaellig);
                var j = 0;
                var events = antwort.Pflicht(await quelle.HoleAsync(pfad, ct), "events", "");
                foreach (var e in antwort.Liste(events, "events"))
                {
                    var ort = $"events[{j++}]";
                    var roomId = antwort.TextOderNull(e, "roomId", ort);
                    var roomName = antwort.TextOderNull(e, "roomName", ort);
                    Merken(raeume, roomName, roomId);
                    termine.Add(Termin(antwort, e, ort, roomId));
                }
            }

            liste.Add(new StudiengangLieferung
            {
                Studiengang = new Studiengang
                {
                    Kurzname = key,
                    Name = name,
                    Po = po == "NULL" ? null : po,
                    Fachsemester = fachsemester,
                },
                Termine = termine.Distinct().ToList(),
            });
        }

        return new Stundenplanergebnis(
            new StundenplanLieferung { AbgerufenAm = abgerufenAm, Studiengaenge = liste },
            raeume.Values.ToList());
    }

    /// <summary>Pfadteil kodiert; <c>*</c> erwartet die Quelle unkodiert.</summary>
    static string Teil(string wert) => Uri.EscapeDataString(wert).Replace("%2A", "*");

    static void Merken(Dictionary<string, Raumschluessel> raeume, string? roomName, string? roomId)
    {
        if (string.IsNullOrWhiteSpace(roomId) || roomId.Trim() == "*") return;
        if (string.IsNullOrWhiteSpace(roomName) || roomName.Contains('*')) return;
        var abfrage = roomName.Trim().Replace(' ', '-');
        raeume.TryAdd(abfrage, new Raumschluessel(abfrage, roomId.Trim()));
    }

    // Das Feld „description" wird bewusst nie gelesen.
    static Stundenplantermin Termin(Leser leser, JsonElement e, string stelle, string? roomId)
    {
        string Pflicht(string name) => leser.Text(e, name, stelle, zahlErlaubt: true);
        return new Stundenplantermin
        {
            CourseId = leser.Optional(e, "courseId"),
            Name = Pflicht("name"),
            CourseType = Pflicht("courseType"),
            StudentSet = Pflicht("studentSet"),
            Weekday = Pflicht("weekday"),
            TimeBegin = Uhrzeit(Pflicht("timeBegin")),
            TimeEnd = Uhrzeit(Pflicht("timeEnd")),
            RoomId = string.IsNullOrWhiteSpace(roomId) ? null : roomId,
            LecturerName = leser.Optional(e, "lecturerName") ?? leser.Optional(e, "lecturerSurname"),
            Grade = leser.Optional(e, "grade"),
            ExaminationReg = leser.Optional(e, "examinationReg"),
            Note = leser.Optional(e, "note"),
            GueltigVon = Zeitpunkt(leser.Optional(e, "dateBegin")),
            GueltigBis = Zeitpunkt(leser.Optional(e, "dateEnd")),
        };
    }

    /// <summary>Die Quelle lässt die führende Null weg (<c>920</c>).</summary>
    static string Uhrzeit(string hhmm) => hhmm.Length is > 0 and < 4 ? hhmm.PadLeft(4, '0') : hhmm;

    static DateTimeOffset? Zeitpunkt(string? sekunden) =>
        long.TryParse(sekunden, NumberStyles.Integer, CultureInfo.InvariantCulture, out var s)
        && s is >= 0 and <= 253402300799
            ? DateTimeOffset.FromUnixTimeSeconds(s)
            : null;
}
