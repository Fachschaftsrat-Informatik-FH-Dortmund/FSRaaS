namespace Fb4.Backend.Domain;

/// <summary>
/// Ein gelieferter Studiengang mit allen Terminen aller Fachsemester und Gruppen.
/// Das Backend filtert nicht darin, deshalb ein Datensatz je Studiengang.
/// </summary>
public class StundenplanStudiengang
{
    public string Kurzname { get; set; } = "";
    public string Name { get; set; } = "";
    public string? Po { get; set; }
    public List<string> Fachsemester { get; set; } = [];

    /// <summary>JSON-Liste nach dem Vertragsschema <c>Stundenplantermin</c>.</summary>
    public string Termine { get; set; } = "[]";
}

/// <summary>Stand des Stundenplan-Bestands (genau eine Zeile, <see cref="Id"/> = 1).</summary>
public class StundenplanStand
{
    public const int EinzigeId = 1;

    public int Id { get; set; } = EinzigeId;

    /// <summary>Abrufzeitpunkt der letzten angenommenen Lieferung.</summary>
    public DateTimeOffset? AbgerufenAm { get; set; }
}
