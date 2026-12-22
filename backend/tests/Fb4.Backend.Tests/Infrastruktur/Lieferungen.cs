using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Fb4.Backend.Infrastructure.Annahme;
using Fb4.Backend.Infrastructure.Raumplan;

namespace Fb4.Backend.Tests.Infrastruktur;

/// <summary>Verstellbare Uhr; ohne gesetzten Zeitpunkt die echte.</summary>
public sealed class TestUhr(DateTimeOffset? jetzt = null) : TimeProvider
{
    public DateTimeOffset? Jetzt { get; set; } = jetzt;
    public override DateTimeOffset GetUtcNow() => Jetzt ?? DateTimeOffset.UtcNow;
}

/// <summary>Bausteine der Lieferungen des Abrufdienstes, so wie er sie schickt.</summary>
public static class Lieferungen
{
    public const string Schluessel = "test-schluessel-des-abrufdienstes";

    public static string Hash(string schluessel) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(schluessel)));

    public static object Raumtermin(
        string roomId, string bezeichnung, DateOnly datum, string beginn, string ende, string? studentSet = null) => new
    {
        roomId,
        datum = datum.ToString("yyyy-MM-dd"),
        beginn,
        ende,
        bezeichnung,
        studentSet,
        lehrende = "Prof. Beispiel",
        note = "",
    };

    /// <summary>Raumplan-Lieferung, die ab <paramref name="jetzt"/> genau den Mindestzeitraum abdeckt.</summary>
    public static Dictionary<string, object?> Raumplan(DateTimeOffset jetzt, params object[] termine)
    {
        var heute = RaumplanAnnahme.Ortstag(jetzt);
        return new()
        {
            ["abgerufenAm"] = jetzt,
            ["von"] = heute.ToString("yyyy-MM-dd"),
            ["bis"] = heute.AddDays(RaumplanAnnahme.Mindesttage - 1).ToString("yyyy-MM-dd"),
            ["raeume"] = new[] { "A.E.01", "B.1.01", "C.E.44", "Online", "*" },
            ["termine"] = termine,
        };
    }

    public static object Stundenplantermin(
        string name, string weekday = "Mon", string timeBegin = "0800", string timeEnd = "0930",
        string studentSet = "A-P", string grade = "2") => new
    {
        courseId = "42012",
        name,
        courseType = "V",
        studentSet,
        weekday,
        timeBegin,
        timeEnd,
        roomId = "A.E.01",
        lecturerName = "Beispiel",
        grade,
    };

    public static object Studiengang(string kurzname, params object[] termine) => new
    {
        studiengang = new { kurzname, name = "Studiengang " + kurzname, po = "2019", fachsemester = new[] { "2", "4" } },
        termine,
    };

    public static object Stundenplan(DateTimeOffset jetzt, params object[] studiengaenge) =>
        new { abgerufenAm = jetzt, studiengaenge };

    /// <summary>Äußere Form, wie der Endpunkt sie liest — für Tests unmittelbar gegen den Dienst.</summary>
    public static RaumplanUmschlag Umschlag(object lieferung) =>
        JsonSerializer.SerializeToElement(lieferung).Deserialize<RaumplanUmschlag>(JsonSerializerOptions.Web)!;

    public static Task<HttpResponseMessage> Liefern(
        this HttpClient client, string art, object lieferung, string? schluessel = Schluessel) =>
        client.Senden(art, JsonContent.Create(lieferung), schluessel);

    public static Task<HttpResponseMessage> Senden(
        this HttpClient client, string art, HttpContent rumpf, string? schluessel = Schluessel)
    {
        var anfrage = new HttpRequestMessage(HttpMethod.Put, "/v1/annahme/" + art) { Content = rumpf };
        if (schluessel is not null) anfrage.Headers.TryAddWithoutValidation(AnnahmeSchluessel.Kopf, schluessel);
        return client.SendAsync(anfrage);
    }
}
