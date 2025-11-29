using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ticketsales.DTOs
{
    public class SeatResponse
    {
        public int Id { get; set; }
        public Guid EventId { get; set; }
        public string Section { get; set; }
        public int Row { get; set; }
        public int Col { get; set; }
        public Guid? TicketTypeId { get; set; }
        public decimal Price { get; set; }
        public int Status { get; set; } // 0 Available, 1 Held, 2 Sold
        public DateTimeOffset? HoldExpiresAt { get; set; }
    }

    public class SeatMapResponse
    {
        public Guid EventId { get; set; }
        public List<SeatResponse> Seats { get; set; } = new();
    }

    public class HoldSeatsRequest
    {
        [Required]
        public Guid EventId { get; set; }

        [Required]
        public List<int> SeatIds { get; set; } = new();

        // TTL giữ ghế, mặc định 120 giây
        public int TtlSeconds { get; set; } = 120;
    }

    public class ReleaseSeatsRequest
    {
        [Required]
        public List<int> SeatIds { get; set; } = new();
    }

    public class GenerateSeatsRequest
    {
        [Required]
        [MaxLength(50)]
        public string Section { get; set; } = "A";

        [Range(1, 500)]
        public int StartRow { get; set; } = 1;

        [Range(1, 500)]
        public int RowCount { get; set; } = 1;

        [Range(1, 500)]
        public int StartCol { get; set; } = 1;

        [Range(1, 500)]
        public int ColCount { get; set; } = 1;

        public decimal Price { get; set; } = 0;

        public Guid? TicketTypeId { get; set; }
    }

    public class GenerateSeatsResult
    {
        public int SeatsCreated { get; set; }
        public int SeatsSkipped { get; set; }
    }

    public class DeleteSeatsRequest
    {
        [Required]
        public List<int> SeatIds { get; set; } = new();
    }
}

