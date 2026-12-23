using System.Text.Json;
using Fb4.Backend.Contract.Generated;

namespace Fb4.Backend.Infrastructure.Annahme;

// Äußere Form der Lieferungen (api-contract.yaml, RaumplanLieferung und
// StundenplanLieferung). Die Termine bleiben zunächst roh: Ein einzelner
// unbrauchbarer Termin darf nicht schon beim Lesen die ganze Lieferung kippen.

public sealed record RaumplanUmschlag(
    DateTimeOffset? AbgerufenAm,
    DateOnly? Von,
    DateOnly? Bis,
    IReadOnlyList<string?>? Raeume,
    IReadOnlyList<JsonElement>? Termine);

public sealed record StundenplanUmschlag(
    DateTimeOffset? AbgerufenAm,
    IReadOnlyList<StudiengangUmschlag?>? Studiengaenge);

public sealed record StudiengangUmschlag(Studiengang? Studiengang, IReadOnlyList<JsonElement>? Termine);

/// <summary>Gemeinsame Prüfungen beider Lieferungen.</summary>
public static class Lieferung
{
    /// <summary>Uhrentoleranz für den Abrufzeitpunkt.</summary>
    public static readonly TimeSpan Uhrentoleranz = TimeSpan.FromMinutes(5);

    public static ApiException Unplausibel(string detail) =>
        new(StatusCodes.Status422UnprocessableEntity, "lieferung_unplausibel",
            "Die Lieferung ist unplausibel; der bisherige Bestand bleibt.", detail);

    /// <summary>
    /// Der Abrufzeitpunkt in UTC, auf Mikrosekunden gekürzt: genauer speichert
    /// PostgreSQL nicht, eine Wiederholung gälte sonst als älter.
    /// </summary>
    public static DateTimeOffset Zeitpunkt(DateTimeOffset? abgerufenAm, DateTimeOffset jetzt)
    {
        if (abgerufenAm is not { } wert) throw Unplausibel("abgerufenAm fehlt.");
        var utc = new DateTimeOffset(wert.UtcTicks - wert.UtcTicks % TimeSpan.TicksPerMicrosecond, TimeSpan.Zero);
        if (utc > jetzt + Uhrentoleranz) throw Unplausibel("abgerufenAm liegt in der Zukunft.");
        return utc;
    }

    public static void NichtAelter(DateTimeOffset neu, DateTimeOffset? vorhanden)
    {
        if (neu < vorhanden)
            throw Unplausibel($"Die Lieferung ist älter als der vorhandene Stand von {vorhanden:o}.");
    }

    /// <summary>
    /// Liest einen Termin: Objekt, alle Pflichtfelder als Zeichenkette vorhanden,
    /// kein Nullzeichen (das PostgreSQL ablehnt). Sonst null.
    /// </summary>
    public static T? Termin<T>(JsonElement element, params ReadOnlySpan<string> pflichtfelder) where T : class
    {
        if (element.ValueKind != JsonValueKind.Object) return null;
        foreach (var feld in pflichtfelder)
            if (!element.TryGetProperty(feld, out var wert) || wert.ValueKind != JsonValueKind.String)
                return null;
        if (element.GetRawText().Contains("\\u0000", StringComparison.Ordinal)) return null;
        try
        {
            return element.Deserialize<T>(JsonSerializerOptions.Web);
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException)
        {
            return null;
        }
    }

    /// <summary>Kennung für die Sammelmeldung über übersprungene Termine (ohne Inhalt).</summary>
    public static string Stelle(string liste, int index) => $"{liste}[{index}]";
}
