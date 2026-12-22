using System.Security.Claims;
using Fb4.Backend.Infrastructure.Annahme;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

namespace Fb4.Backend.Infrastructure.Auth;

/// <summary>
/// Registriert die Anmeldung gegen Authentik (INT-012, ADR 0010) und die
/// Rollen-Richtlinien. Rollen kommen als Gruppen-Claim aus dem Token; das
/// Backend führt keine eigene Rollentabelle (API-F-250, IDENT-F-045).
/// </summary>
public static class AuthSetup
{
    /// <summary>Richtlinie: Rolle FSR-Redaktion erforderlich (ADMIN-F-010).</summary>
    public const string RedaktionPolicy = "fsr-redaktion";

    /// <summary>Richtlinie: Rolle Moderation erforderlich.</summary>
    public const string ModerationPolicy = "moderation";

    /// <summary>
    /// Richtlinie: Berechtigung „FB4-Angehörige" für Stundenplan- und Raumdaten
    /// (ADR 0022). Die Verwaltungsrollen schließen sie ein.
    /// </summary>
    public const string Fb4AngehoerigePolicy = "fb4-angehoerige";

    /// <summary>
    /// Richtlinie: irgendein Konto, ohne Gruppe (Mensa-Bewertungen). Verlangt den
    /// Claim <c>sub</c>, damit nichts ohne Konto gespeichert wird.
    /// </summary>
    public const string KontoPolicy = "konto";

    /// <summary>
    /// Rolle des Testkontos der Store-Prüfung. Bewusst keine Richtlinie: Sie öffnet
    /// keinen Endpunkt, siehe <see cref="Beispieldaten"/>.
    /// </summary>
    public const string TestkontoRolle = "testkonto";

    public static IServiceCollection AddFb4Authentication(this IServiceCollection services, IConfiguration config)
    {
        var section = config.GetSection(AuthentikOptions.Section);
        services.Configure<AuthentikOptions>(section);
        var options = section.Get<AuthentikOptions>() ?? new AuthentikOptions();

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(jwt =>
            {
                jwt.RequireHttpsMetadata = options.RequireHttpsMetadata;
                jwt.MapInboundClaims = false;
                jwt.TokenValidationParameters.RoleClaimType = ClaimTypes.Role;
                jwt.TokenValidationParameters.NameClaimType = "preferred_username";

                if (!string.IsNullOrWhiteSpace(options.Authority))
                {
                    jwt.Authority = options.Authority;
                    jwt.TokenValidationParameters.ValidateAudience = !string.IsNullOrWhiteSpace(options.Audience);
                    jwt.TokenValidationParameters.ValidAudience = options.Audience;
                    // Discovery/JWKS-Abruf: eindeutiger User-Agent, falls die
                    // Authentik-Instanz hinter einem Reverse Proxy / CDN mit
                    // Bot-Filter liegt (weist Anfragen ohne UA sonst ab). Der
                    // Backchannel lebt für die Prozesslaufzeit (Standardmuster für
                    // JwtBearer); PooledConnectionLifetime lässt DNS-Wechsel greifen.
                    var backchannel = new HttpClient(new SocketsHttpHandler
                    {
                        PooledConnectionLifetime = TimeSpan.FromMinutes(15),
                    });
                    backchannel.DefaultRequestHeaders.UserAgent.ParseAdd("fb4-backend");
                    backchannel.Timeout = TimeSpan.FromSeconds(30);
                    jwt.Backchannel = backchannel;
                }
                else
                {
                    // Kein Identitätsanbieter konfiguriert: jedes Token wird
                    // abgelehnt. Kein stiller Durchlass (SEC-F-060).
                    jwt.TokenValidationParameters.ValidateIssuer = false;
                    jwt.TokenValidationParameters.ValidateAudience = false;
                    jwt.TokenValidationParameters.SignatureValidator = (_, _) =>
                        throw new SecurityTokenInvalidSignatureException(
                            "Kein Identitätsanbieter konfiguriert (Authentik:Authority fehlt).");
                }

                jwt.Events = new JwtBearerEvents
                {
                    OnTokenValidated = ctx =>
                    {
                        MapGroupsToRoles(ctx.Principal, options);
                        return Task.CompletedTask;
                    },
                };
            })
            // Zweites Verfahren allein für die Annahme-Endpunkte (ADR 0022).
            .AddScheme<AuthenticationSchemeOptions, AnnahmeSchluessel>(AnnahmeSchluessel.Schema, null);

        services.AddAuthorizationBuilder()
            .AddPolicy(RedaktionPolicy, p => p.RequireRole(RedaktionPolicy))
            .AddPolicy(ModerationPolicy, p => p.RequireRole(ModerationPolicy))
            .AddPolicy(Fb4AngehoerigePolicy, p => p.RequireRole(Fb4AngehoerigePolicy))
            .AddPolicy(KontoPolicy, p => p.RequireAuthenticatedUser()
                .RequireAssertion(c => !string.IsNullOrEmpty(c.User.FindFirst("sub")?.Value)))
            // Nennt genau dieses Verfahren: Ein JWT-Konto zählt hier nicht.
            .AddPolicy(AnnahmeSchluessel.Schema, p => p
                .AddAuthenticationSchemes(AnnahmeSchluessel.Schema)
                .RequireAuthenticatedUser());

        return services;
    }

    /// <summary>
    /// Bildet die Authentik-Gruppen des Tokens auf Rollen-Claims ab, gegen die
    /// die Richtlinien prüfen.
    /// </summary>
    public static void MapGroupsToRoles(ClaimsPrincipal? principal, AuthentikOptions options)
    {
        if (principal?.Identity is not ClaimsIdentity identity) return;

        var groups = identity.FindAll(options.GroupsClaim).Select(c => c.Value).ToHashSet(StringComparer.Ordinal);

        // Vor allen anderen Gruppen: Das Testkonto darf auch dann keine echten Daten
        // erreichen, wenn es versehentlich eine weitere Gruppe trägt.
        if (groups.Contains(options.TestkontoGruppe))
        {
            identity.AddClaim(new Claim(ClaimTypes.Role, TestkontoRolle));
            return;
        }

        if (groups.Contains(options.RedaktionGruppe) && !identity.HasClaim(ClaimTypes.Role, RedaktionPolicy))
            identity.AddClaim(new Claim(ClaimTypes.Role, RedaktionPolicy));

        if (groups.Contains(options.ModerationGruppe) && !identity.HasClaim(ClaimTypes.Role, ModerationPolicy))
            identity.AddClaim(new Claim(ClaimTypes.Role, ModerationPolicy));

        if ((groups.Contains(options.StudierendeGruppe)
                || groups.Contains(options.RedaktionGruppe)
                || groups.Contains(options.ModerationGruppe))
            && !identity.HasClaim(ClaimTypes.Role, Fb4AngehoerigePolicy))
            identity.AddClaim(new Claim(ClaimTypes.Role, Fb4AngehoerigePolicy));
    }
}
