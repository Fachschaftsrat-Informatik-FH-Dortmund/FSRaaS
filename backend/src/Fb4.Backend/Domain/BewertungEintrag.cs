namespace Fb4.Backend.Domain;

/// <summary>
/// Gespeicherte Mensa-Bewertung (Capability <c>backend-and-api</c>, Requirement
/// „Serverseitige Speicherung von Mensa-Bewertungen"). Außer der Kennung des Kontos
/// trägt sie keine Angabe zur Person, weder Name noch Anzeigename.
/// </summary>
public class BewertungEintrag
{
    public const int GerichtSchluesselMaxLaenge = 500;

    /// <summary>Älter darf der Auslösezeitpunkt beim Eingang nicht sein.</summary>
    public static readonly TimeSpan HoechstesAlter = TimeSpan.FromDays(8);

    /// <summary>Idempotenz-Schlüssel der Abgabe und Kennung zum Ändern und Löschen.</summary>
    public Guid Id { get; set; }

    /// <summary>Claim <c>sub</c>; leer, sobald eine Kontolöschung die Bewertung entkoppelt.</summary>
    public string? KontoId { get; set; }

    public string GerichtSchluessel { get; set; } = "";

    /// <summary>1 = schlecht, 2 = gut, 3 = sehr gut.</summary>
    public int Stufe { get; set; }

    /// <summary>Auslösezeitpunkt auf dem Gerät in UTC, gekappt auf den Eingangszeitpunkt.</summary>
    public DateTimeOffset AbgegebenAm { get; set; }

    /// <summary>Kalendertag von <see cref="AbgegebenAm"/> in Europe/Berlin.</summary>
    public DateOnly Tag { get; set; }
}
