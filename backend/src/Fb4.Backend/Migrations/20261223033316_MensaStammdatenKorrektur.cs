using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Fb4.Backend.Migrations
{
    /// <summary>
    /// Berichtigt die Mensen aus dem ersten Seed: Schreibweise der Namen und die
    /// Kennung von Soest, die auf die Galerie zeigte. Der alte Wert steht in jeder
    /// Bedingung, damit Änderungen aus der Verwaltung erhalten bleiben.
    /// </summary>
    public partial class MensaStammdatenKorrektur : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            foreach (var (id, alt, neu) in Namen)
                migrationBuilder.Sql($"""UPDATE "Mensen" SET "Name" = '{neu}' WHERE "Id" = '{id}' AND "Name" = '{alt}';""");
            migrationBuilder.Sql("""
                UPDATE "Mensen" SET "QuelleId" = '482',
                    "SpeiseplanUrl" = replace("SpeiseplanUrl", 'verbrauchsortnr=451&', 'verbrauchsortnr=482&')
                WHERE "Id" = 'Soest' AND "QuelleId" = '451';
                """);
        }

        static readonly (string Id, string Alt, string Neu)[] Namen =
        [
            ("Sonnen", "Mensa Sonnenstrasse", "Mensa Sonnenstraße"),
            ("Sued", "Mensa Sued", "Mensa Süd"),
            ("Max", "Max-Ophuels-Platz", "Max-Ophüls-Platz"),
            ("Arch", "Archeteria Campus Sued", "Archeteria Campus Süd"),
            ("Foodfakultaet", "Food Fakultaet", "Food Fakultät"),
        ];

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Kein Rückweg: Die alten Werte waren falsch.
        }
    }
}
