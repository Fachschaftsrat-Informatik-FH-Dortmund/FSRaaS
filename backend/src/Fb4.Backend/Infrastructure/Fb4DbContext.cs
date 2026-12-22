using Fb4.Backend.Endpoints;
using Fb4.Backend.Domain;
using Microsoft.EntityFrameworkCore;

namespace Fb4.Backend.Infrastructure;

/// <summary>
/// EF-Core-Context des Backends. Trägt ab Roadmap-Schritt 3 die Stammdaten ohne
/// externes Quellsystem (API-F-230), die Laufwege (ADMIN-F-090) und das
/// Verwaltungsprotokoll (ADMIN-F-110). Weitere Ressourcen (backend-and-api.md
/// Abschnitt 5) entstehen mit den jeweiligen Feature-Schnitten.
/// </summary>
public class Fb4DbContext(DbContextOptions<Fb4DbContext> options) : DbContext(options)
{
    public DbSet<MensaEintrag> Mensen => Set<MensaEintrag>();
    public DbSet<RaumEintrag> Raeume => Set<RaumEintrag>();
    public DbSet<LinkEintrag> Links => Set<LinkEintrag>();
    public DbSet<SemesterKalender> SemesterKalender => Set<SemesterKalender>();
    public DbSet<StundenplanStudiengang> StundenplanStudiengaenge => Set<StundenplanStudiengang>();
    public DbSet<StundenplanStand> StundenplanStand => Set<StundenplanStand>();
    public DbSet<LaufwegEintrag> Laufwege => Set<LaufwegEintrag>();
    public DbSet<SammlungsRevision> Revisionen => Set<SammlungsRevision>();
    public DbSet<Verwaltungsprotokoll> Verwaltungsprotokolle => Set<Verwaltungsprotokoll>();
    public DbSet<RaumplanTerminEintrag> RaumplanTermine => Set<RaumplanTerminEintrag>();
    public DbSet<RaumplanRaum> RaumplanRaeume => Set<RaumplanRaum>();
    public DbSet<RaumplanStand> RaumplanStand => Set<RaumplanStand>();
    public DbSet<Meldungseintrag> Meldungen => Set<Meldungseintrag>();
    public DbSet<PruefungsterminEintrag> Pruefungstermine => Set<PruefungsterminEintrag>();
    public DbSet<PruefungsbestandStand> PruefungsbestandStand => Set<PruefungsbestandStand>();
    public DbSet<BesetztMeldung> BesetztMeldungen => Set<BesetztMeldung>();
    public DbSet<BewertungEintrag> Bewertungen => Set<BewertungEintrag>();


    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);

        b.Entity<MensaEintrag>().HasKey(x => x.Id);
        b.Entity<RaumEintrag>(e =>
        {
            e.HasKey(x => x.RoomId);
            e.Property(x => x.Groesse).HasConversion<string>();
        });
        b.Entity<LinkEintrag>().HasKey(x => x.Id);
        b.Entity<SemesterKalender>().HasKey(x => x.Id);
        b.Entity<LaufwegEintrag>().HasKey(x => x.Id);
        b.Entity<SammlungsRevision>(e =>
        {
            e.HasKey(x => x.Bereich);
            // Optimistische Nebenläufigkeitskontrolle auf Datenbankebene (ADMIN-F-200):
            // Der If-Match-Vergleich im StammdatenStore prüft vor der Änderung, dieser
            // Token schließt das Zeitfenster bis zum SaveChanges. Bei echtem Rennen
            // wirft EF eine DbUpdateConcurrencyException → 412 (ApiExceptionHandler).
            e.Property(x => x.Version).IsConcurrencyToken();
        });
        b.Entity<Verwaltungsprotokoll>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.ZeitpunktUtc);
        });

        // Stundenplan (INT-001, INT-002): wird je Lieferung vollständig ersetzt.
        b.Entity<StundenplanStudiengang>(e =>
        {
            e.ToTable("StundenplanStudiengaenge");
            e.HasKey(x => x.Kurzname);
            e.Property(x => x.Termine).HasColumnType("jsonb");
        });
        b.Entity<StundenplanStand>(e =>
        {
            e.ToTable("StundenplanStand");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
        });

        // Raumplan-Zwischenspeicher (INT-009): wird je Lieferung vollständig ersetzt.
        b.Entity<RaumplanTerminEintrag>(e =>
        {
            e.ToTable("RaumplanTermine");
            e.HasKey(x => x.Id);
            e.HasIndex(x => new { x.RoomId, x.Beginn });
        });
        b.Entity<RaumplanRaum>(e =>
        {
            e.ToTable("RaumplanRaeume");
            e.HasKey(x => x.RoomId);
        });
        b.Entity<RaumplanStand>(e =>
        {
            e.ToTable("RaumplanStand");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
        });

        // Meldungen (Capability `news`, Redaktion ADMIN-F-040): Entwurf bis Rückzug
        // in einem Datensatz. `Version` sichert die Bearbeitung gegen gleichzeitige
        // Änderung ab (Requirement „Ablehnung bei gleichzeitiger Änderung einer
        // Meldung"), wie `SammlungsRevision` bei den Stammdaten.
        b.Entity<Meldungseintrag>(e =>
        {
            e.ToTable("Meldungen");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Titel).HasMaxLength(MeldungsRegeln.TitelMaxLaenge);
            e.Property(x => x.Text).HasMaxLength(MeldungsRegeln.TextMaxLaenge);
            e.Property(x => x.Zustand).HasMaxLength(20);
            e.Property(x => x.Klassifizierung).HasMaxLength(20);
            e.Property(x => x.Quelle).HasMaxLength(100);
            e.Property(x => x.Version).IsConcurrencyToken();
            e.HasIndex(x => new { x.Zustand, x.VeroeffentlichtAm });
        });

        // Prüfungsbestand, aus dem Raumplan abgeleitet: wird je Lieferung vollständig ersetzt.
        b.Entity<PruefungsterminEintrag>(e =>
        {
            e.ToTable("Pruefungstermine");
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.Beginn);
        });
        b.Entity<PruefungsbestandStand>(e =>
        {
            e.ToTable("PruefungsbestandStand");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
        });

        // Besetzt-Meldungen (Change `besetzt-meldungen`): Schlüssel ist der
        // Idempotenz-Schlüssel der Meldung, kein Quellenbezug.
        b.Entity<BesetztMeldung>(e =>
        {
            e.ToTable("BesetztMeldungen");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.RoomId).IsRequired();
            e.Ignore(x => x.GueltigBis);
            e.HasIndex(x => new { x.RoomId, x.GemeldetAm });
        });

        // Mensa-Bewertungen (Change `mensa-bewertungen`): Der eindeutige Index
        // schließt das Rennen zweier Geräte um denselben Tag aus.
        b.Entity<BewertungEintrag>(e =>
        {
            e.ToTable("Bewertungen");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.GerichtSchluessel).IsRequired().HasMaxLength(BewertungEintrag.GerichtSchluesselMaxLaenge);
            e.HasIndex(x => new { x.KontoId, x.GerichtSchluessel, x.Tag }).IsUnique();
            e.HasIndex(x => x.GerichtSchluessel);
        });
    }
}
