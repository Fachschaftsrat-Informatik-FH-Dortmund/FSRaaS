using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Fb4.Backend.Endpoints;

/// <summary>
/// Auslieferung der ferngepflegten Stammdaten an die App (API-F-230): kontofrei,
/// Raumliste, Laufwege und Studiengänge nur für Berechtigte (ADR 0022). Die App
/// hält das Ergebnis lokal vor und fällt bei Nichterreichbarkeit auf den im
/// Anwendungspaket mitgelieferten Ausgangsbestand zurück (API-F-235).
/// </summary>
public static class PublicEndpoints
{
    public static IEndpointRouteBuilder MapStammdatenEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/stammdaten", async (StammdatenStore store, CancellationToken ct) =>
        {
            var (daten, _) = await store.LadenAsync(ct);
            return Results.Ok(new OeffentlicheStammdaten
            {
                Mensen = daten.Mensen,
                Links = daten.Links,
                Semestertermine = daten.Semestertermine,
                TicketBildausschnitt = daten.TicketBildausschnitt,
            });
        }).KontofreiLesen().WithTags("stammdaten");

        app.MapGet("/mensen", async (Fb4DbContext db, CancellationToken ct) =>
        {
            var mensen = await db.Mensen.AsNoTracking().OrderBy(m => m.Reihenfolge).ToListAsync(ct);
            return Results.Ok(mensen.Select(m => m.ToDto()).ToList());
        }).KontofreiLesen().WithTags("mensa");

        app.MapGet("/raeume", async (Fb4DbContext db, CancellationToken ct) =>
        {
            var raeume = await db.Raeume.AsNoTracking().OrderBy(r => r.RoomId).ToListAsync(ct);
            return Results.Ok(raeume.Select(r => r.ToDto()).ToList());
        }).FuerBerechtigteLesen().WithTags("raum");

        // Requirement „Auslieferung der Laufwege an Berechtigte": Grundlage der
        // Nähe-Suche in der Raumsuche. Gepflegt werden sie unter /verwaltung.
        app.MapGet("/raeume/laufwege", async (StammdatenStore store, CancellationToken ct) =>
        {
            var (wege, _) = await store.LaufwegeAsync(ct);
            return Results.Ok(wege);
        }).FuerBerechtigteLesen().WithTags("raum");

        // API-F-240: Rückfallliste der Studiengänge; im Regelfall spricht die App
        // INT-001 unmittelbar an (ARCH-F-020).
        app.MapGet("/stundenplan/studiengaenge", async (Fb4DbContext db, CancellationToken ct) =>
        {
            var liste = await db.StudiengangRueckfall.AsNoTracking().OrderBy(s => s.Kurzname).ToListAsync(ct);
            return Results.Ok(liste.Select(s => s.ToDto()).ToList());
        }).FuerBerechtigteLesen().WithTags("stundenplan");

        return app;
    }
}
