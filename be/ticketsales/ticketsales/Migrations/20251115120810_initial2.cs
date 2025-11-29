using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ticketsales.Migrations
{
    /// <inheritdoc />
    public partial class initial2 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Seats_TicketTypes_TicketTypeId",
                table: "Seats");

            // Drop the old int OrderId column
            migrationBuilder.DropColumn(
                name: "OrderId",
                table: "SeatHolds");

            // Add the new Guid OrderId column
            migrationBuilder.AddColumn<Guid>(
                name: "OrderId",
                table: "SeatHolds",
                type: "uniqueidentifier",
                nullable: true);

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

            // Drop the Guid OrderId column
            migrationBuilder.DropColumn(
                name: "OrderId",
                table: "SeatHolds");

            // Add back the int OrderId column
            migrationBuilder.AddColumn<int>(
                name: "OrderId",
                table: "SeatHolds",
                type: "int",
                nullable: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Seats_TicketTypes_TicketTypeId",
                table: "Seats",
                column: "TicketTypeId",
                principalTable: "TicketTypes",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }
    }
}
