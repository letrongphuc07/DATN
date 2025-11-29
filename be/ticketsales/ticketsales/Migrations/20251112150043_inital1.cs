using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ticketsales.Migrations
{
    /// <inheritdoc />
    public partial class inital1 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "TicketTypeId",
                table: "Seats");

            migrationBuilder.AddColumn<Guid>(
                name: "TicketTypeId",
                table: "Seats",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Seats_TicketTypeId",
                table: "Seats",
                column: "TicketTypeId");

            migrationBuilder.AddForeignKey(
                name: "FK_Seats_TicketTypes_TicketTypeId",
                table: "Seats",
                column: "TicketTypeId",
                principalTable: "TicketTypes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Seats_TicketTypes_TicketTypeId",
                table: "Seats");

            migrationBuilder.DropIndex(
                name: "IX_Seats_TicketTypeId",
                table: "Seats");

            migrationBuilder.DropColumn(
                name: "TicketTypeId",
                table: "Seats");

            migrationBuilder.AddColumn<int>(
                name: "TicketTypeId",
                table: "Seats",
                type: "int",
                nullable: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Seats_TicketTypes_TicketTypeId",
                table: "Seats",
                column: "TicketTypeId",
                principalTable: "TicketTypes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }
    }
}
