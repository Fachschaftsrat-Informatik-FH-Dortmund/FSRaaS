using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace Fb4.Backend.Infrastructure.Annahme;

/// <summary>
/// Schlüssel des Abrufdienstes (Requirement „Annahme von Hochschuldaten nur mit
/// eigenem Schlüssel", ADR 0022). Eigenes Anmeldeverfahren mit eigener Richtlinie:
/// Der Schlüssel öffnet nur <c>/annahme</c>, ein Benutzerkonto öffnet es nie. Das
/// Backend kennt nur den SHA-256-Hash; der Schlüssel wird nirgends protokolliert.
/// </summary>
public sealed class AnnahmeSchluessel(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    IConfiguration konfiguration,
    IProblemDetailsService problemDetails)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    /// <summary>Name des Anmeldeverfahrens und der Richtlinie.</summary>
    public const string Schema = "abrufdienst";

    public const string Kopf = "X-Abruf-Schluessel";
    public const string HashSchluessel = "Annahme:SchluesselSha256";

    /// <summary>Ist überhaupt etwas hinterlegt? Sonst ist die Annahme nicht eingerichtet.</summary>
    public static bool IstKonfiguriert(IConfiguration konfiguration) =>
        !string.IsNullOrWhiteSpace(konfiguration[HashSchluessel]);

    /// <summary>Der hinterlegte Hash, oder null, wenn er fehlt oder kein SHA-256-Wert ist.</summary>
    public static byte[]? Hash(IConfiguration konfiguration)
    {
        var hex = konfiguration[HashSchluessel]?.Trim();
        if (hex is not { Length: SHA256.HashSizeInBytes * 2 } || !hex.All(char.IsAsciiHexDigit)) return null;
        return Convert.FromHexString(hex);
    }

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var schluessel = Request.Headers[Kopf].ToString();
        if (schluessel.Length == 0
            || Hash(konfiguration) is not { } erwartet
            || !CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(schluessel)), erwartet))
            return Task.FromResult(AuthenticateResult.NoResult());

        var identitaet = new System.Security.Claims.ClaimsIdentity(Schema);
        return Task.FromResult(AuthenticateResult.Success(
            new AuthenticationTicket(new System.Security.Claims.ClaimsPrincipal(identitaet), Schema)));
    }

    protected override async Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        Response.StatusCode = StatusCodes.Status401Unauthorized;
        await problemDetails.WriteAsync(new ProblemDetailsContext
        {
            HttpContext = Context,
            ProblemDetails = new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "Der Schlüssel des Abrufdienstes fehlt oder ist falsch.",
                Extensions = { ["code"] = "schluessel_ungueltig" },
            },
        });
    }
}
