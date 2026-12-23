using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Fb4.Backend.Migrations
{
    /// <inheritdoc />
    public partial class AbrufdienstAnnahme : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "StudiengangRueckfall");

            migrationBuilder.DropColumn(
                name: "CourseOfStudy",
                table: "RaumplanTermine");

            migrationBuilder.DropColumn(
                name: "EventType",
                table: "RaumplanTermine");

            migrationBuilder.DropColumn(
                name: "LecturerId",
                table: "RaumplanTermine");

            migrationBuilder.DropColumn(
                name: "RoomIdQuelle",
                table: "RaumplanTermine");

            migrationBuilder.DropColumn(
                name: "Bis",
                table: "RaumplanStand");

            migrationBuilder.DropColumn(
                name: "LetzterVersuchAm",
                table: "RaumplanStand");

            migrationBuilder.DropColumn(
                name: "LetzterVersuchErfolgreich",
                table: "RaumplanStand");

            migrationBuilder.DropColumn(
                name: "Von",
                table: "RaumplanStand");

            migrationBuilder.DropColumn(
                name: "Bis",
                table: "PruefungsbestandStand");

            migrationBuilder.DropColumn(
                name: "LetzterVersuchAm",
                table: "PruefungsbestandStand");

            migrationBuilder.DropColumn(
                name: "LetzterVersuchErfolgreich",
                table: "PruefungsbestandStand");

            migrationBuilder.DropColumn(
                name: "Von",
                table: "PruefungsbestandStand");

            // Bewusst kein Umbenennen: Der Inhalt von QuellId ist nicht der von Lehrende.
            migrationBuilder.DropColumn(
                name: "QuellId",
                table: "RaumplanTermine");

            migrationBuilder.AddColumn<string>(
                name: "Lehrende",
                table: "RaumplanTermine",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "StundenplanStand",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false),
                    AbgerufenAm = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StundenplanStand", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "StundenplanStudiengaenge",
                columns: table => new
                {
                    Kurzname = table.Column<string>(type: "text", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    Po = table.Column<string>(type: "text", nullable: true),
                    Fachsemester = table.Column<List<string>>(type: "text[]", nullable: false),
                    Termine = table.Column<string>(type: "jsonb", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StundenplanStudiengaenge", x => x.Kurzname);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "StundenplanStand");

            migrationBuilder.DropTable(
                name: "StundenplanStudiengaenge");

            // Bewusst kein Umbenennen: Der Inhalt von Lehrende ist nicht der von QuellId.
            migrationBuilder.DropColumn(
                name: "Lehrende",
                table: "RaumplanTermine");

            migrationBuilder.AddColumn<string>(
                name: "QuellId",
                table: "RaumplanTermine",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CourseOfStudy",
                table: "RaumplanTermine",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EventType",
                table: "RaumplanTermine",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "LecturerId",
                table: "RaumplanTermine",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RoomIdQuelle",
                table: "RaumplanTermine",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "Bis",
                table: "RaumplanStand",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "LetzterVersuchAm",
                table: "RaumplanStand",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "LetzterVersuchErfolgreich",
                table: "RaumplanStand",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "Von",
                table: "RaumplanStand",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "Bis",
                table: "PruefungsbestandStand",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "LetzterVersuchAm",
                table: "PruefungsbestandStand",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "LetzterVersuchErfolgreich",
                table: "PruefungsbestandStand",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "Von",
                table: "PruefungsbestandStand",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "StudiengangRueckfall",
                columns: table => new
                {
                    Kurzname = table.Column<string>(type: "text", nullable: false),
                    Fachsemester = table.Column<List<int>>(type: "integer[]", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StudiengangRueckfall", x => x.Kurzname);
                });
        }
    }
}
