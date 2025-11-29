using System;
using System.ComponentModel.DataAnnotations;

namespace ticketsales.Models
{
    public class OrderSeat
    {
        public int Id { get; set; }

        [Required]
        public Guid OrderId { get; set; }
        public Order Order { get; set; } = null!;

        [Required]
        public int SeatId { get; set; }
        public Seat Seat { get; set; } = null!;

        [Required]
        public Guid TicketTypeId { get; set; }

        public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    }
}


