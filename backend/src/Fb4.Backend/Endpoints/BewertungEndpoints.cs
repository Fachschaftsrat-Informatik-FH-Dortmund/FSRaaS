using System.Security.Claims;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Domain;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Infrastructure.Auth;
using Fb4.Backend.Infrastructure.Mensa;
using Microsoft.EntityFrameworkCore;

namespace Fb4.Backend.Endpoints;

/// <summary>
/// Mensa-Bewertungen (Change <c>mensa-bewertungen</c>): Abgeben, Ändern, Löschen und
/// Abrufen der eigenen Bewertungen verlangen ein Konto, nicht die Berechtigung
/// „FB4-Angehörige". Die Übersicht je Speiseplan-Tag ist kontofrei und steht neben
/// dem Speiseplan, damit dieser ohne Bewertungsbestand weiter erscheint.
/// </summary>
public static class BewertungEndpoints
{
    const string IdempotenzKopf = "Idempotency-Key";

    public static IEndpointRouteBuilder MapBewertungEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/mensen/{mensaId}/speiseplan/{datum}/bewertungen", async (
            string mensaId, string datum,
            MensaQuelle quelle, Fb4DbContext db, TimeProvider zeit, CancellationToken ct) =>
        {
            var tag = await MensaEndpoints.PruefeTagUndMensaAsync(mensaId, datum, quelle, ct);
            var schluessel = await quelle.SchluesselAsync(mensaId, tag, ct);
            return Results.Ok(new { bewertungen = await UebersichtenAsync(db, schluessel, Kalendertag(zeit.GetUtcNow()), ct) });
        }).KontofreiLesen().WithTags("bewertung");

        app.MapGet("/bewertungen", async (
            ClaimsPrincipal person, HttpResponse antwort, Fb4DbContext db, CancellationToken ct) =>
        {
            var konto = Konto(person);
            var letzte = await db.Bewertungen.AsNoTracking()
                .Where(b => b.KontoId == konto)
                .GroupBy(b => b.GerichtSchluessel)
                .Select(g => g.OrderByDescending(b => b.AbgegebenAm).First())
                .ToListAsync(ct);

            antwort.Headers.CacheControl = "no-store";
            return Results.Ok(new
            {
                bewertungen = letzte.OrderBy(b => b.GerichtSchluessel, StringComparer.Ordinal).Select(Ausgabe),
            });
        })
            .RequireAuthorization(AuthSetup.KontoPolicy)
            .WithTags("bewertung");

        app.MapPost("/bewertungen", async (
            BewertungEingabe? eingabe, ClaimsPrincipal person, HttpRequest anfrage,
            Fb4DbContext db, TimeProvider zeit, CancellationToken ct) =>
        {
            var konto = Konto(person);
            if (!Guid.TryParse(anfrage.Headers[IdempotenzKopf].ToString(), out var id) || id == Guid.Empty)
                throw ApiException.BadRequest("idempotenz_schluessel_ungueltig",
                    "Der Kopf Idempotency-Key fehlt oder ist keine UUID.");
            // Das Nullzeichen kann PostgreSQL nicht speichern.
            if (eingabe is null || string.IsNullOrWhiteSpace(eingabe.GerichtSchluessel)
                || eingabe.GerichtSchluessel.Length > BewertungEintrag.GerichtSchluesselMaxLaenge
                || eingabe.GerichtSchluessel.Contains('\0'))
                throw ApiException.BadRequest("gericht_ungueltig",
                    "Der Gerichtsschlüssel fehlt oder ist zu lang.");
            PruefeStufe(eingabe.Stufe);
            if (eingabe.AbgegebenAm == default)
                throw AbgegebenAmUngueltig();

            // Vor der Altersprüfung: Die Wiederholung einer angenommenen Abgabe
            // darf nicht an der Frist scheitern.
            var vorhanden = await db.Bewertungen.AsNoTracking().FirstOrDefaultAsync(b => b.Id == id, ct);
            if (vorhanden is not null) return Bereits(vorhanden, konto, eingabe.GerichtSchluessel);

            var jetzt = zeit.GetUtcNow();
            // Npgsql speichert nur UTC.
            var abgegebenAm = (eingabe.AbgegebenAm > jetzt ? jetzt : eingabe.AbgegebenAm).ToUniversalTime();
            if (jetzt - abgegebenAm > BewertungEintrag.HoechstesAlter)
                throw AbgegebenAmUngueltig();

            var bewertung = new BewertungEintrag
            {
                Id = id,
                KontoId = konto,
                GerichtSchluessel = eingabe.GerichtSchluessel,
                Stufe = eingabe.Stufe,
                AbgegebenAm = abgegebenAm,
                Tag = Kalendertag(abgegebenAm),
            };
            if (await TagBelegtAsync(db, bewertung, ct)) throw BereitsBewertet();

            db.Bewertungen.Add(bewertung);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // Gleichzeitige Anfrage war schneller: dieselbe Kennung oder
                // derselbe Tag. Sonst ist es ein echter Fehler.
                db.ChangeTracker.Clear();
                var gleichzeitig = await db.Bewertungen.AsNoTracking().FirstOrDefaultAsync(b => b.Id == id, ct);
                if (gleichzeitig is not null) return Bereits(gleichzeitig, konto, eingabe.GerichtSchluessel);
                if (await TagBelegtAsync(db, bewertung, ct)) throw BereitsBewertet();
                throw;
            }
            return Results.Json(Ausgabe(bewertung), statusCode: StatusCodes.Status201Created);
        })
            .RequireAuthorization(AuthSetup.KontoPolicy)
            .RequireRateLimiting(Ratenbegrenzung.KontoSchreiben)
            .WithTags("bewertung");

        app.MapPut("/bewertungen/{bewertungId:guid}", async (
            Guid bewertungId, StufeEingabe? eingabe, ClaimsPrincipal person,
            Fb4DbContext db, CancellationToken ct) =>
        {
            var konto = Konto(person);
            PruefeStufe(eingabe?.Stufe ?? 0);
            var bewertung = await db.Bewertungen.FirstOrDefaultAsync(b => b.Id == bewertungId && b.KontoId == konto, ct)
                ?? throw Unbekannt();

            bewertung.Stufe = eingabe!.Stufe;
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                // Inzwischen von einem anderen Gerät gelöscht.
                throw Unbekannt();
            }
            return Results.Ok(Ausgabe(bewertung));
        })
            .RequireAuthorization(AuthSetup.KontoPolicy)
            .RequireRateLimiting(Ratenbegrenzung.KontoSchreiben)
            .WithTags("bewertung");

        app.MapDelete("/bewertungen/{bewertungId:guid}", async (
            Guid bewertungId, ClaimsPrincipal person, Fb4DbContext db, CancellationToken ct) =>
        {
            var konto = Konto(person);
            while (true)
            {
                var bewertung = await db.Bewertungen.AsNoTracking()
                    .FirstOrDefaultAsync(b => b.Id == bewertungId && b.KontoId == konto, ct);
                if (bewertung is null) return Results.NoContent();

                // Auch die früheren: Sonst träte eine ältere Stufe wieder hervor.
                db.Bewertungen.RemoveRange(await db.Bewertungen
                    .Where(b => b.KontoId == konto && b.GerichtSchluessel == bewertung.GerichtSchluessel
                                && b.AbgegebenAm <= bewertung.AbgegebenAm)
                    .ToListAsync(ct));
                try
                {
                    await db.SaveChangesAsync(ct);
                    return Results.NoContent();
                }
                catch (DbUpdateConcurrencyException)
                {
                    // Gleichzeitiges Löschen hat die Transaktion zurückgerollt:
                    // mit dem neuen Stand wiederholen.
                    db.ChangeTracker.Clear();
                }
            }
        })
            .RequireAuthorization(AuthSetup.KontoPolicy)
            .RequireRateLimiting(Ratenbegrenzung.KontoSchreiben)
            .WithTags("bewertung");

        return app;
    }

    /// <summary>Körper von <c>PUT /bewertungen/{bewertungId}</c>.</summary>
    sealed record StufeEingabe(int Stufe);

    /// <summary>
    /// Eine Abfrage für alle Gerichte des Tages. Nur bewertete Gerichte, sortiert,
    /// damit der ETag bei gleichem Bestand gleich bleibt.
    /// </summary>
    static async Task<List<Bewertungsuebersicht>> UebersichtenAsync(
        Fb4DbContext db, IReadOnlyList<string> schluessel, DateOnly heute, CancellationToken ct)
    {
        var summen = await db.Bewertungen.AsNoTracking()
            .Where(b => schluessel.Contains(b.GerichtSchluessel))
            .GroupBy(b => b.GerichtSchluessel)
            .Select(g => new
            {
                Schluessel = g.Key,
                Anzahl = g.Count(),
                Summe = g.Sum(b => b.Stufe),
                AnzahlHeute = g.Count(b => b.Tag == heute),
                SummeHeute = g.Sum(b => b.Tag == heute ? b.Stufe : 0),
            })
            .ToListAsync(ct);

        static Bewertungsmittel Mittel(int summe, int anzahl) =>
            new() { Durchschnitt = (decimal)summe / anzahl, Anzahl = anzahl };

        return summen
            .OrderBy(s => s.Schluessel, StringComparer.Ordinal)
            .Select(s => new Bewertungsuebersicht
            {
                GerichtSchluessel = s.Schluessel,
                Gesamt = Mittel(s.Summe, s.Anzahl),
                Heute = s.AnzahlHeute == 0 ? null : Mittel(s.SummeHeute, s.AnzahlHeute),
            })
            .ToList();
    }

    /// <summary>Die Richtlinie <see cref="AuthSetup.KontoPolicy"/> verlangt den Claim bereits.</summary>
    internal static string Konto(ClaimsPrincipal person) =>
        person.FindFirstValue("sub") is { Length: > 0 } sub
            ? sub
            : throw new ApiException(401, "unauthenticated", "Das Token nennt kein Konto.");

    static DateOnly Kalendertag(DateTimeOffset zeitpunkt) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(zeitpunkt, RaumplanEndpoints.Ortszeit).DateTime);

    static Task<bool> TagBelegtAsync(Fb4DbContext db, BewertungEintrag neu, CancellationToken ct) =>
        db.Bewertungen.AnyAsync(
            b => b.KontoId == neu.KontoId && b.GerichtSchluessel == neu.GerichtSchluessel && b.Tag == neu.Tag, ct);

    static IResult Bereits(BewertungEintrag vorhanden, string konto, string gerichtSchluessel) =>
        vorhanden.KontoId == konto && vorhanden.GerichtSchluessel == gerichtSchluessel
            ? Results.Ok(Ausgabe(vorhanden))
            : throw ApiException.Conflict("idempotenz_konflikt",
                "Dieser Idempotenz-Schlüssel wurde bereits anderweitig verwendet.");

    static void PruefeStufe(int stufe)
    {
        if (stufe is < 1 or > 3)
            throw ApiException.BadRequest("stufe_ungueltig", "Die Stufe muss 1, 2 oder 3 sein.");
    }

    static ApiException AbgegebenAmUngueltig() => ApiException.BadRequest("abgegeben_am_ungueltig",
        "Der Auslösezeitpunkt abgegebenAm fehlt oder liegt mehr als acht Tage zurück.");

    static ApiException BereitsBewertet() => ApiException.Conflict("bereits_bewertet",
        "Dieses Gericht wurde an diesem Tag bereits bewertet.");

    static ApiException Unbekannt() => ApiException.NotFound("bewertung_unbekannt",
        "Keine eigene Bewertung mit dieser Kennung.");

    static Bewertung Ausgabe(BewertungEintrag b) => new()
    {
        Id = b.Id,
        GerichtSchluessel = b.GerichtSchluessel,
        Stufe = b.Stufe,
        AbgegebenAm = b.AbgegebenAm,
    };
}
