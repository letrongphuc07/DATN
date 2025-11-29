using System;
using System.ComponentModel.DataAnnotations.Schema;

namespace ticketsales.Models
{
    public class TicketType
    {
        public Guid Id { get; set; }
        public Guid EventId { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? Description { get; set; }
        [Column(TypeName = "decimal(18,2)")]
        public decimal Price { get; set; }
        public int QuantityTotal { get; set; }
        public int QuantitySold { get; set; }
        public DateTimeOffset? SalesStart { get; set; }
        public DateTimeOffset? SalesEnd { get; set; }
        public bool IsActive { get; set; } = true;

        [NotMapped]
        public decimal DisplayPrice => Price;

        public Event? Event { get; set; }
    }
}


