using System;

namespace ticketsales.DTOs
{
    public class TicketTypeResponse
    {
        public Guid Id { get; set; }
        public Guid EventId { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? Description { get; set; }
        public decimal Price { get; set; }
        public int QuantityTotal { get; set; }
        public int QuantitySold { get; set; }
        public DateTimeOffset? SalesStart { get; set; }
        public DateTimeOffset? SalesEnd { get; set; }
        public bool IsActive { get; set; }
    }

    public class TicketTypeCreateRequest
    {
        public string Name { get; set; } = string.Empty;
        public string? Description { get; set; }
        public decimal Price { get; set; }
        public int QuantityTotal { get; set; }
        public DateTimeOffset? SalesStart { get; set; }
        public DateTimeOffset? SalesEnd { get; set; }
        public bool IsActive { get; set; } = true;
    }

    public class TicketTypeUpdateRequest : TicketTypeCreateRequest
    {
    }
}


