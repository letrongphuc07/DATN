using System;

namespace ticketsales.Models
{
    public class Attendee
    {
        public Guid Id { get; set; }
        public Guid OrderItemId { get; set; }
        public string FullName { get; set; } = string.Empty;
        public string? Email { get; set; }
        public string? Phone { get; set; }
        public string TicketCode { get; set; } = string.Empty;
        public DateTimeOffset? CheckedInAt { get; set; }

        public OrderItem? OrderItem { get; set; }
    }
}


