using Fb4.Abrufdienst;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

// Abrufdienst in der Hochschule (ADR 0022). Er öffnet keinen Port.
var probelauf = args.Contains("--probelauf", StringComparer.OrdinalIgnoreCase);
var builder = Host.CreateApplicationBuilder(new HostApplicationBuilderSettings
{
    Args = args.Where(a => !a.Equals("--probelauf", StringComparison.OrdinalIgnoreCase)).ToArray(),
    ContentRootPath = AppContext.BaseDirectory,
});

AbrufOptionen optionen;
try
{
    optionen = AbrufOptionen.Lesen(builder.Configuration, probelauf);
}
catch (KonfigurationsFehler e)
{
    Console.Error.WriteLine("Konfiguration unbrauchbar: " + e.Message);
    return 1;
}

builder.Logging.ClearProviders();
builder.Logging.AddSystemdConsole();
// Weder Kopfzeilen noch Einzelaufrufe im Protokoll.
builder.Logging.AddFilter("System.Net.Http", LogLevel.Warning);

builder.Services.AddSingleton(optionen);
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(s => new FbwsClient(
    Netz.Client(optionen.QuelleUrl, Netz.QuelleTimeout, Netz.Handler()),
    s.GetRequiredService<TimeProvider>(), s.GetRequiredService<ILogger<FbwsClient>>()));
builder.Services.AddSingleton<Durchlauf>();
if (!probelauf)
{
    builder.Services.AddSingleton(s => new BackendClient(
        Netz.Client(optionen.BackendUrl, Netz.BackendTimeout, Netz.Handler()), optionen.Schluessel!,
        s.GetRequiredService<TimeProvider>(), s.GetRequiredService<ILogger<BackendClient>>()));
    builder.Services.AddHostedService<Takt>();
}

using var host = builder.Build();
if (probelauf)
    return await Probelauf.AusfuehrenAsync(host.Services.GetRequiredService<Durchlauf>(), Console.Out, CancellationToken.None);

await host.RunAsync();
return 0;
