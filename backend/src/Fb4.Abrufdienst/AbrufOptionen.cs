using Microsoft.Extensions.Configuration;

namespace Fb4.Abrufdienst;

internal sealed class KonfigurationsFehler(string meldung) : Exception(meldung);

/// <summary>Abschnitt <c>Abruf</c>. Meldungen nennen den Eintrag, nie den Schlüssel.</summary>
internal sealed record AbrufOptionen(
    Uri QuelleUrl, Uri BackendUrl, string? Schluessel, IReadOnlyList<string> ZusaetzlicheRaeume)
{
    public const string StandardQuelle = "https://ws.inf.fh-dortmund.de/";
    public const string StandardBackend = "https://api.fb4.it/v1/";

    // Der Schlüssel darf auch nicht versehentlich über ToString ins Protokoll geraten.
    public override string ToString() => $"Quelle {QuelleUrl}, Backend {BackendUrl}";

    public static AbrufOptionen Lesen(IConfiguration konfiguration, bool probelauf)
    {
        var abschnitt = konfiguration.GetSection("Abruf");
        var quelle = Https(abschnitt, "QuelleUrl", StandardQuelle);
        var backend = Https(abschnitt, "BackendUrl", StandardBackend);

        var schluessel = abschnitt["Schluessel"]?.Trim();
        if (string.IsNullOrEmpty(schluessel))
        {
            if (!probelauf) throw new KonfigurationsFehler("Abruf:Schluessel fehlt.");
            schluessel = null;
        }
        else if (schluessel.Any(c => c is < '!' or > '~'))
        {
            throw new KonfigurationsFehler("Abruf:Schluessel enthält Leerzeichen oder unzulässige Zeichen.");
        }

        var raeume = abschnitt.GetSection("ZusaetzlicheRaeume").GetChildren()
            .Select(c => c.Value?.Trim())
            .Where(r => !string.IsNullOrEmpty(r))
            .Select(r => r!)
            .ToList();
        return new AbrufOptionen(quelle, backend, schluessel, raeume);
    }

    static Uri Https(IConfiguration abschnitt, string name, string standard)
    {
        var wert = abschnitt[name]?.Trim();
        if (string.IsNullOrEmpty(wert)) wert = standard;
        if (!wert.EndsWith('/')) wert += "/";
        return Uri.TryCreate(wert, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps
            ? uri
            : throw new KonfigurationsFehler($"Abruf:{name} muss eine https-Adresse sein.");
    }
}
