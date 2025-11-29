using System;
using System.ComponentModel.DataAnnotations;

namespace ticketsales.Models
{
    public class SeatHold
    {
        public int Id { get; set; }

        [Required]
        public int SeatId { get; set; }
        public Seat Seat { get; set; }

        [Required]
        public string UserId { get; set; }
        public ApplicationUser User { get; set; }

        [Required]
        public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

        // Thời gian giữ ghế hết hạn (ví dụ 2 phút)
        [Required]
        public DateTimeOffset ExpiresAt { get; set; }

        // Đơn hàng (nếu đã checkout xong sẽ liên kết)
        public Guid? OrderId { get; set; }
    }
}

