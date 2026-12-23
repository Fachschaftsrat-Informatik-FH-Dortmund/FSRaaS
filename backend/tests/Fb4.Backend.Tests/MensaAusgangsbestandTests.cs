using Fb4.Backend.Infrastructure;
using Xunit;

namespace Fb4.Backend.Tests;

/// <summary>Requirement „Eindeutige Zuordnung der Mensen zur Schnittstelle" (Capability <c>canteen</c>).</summary>
public class EindeutigeZuordnungDerMensenZurSchnittstelle
{
    [Fact]
    public void Jede_Kennung_kommt_hoechstens_einmal_vor()
    {
        var mensen = SeedData.Mensen().ToList();

        Assert.Equal(mensen.Count, mensen.Select(m => m.QuelleId).Distinct().Count());
        Assert.Equal("482", mensen.Single(m => m.Id == "Soest").QuelleId);
        Assert.All(mensen, m => Assert.Contains($"verbrauchsortnr={m.QuelleId}&", m.SpeiseplanUrl));
    }

    [Fact]
    public void Namen_stehen_in_deutscher_Schreibweise()
    {
        var namen = SeedData.Mensen().Select(m => m.Name).ToList();

        Assert.Contains("Mensa Süd", namen);
        Assert.DoesNotContain(namen, n => n.Contains("Sued") || n.Contains("strasse") || n.Contains("taet"));
    }
}
