using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations.Schema;

namespace ticketsales.Models
{
    public enum OrderStatus
    {
        Pending = 0,
        Confirmed = 1,
        Cancelled = 2,
        Refunded = 3
    }

    public enum PaymentStatus
    {
        Unpaid = 0,
        Paid = 1,
        Failed = 2,
        Refunded = 3
    }

    public class Order
    {
        public Guid Id { get; set; }
        public string BuyerUserId { get; set; } = string.Empty;
        public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
        public OrderStatus Status { get; set; } = OrderStatus.Pending;
        public PaymentStatus PaymentStatus { get; set; } = PaymentStatus.Unpaid;
        public bool UserPaymentConfirmed { get; set; } = false;
        public DateTimeOffset? UserPaymentConfirmedAt { get; set; }
        public string? PaymentMethod { get; set; }
        public Guid? DiscountCodeId { get; set; }
        public string? Notes { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal TotalAmount { get; set; }

        public ApplicationUser? BuyerUser { get; set; }
        public DiscountCode? DiscountCode { get; set; }
        public ICollection<OrderItem> Items { get; set; } = new List<OrderItem>();
        public ICollection<OrderSeat> OrderSeats { get; set; } = new List<OrderSeat>();
        public ICollection<Payment> Payments { get; set; } = new List<Payment>();
    }
}


