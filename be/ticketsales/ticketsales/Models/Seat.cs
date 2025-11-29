using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ticketsales.Models
{
    public enum SeatStatus
    {
        Available = 0,
        Held = 1,
        Sold = 2
    }

    public class Seat
    {
        public int Id { get; set; }

        [Required]
        public Guid EventId { get; set; }
        public Event Event { get; set; }

        // Ô ghế theo bảng
        [Required]
        [MaxLength(50)]
        public string Section { get; set; } = "A";

        [Required]
        public int Row { get; set; }

        [Required]
        public int Col { get; set; }

        // Tầng giá/loại vé tương ứng
        public Guid? TicketTypeId { get; set; }
        public TicketType? TicketType { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal Price { get; set; }

        public SeatStatus Status { get; set; } = SeatStatus.Available;

        public DateTimeOffset? SoldAt { get; set; }
    }
}

