using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Fb4.Abrufdienst;

/// <summary>Requirement „Stündlicher Durchlauf".</summary>
internal sealed class Takt(Durchlauf durchlauf, BackendClient backend, TimeProvider zeit, ILogger<Takt> logger)
    : BackgroundService
{
    public static readonly TimeSpan NachErfolg = TimeSpan.FromHours(1);
    public static readonly TimeSpan NachFehler = TimeSpan.FromMinutes(10);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Yield();
        while (!stoppingToken.IsCancellationRequested)
        {
            var beginn = zeit.GetUtcNow();
            var erfolg = false;
            try
            {
                erfolg = (await durchlauf.AusfuehrenAsync(backend, stoppingToken)).Erfolg;
            }
            catch (Exception e) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(e, "Durchlauf gescheitert");
            }

            // Nach Erfolg zählt der Beginn, nach einem Fehler das Ende.
            var warten = erfolg ? beginn + NachErfolg - zeit.GetUtcNow() : NachFehler;
            if (warten > TimeSpan.Zero) await Task.Delay(warten, zeit, stoppingToken);
        }
    }
}
