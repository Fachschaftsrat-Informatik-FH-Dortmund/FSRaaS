using System.Text.Json;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Domain;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Infrastructure.Annahme;
using Microsoft.EntityFrameworkCore;

namespace Fb4.Backend.Endpoints;

/// <summary>
/// Lehrangebot und Termine für Berechtigte aus der letzten Lieferung (Requirement
/// „Stundenplandaten annehmen und ausliefern"). Das Backend filtert nicht nach
/// Gruppe oder Fachsemester und erfährt so die Gruppe nicht (API-F-100).
/// </summary>
public static class StundenplanEndpoints
{
    public static IEndpointRouteBuilder MapStundenplanEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/stundenplan/studiengaenge", async (Fb4DbContext db, TimeProvider zeit, CancellationToken ct) =>
        {
            var standAlter = await StandAlterAsync(db, zeit, ct);
            var studiengaenge = (await db.StundenplanStudiengaenge.AsNoTracking()
                    .Select(s => new { s.Kurzname, s.Name, s.Po, s.Fachsemester })
                    .ToListAsync(ct))
                .OrderBy(s => s.Kurzname, StringComparer.Ordinal)
                .Select(s => new Studiengang
                {
                    Kurzname = s.Kurzname,
                    Name = s.Name,
                    Po = s.Po,
                    Fachsemester = s.Fachsemester,
                })
                .ToList();
            return Results.Ok(new { studiengaenge, standAlter });
        }).FuerBerechtigteLesen().WithTags("stundenplan");

        app.MapGet("/stundenplan/studiengaenge/{kurzname}/termine", async (
            string kurzname, Fb4DbContext db, TimeProvider zeit, CancellationToken ct) =>
        {
            var standAlter = await StandAlterAsync(db, zeit, ct);
            // ASP.NET Core lässt als einziges den Schrägstrich kodiert.
            var gesucht = kurzname.Replace("%2F", "/", StringComparison.OrdinalIgnoreCase);
            var eintrag = await db.StundenplanStudiengaenge.AsNoTracking()
                .FirstOrDefaultAsync(s => s.Kurzname == gesucht, ct)
                ?? throw ApiException.NotFound("studiengang_unbekannt", "Diesen Studiengang gibt es im Bestand nicht.");
            var termine = JsonSerializer.Deserialize<List<Stundenplantermin>>(eintrag.Termine, JsonSerializerOptions.Web);
            return Results.Ok(new { termine, standAlter });
        }).FuerBerechtigteLesen().WithTags("stundenplan");

        return app;
    }

    static async Task<StandAlter> StandAlterAsync(Fb4DbContext db, TimeProvider zeit, CancellationToken ct)
    {
        var stand = await db.StundenplanStand.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == StundenplanStand.EinzigeId, ct);
        if (stand?.AbgerufenAm is not { } abgerufenAm)
            throw new ApiException(503, "stundenplan_nicht_verfuegbar",
                "Der Stundenplan wurde noch nicht geliefert; bitte später erneut versuchen.");
        return Aktualitaet.StandAlter(abgerufenAm, zeit.GetUtcNow());
    }
}
