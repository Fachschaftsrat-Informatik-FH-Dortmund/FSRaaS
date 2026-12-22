using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Fb4.Backend.Migrations
{
    /// <inheritdoc />
    public partial class MensaBewertungen : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Bewertungen",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    KontoId = table.Column<string>(type: "text", nullable: true),
                    GerichtSchluessel = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    Stufe = table.Column<int>(type: "integer", nullable: false),
                    AbgegebenAm = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Tag = table.Column<DateOnly>(type: "date", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Bewertungen", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Bewertungen_GerichtSchluessel",
                table: "Bewertungen",
                column: "GerichtSchluessel");

            migrationBuilder.CreateIndex(
                name: "IX_Bewertungen_KontoId_GerichtSchluessel_Tag",
                table: "Bewertungen",
                columns: new[] { "KontoId", "GerichtSchluessel", "Tag" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Bewertungen");
        }
    }
}
