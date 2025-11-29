using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ticketsales.Migrations
{
    /// <inheritdoc />
    public partial class AddUserPaymentConfirmed : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "UserPaymentConfirmed",
                table: "Orders",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "UserPaymentConfirmedAt",
                table: "Orders",
                type: "datetimeoffset",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "UserPaymentConfirmed",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "UserPaymentConfirmedAt",
                table: "Orders");
        }
    }
}
