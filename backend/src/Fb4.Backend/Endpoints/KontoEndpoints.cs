using System.Security.Claims;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Infrastructure.Auth;
using Microsoft.EntityFrameworkCore;

namespace Fb4.Backend.Endpoints;

/// <summary>
/// Requirement „Trennen der Bewertungen vom Konto" (Change <c>kontoloeschung</c>). Das
/// Konto selbst löscht die Person beim Identitätsanbieter; das Backend hat dafür kein
/// Recht. Wer weitere Daten mit Kontobezug speichert, ergänzt sie hier.
/// </summary>
public static class KontoEndpoints
{
    public static IEndpointRouteBuilder MapKontoEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapDelete("/konto/daten", async (ClaimsPrincipal person, Fb4DbContext db, CancellationToken ct) =>
        {
            var konto = BewertungEndpoints.Konto(person);
            while (true)
            {
                var eigene = await db.Bewertungen.Where(b => b.KontoId == konto).ToListAsync(ct);
                if (eigene.Count == 0) return Results.NoContent();

                foreach (var bewertung in eigene) bewertung.KontoId = null;
                try
                {
                    await db.SaveChangesAsync(ct);
                }
                catch (DbUpdateConcurrencyException)
                {
                    // Ein anderes Gerät hat gleichzeitig eine Bewertung gelöscht:
                    // mit dem neuen Stand wiederholen.
                }
                // Der nächste Durchlauf erfasst auch inzwischen Eingegangenes.
                db.ChangeTracker.Clear();
            }
        })
            .RequireAuthorization(AuthSetup.KontoPolicy)
            .RequireRateLimiting(Ratenbegrenzung.KontoSchreiben)
            .WithTags("konto");

        return app;
    }
}
