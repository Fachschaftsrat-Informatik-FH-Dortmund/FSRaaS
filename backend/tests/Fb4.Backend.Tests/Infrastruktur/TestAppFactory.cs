using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Fb4.Backend.Contract.Generated;
using Fb4.Backend.Endpoints;
using Fb4.Backend.Infrastructure;
using Fb4.Backend.Infrastructure.Annahme;
using Fb4.Backend.Infrastructure.Audit;
using Fb4.Backend.Infrastructure.Auth;
using Fb4.Backend.Infrastructure.Mensa;
using Fb4.Backend.Infrastructure.Raumplan;
using Fb4.Backend.Infrastructure.Stundenplan;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http.Resilience;
using Microsoft.IdentityModel.Tokens;

namespace Fb4.Backend.Tests.Infrastruktur;

/// <summary>
/// Startet das Backend mit einer In-Memory-Datenbank und einem lokal signierten
/// Prüf-Token statt einer echten Authentik-Instanz. Die Rollen-Abbildung
/// (Gruppen-Claim → Rolle) bleibt der Produktionspfad (<see cref="AuthSetup"/>).
/// </summary>
public sealed class TestAppFactory : WebApplicationFactory<Program>
{
    public const string Issuer = "https://test.local/";
    public const string Audience = "fb4-app";
    static readonly SymmetricSecurityKey SigningKey =
        new(System.Text.Encoding.UTF8.GetBytes("test-signing-key-fuer-fb4-backend-tests-0123456789"));

    /// <summary>Gruppe mit der Berechtigung „FB4-Angehörige" (ADR 0022).</summary>
    public const string StudierendeGruppe = "FB4-Studierende";

    readonly string _dbName = "fb4-tests-" + Guid.NewGuid().ToString("N");

    /// <summary>
    /// Steht an der Stelle von INT-020. Tests legen die Antworten je Pfad fest und
    /// lesen ab, wie oft abgerufen wurde.
    /// </summary>
    public MensaQuelleStub Quelle { get; } = new();

    public IServiceScope NewScope() => Services.CreateScope();

    /// <summary>Uhr des Backends; ohne gesetzten Zeitpunkt läuft sie mit der echten.</summary>
    public TestUhr Uhr { get; } = new();

    public HttpClient CreateClientAls(params Rolle[] rollen) => CreateClientMitGruppen(
        rollen.Select(r => r == Rolle.FsrRedaktion ? "FSR-Redaktion" : "Moderation").ToArray());

    public HttpClient CreateClientBerechtigt() => CreateClientMitGruppen(StudierendeGruppe);

    /// <summary>Meldet auch Clients abgeleiteter Fabriken (WithWebHostBuilder) als berechtigt an.</summary>
    public HttpClient Anmelden(HttpClient client)
    {
        client.DefaultRequestHeaders.Authorization = new("Bearer", TokenMit(StudierendeGruppe));
        return client;
    }

    public HttpClient CreateClientMitGruppen(params string[] gruppen)
    {
        var client = CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new("Bearer", TokenMit(gruppen));
        return client;
    }

    public string TokenMit(params string[] gruppen) => TokenFuer("konto-test", gruppen);

    /// <summary>Token eines bestimmten Kontos; ohne <paramref name="sub"/> fehlt der Claim.</summary>
    public string TokenFuer(string? sub, params string[] gruppen)
    {
        var claims = new List<Claim> { new("preferred_username", "Testkonto") };
        if (sub is not null) claims.Add(new("sub", sub));
        claims.AddRange(gruppen.Select(g => new Claim("groups", g)));

        var token = new JwtSecurityToken(
            issuer: Issuer,
            audience: Audience,
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(10),
            signingCredentials: new SigningCredentials(SigningKey, SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // Nicht „Development": sonst überlagert die lokale appsettings.Development.json
        // (echte Verbindungszeichenfolge) die Testkonfiguration und es kämen zwei
        // EF-Provider zusammen.
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Fb4", "");
        builder.UseSetting("Authentik:Authority", "https://auth.example.invalid/");
        builder.UseSetting("Authentik:Audience", Audience);
        builder.UseSetting("Authentik:ManagementApiBaseUrl", "");
        builder.UseSetting("Authentik:ManagementApiToken", "");
        // Zielsystem der Mensa-Schnittstelle kommt ausschliesslich aus der
        // Konfiguration; im Test zeigt es ins Leere und wird abgefangen.
        builder.UseSetting(MensaQuelleOptions.BasisadresseSchluessel, "https://mensa.test.invalid/");
        builder.UseSetting(AnnahmeSchluessel.HashSchluessel, Lieferungen.Hash(Lieferungen.Schluessel));

        builder.ConfigureTestServices(services =>
        {
            var descriptor = services.SingleOrDefault(d => d.ServiceType == typeof(DbContextOptions<Fb4DbContext>));
            if (descriptor is not null) services.Remove(descriptor);
            services.AddDbContext<Fb4DbContext>(o => o.UseInMemoryDatabase(_dbName));
            // Feature-Dienste hängen produktiv an der Verbindungszeichenfolge
            // (Program.cs); im Test kommt die Datenbank von hier.
            services.AddScoped<StammdatenStore>();
            services.AddScoped<MeldungenStore>();
            services.AddScoped<AuditLog>();
            services.AddScoped<MensaQuelle>();
            services.AddScoped<RaumplanAnnahme>();
            services.AddScoped<PruefungsbestandAbleitung>();
            services.AddScoped<StundenplanAnnahme>();
            services.AddSingleton<TimeProvider>(Uhr);

            // Die Mensa-Schnittstelle wird durch den Stub ersetzt. Resilienz aus:
            // Wiederholungsversuche wuerden die Abrufzaehlung verfaelschen, an der
            // das Durchreichen nachgewiesen wird.
            services.AddHttpClient<FsrMensaClient>()
                .ConfigurePrimaryHttpMessageHandler(() => Quelle);
            services.Configure<HttpStandardResilienceOptions>(
                nameof(FsrMensaClient) + "-standard", o =>
                {
                    o.Retry.Delay = TimeSpan.Zero;
                    o.Retry.ShouldHandle = _ => ValueTask.FromResult(false);
                    o.CircuitBreaker.ShouldHandle = _ => ValueTask.FromResult(false);
                });

            services.Configure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, o =>
            {
                o.Authority = null;
                o.RequireHttpsMetadata = false;
                o.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = Issuer,
                    ValidateAudience = true,
                    ValidAudience = Audience,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = SigningKey,
                    RoleClaimType = ClaimTypes.Role,
                    NameClaimType = "preferred_username",
                };
            });
        });
    }
}
