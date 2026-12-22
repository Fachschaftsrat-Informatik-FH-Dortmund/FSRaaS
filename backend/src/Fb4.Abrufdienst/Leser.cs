using System.Text.Json;

namespace Fb4.Abrufdienst;

/// <summary>
/// Liest eine Antwort der Quelle (Requirement „Nur vollständige Lieferungen"):
/// Pflichtfelder streng, mit Schnittstelle und Feld in der Meldung; optionale
/// nachsichtig, unerwartete Typen dort werden gesammelt und gemeldet.
/// </summary>
internal sealed class Leser(string schnittstelle, ISet<string> auffaellig)
{
    public AbrufFehler Fehler(string feld, string was) => new($"Quelle: {schnittstelle}: Feld {feld} {was}.");

    public JsonElement.ArrayEnumerator Liste(JsonElement wert, string feld) =>
        wert.ValueKind == JsonValueKind.Array ? wert.EnumerateArray() : throw Fehler(feld, "ist keine Liste");

    public JsonElement Pflicht(JsonElement objekt, string name, string stelle)
    {
        if (objekt.ValueKind != JsonValueKind.Object) throw Fehler(stelle, "ist kein Objekt");
        return objekt.TryGetProperty(name, out var wert) ? wert : throw Fehler(Pfad(stelle, name), "fehlt");
    }

    /// <summary>Pflichtfeld als Zeichenkette; auf Wunsch auch als Zahl.</summary>
    public string Text(JsonElement objekt, string name, string stelle, bool zahlErlaubt = false) =>
        Wert(Pflicht(objekt, name, stelle), zahlErlaubt)
        ?? throw Fehler(Pfad(stelle, name), "hat den falschen Typ");

    /// <summary>Muss vorhanden sein, darf aber null sein.</summary>
    public string? TextOderNull(JsonElement objekt, string name, string stelle)
    {
        var wert = Pflicht(objekt, name, stelle);
        return wert.ValueKind == JsonValueKind.Null
            ? null
            : Wert(wert, zahlErlaubt: false) ?? throw Fehler(Pfad(stelle, name), "hat den falschen Typ");
    }

    /// <summary>Optional; Zahl wird zur Zeichenkette, leer und null werden null.</summary>
    public string? Optional(JsonElement objekt, string name)
    {
        if (!objekt.TryGetProperty(name, out var wert) || wert.ValueKind == JsonValueKind.Null) return null;
        var text = Wert(wert, zahlErlaubt: true);
        if (text is null) auffaellig.Add($"{schnittstelle.Split('?')[0]}: {name}");
        return string.IsNullOrWhiteSpace(text) ? null : text;
    }

    public static string? Wert(JsonElement wert, bool zahlErlaubt) => wert.ValueKind switch
    {
        JsonValueKind.String => wert.GetString(),
        JsonValueKind.Number when zahlErlaubt => wert.GetRawText(),
        _ => null,
    };

    static string Pfad(string stelle, string name) => stelle.Length == 0 ? name : $"{stelle}.{name}";
}
