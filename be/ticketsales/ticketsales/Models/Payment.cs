using System;
using System.ComponentModel.DataAnnotations.Schema;

namespace ticketsales.Models
{
    public class Payment
    {
        public Guid Id { get; set; }
        public Guid OrderId { get; set; }
        [Column(TypeName = "decimal(18,2)")]
        public decimal Amount { get; set; }
        public string Currency { get; set; } = "VND";
        public string Provider { get; set; } = string.Empty; // e.g., VNPay, MoMo
        public string? TransactionId { get; set; }
        public PaymentStatus Status { get; set; } = PaymentStatus.Unpaid;
        public DateTimeOffset? PaidAt { get; set; }
        public string? Raw { get; set; } // Provider raw payload/log

        public Order? Order { get; set; }
    }
}


