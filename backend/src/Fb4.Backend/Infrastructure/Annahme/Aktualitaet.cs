using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Domain;
using Microsoft.EntityFrameworkCore;

namespace Fb4.Backend.Infrastructure.Annahme;

/// <summary>Requirement „Ausbleibende Lieferungen erkennen": Alter statt Abrufergebnis.</summary>
public static class Aktualitaet
{
    /// <summary>Nach drei ausgebliebenen stündlichen Lieferungen gilt die Quelle als nicht erreichbar.</summary>
    public static readonly TimeSpan NichtErreichbarAb = TimeSpan.FromHours(3);

    public static readonly TimeSpan FehlerAb = TimeSpan.FromHours(24);

    public static StandAlter StandAlter(DateTimeOffset abgerufenAm, DateTimeOffset jetzt) => new()
    {
        AbgerufenAm = abgerufenAm,
        QuelleErreichbar = jetzt - abgerufenAm <= NichtErreichbarAb,
        QuelleStand = null,
    };
}

/// <summary>
/// Meldet ausbleibende Lieferungen: Der Durchlauf schlägt fehl, sobald ein Bestand
/// älter als 24 Stunden ist; Protokoll und Health-Check übernimmt
/// <see cref="PeriodicJobService"/>. Ohne konfigurierten Schlüssel meldet er nichts.
/// </summary>
public sealed class AnnahmeUeberwachungJob(
    IServiceScopeFactory scopes,
    IConfiguration konfiguration,
    TimeProvider zeit,
    JobStatusRegistry registry,
    ILogger<AnnahmeUeberwachungJob> logger)
    : PeriodicJobService(JobName, TimeSpan.FromMinutes(30), registry, logger)
{
    public const string JobName = "annahme-ueberwachung";

    /// <summary>Ein nie gelieferter Bestand zählt ab dem Start des Backends.</summary>
    readonly DateTimeOffset gestartetAm = zeit.GetUtcNow();

    protected override async Task RunOnceAsync(CancellationToken cancellationToken)
    {
        if (!AnnahmeSchluessel.IstKonfiguriert(konfiguration)) return;
        if (AnnahmeSchluessel.Hash(konfiguration) is null)
            throw new InvalidOperationException(
                $"{AnnahmeSchluessel.HashSchluessel} ist kein SHA-256-Wert in Hex; jede Lieferung wird abgewiesen.");

        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<Fb4DbContext>();
        var staende = new (string Name, DateTimeOffset? AbgerufenAm)[]
        {
            ("Raumplan", (await db.RaumplanStand.AsNoTracking().FirstOrDefaultAsync(cancellationToken))?.AbgerufenAm),
            ("Prüfungsbestand", (await db.PruefungsbestandStand.AsNoTracking().FirstOrDefaultAsync(cancellationToken))?.AbgerufenAm),
            ("Stundenplan", (await db.StundenplanStand.AsNoTracking().FirstOrDefaultAsync(cancellationToken))?.AbgerufenAm),
        };

        var jetzt = zeit.GetUtcNow();
        var ausgefallen = staende
            .Where(s => jetzt - (s.AbgerufenAm ?? gestartetAm) > Aktualitaet.FehlerAb)
            .Select(s => s.AbgerufenAm is { } am ? $"{s.Name} (letzter Stand {am:o})" : $"{s.Name} (noch nie geliefert)")
            .ToList();
        if (ausgefallen.Count > 0)
            throw new InvalidOperationException(
                "Seit über 24 Stunden keine Lieferung des Abrufdienstes: " + string.Join(", ", ausgefallen));
    }
}
