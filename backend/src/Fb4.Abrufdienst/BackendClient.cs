using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.Extensions.Logging;

namespace Fb4.Abrufdienst;

/// <summary>Überträgt Lieferungen an <c>PUT annahme/…</c> des eigenen Backends.</summary>
internal sealed class BackendClient(HttpClient http, string schluessel, TimeProvider zeit, ILogger<BackendClient> logger)
{
    public const string Kopf = "X-Abruf-Schluessel";

    public async Task LiefernAsync<T>(string art, T lieferung, CancellationToken ct)
    {
        var rumpf = JsonSerializer.SerializeToUtf8Bytes(lieferung, JsonSerializerOptions.Web);
        var pfad = "annahme/" + art;

        for (var versuch = 0; ; versuch++)
        {
            var nochmal = versuch < Netz.Pausen.Length;
            using var anfrage = new HttpRequestMessage(HttpMethod.Put, pfad) { Content = new ByteArrayContent(rumpf) };
            anfrage.Content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
            anfrage.Headers.TryAddWithoutValidation(Kopf, schluessel);

            try
            {
                using var antwort = await http.SendAsync(anfrage, ct);
                var status = (int)antwort.StatusCode;
                if (status == 204) return;
                if (status < 500 || !nochmal)
                    throw new AbrufFehler(
                        $"Backend: {pfad} antwortet mit {status}{Problem(await antwort.Content.ReadAsStringAsync(ct))}");
                logger.LogWarning("Das Backend antwortet mit {Status}, neuer Versuch ({Pfad})", status, pfad);
            }
            catch (Exception e) when (Netz.IstStoerung(e, ct))
            {
                if (!nochmal) throw new AbrufFehler($"Backend: {pfad} nicht erreichbar ({e.Message})");
                logger.LogWarning("Das Backend ist nicht erreichbar, neuer Versuch ({Pfad})", pfad);
            }

            await Task.Delay(Netz.Pausen[versuch], zeit, ct);
        }
    }

    /// <summary><c>code</c> und <c>detail</c> der Problem-Antwort, ohne den Schlüssel.</summary>
    string Problem(string rumpf)
    {
        try
        {
            using var json = JsonDocument.Parse(rumpf);
            if (json.RootElement.ValueKind != JsonValueKind.Object) return "";
            string? Feld(string name) =>
                json.RootElement.TryGetProperty(name, out var w) && w.ValueKind == JsonValueKind.String
                    ? w.GetString()
                    : null;
            return $" (code {Feld("code") ?? "?"}): {Feld("detail") ?? Feld("title")}".Replace(schluessel, "***");
        }
        catch (JsonException)
        {
            return "";
        }
    }
}
