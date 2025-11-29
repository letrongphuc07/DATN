using System;
using System.Collections.Generic;
using ticketsales.Models;

namespace ticketsales.DTOs
{
    public class CheckoutRequest
    {
        public IList<CheckoutItemRequest> Items { get; set; } = new List<CheckoutItemRequest>();
        public string? DiscountCode { get; set; }
        public string? PaymentMethod { get; set; }
        public string? Notes { get; set; }
    }

    public class CheckoutItemRequest
    {
        public Guid TicketTypeId { get; set; }
        public int Quantity { get; set; }
        public IList<int> SeatIds { get; set; } = new List<int>();
        public IList<AttendeeRequest> Attendees { get; set; } = new List<AttendeeRequest>();
    }

    public class AttendeeRequest
    {
        public string FullName { get; set; } = string.Empty;
        public string? Email { get; set; }
        public string? Phone { get; set; }
    }

    public class OrderSummaryResponse
    {
        public Guid Id { get; set; }
        public string BuyerEmail { get; set; } = string.Empty;
        public DateTimeOffset CreatedAt { get; set; }
        public OrderStatus Status { get; set; }
        public PaymentStatus PaymentStatus { get; set; }
        public bool UserPaymentConfirmed { get; set; }
        public DateTimeOffset? UserPaymentConfirmedAt { get; set; }
        public decimal TotalAmount { get; set; }
        public string? DiscountCode { get; set; }
        public string? Notes { get; set; }
        public IList<OrderItemResponse> Items { get; set; } = new List<OrderItemResponse>();
        public IList<PaymentResponse> Payments { get; set; } = new List<PaymentResponse>();
    }

    public class OrderItemResponse
    {
        public Guid Id { get; set; }
        public Guid TicketTypeId { get; set; }
        public string TicketTypeName { get; set; } = string.Empty;
        public int Quantity { get; set; }
        public decimal UnitPrice { get; set; }
        public decimal Subtotal { get; set; }
        public IList<AttendeeResponse> Attendees { get; set; } = new List<AttendeeResponse>();
    }

    public class AttendeeResponse
    {
        public Guid Id { get; set; }
        public string FullName { get; set; } = string.Empty;
        public string? Email { get; set; }
        public string? Phone { get; set; }
        public string TicketCode { get; set; } = string.Empty;
        public DateTimeOffset? CheckedInAt { get; set; }
    }

    public class PaymentResponse
    {
        public Guid Id { get; set; }
        public decimal Amount { get; set; }
        public string Currency { get; set; } = "VND";
        public string Provider { get; set; } = string.Empty;
        public string? TransactionId { get; set; }
        public PaymentStatus Status { get; set; }
        public DateTimeOffset? PaidAt { get; set; }
    }

    public class PaymentConfirmationRequest
    {
        public decimal Amount { get; set; }
        public string Currency { get; set; } = "VND";
        public string Provider { get; set; } = "Manual";
        public string? TransactionId { get; set; }
        public DateTimeOffset? PaidAt { get; set; }
    }
}


