using System;
using System.ComponentModel.DataAnnotations.Schema;

namespace ticketsales.Models
{
    public enum DiscountType
    {
        Percentage = 0,
        FixedAmount = 1
    }

    public class DiscountCode
    {
        public Guid Id { get; set; }
        public string Code { get; set; } = string.Empty;
        public DiscountType Type { get; set; } = DiscountType.Percentage;
        [Column(TypeName = "decimal(18,2)")]
        public decimal Value { get; set; }
        public Guid? EventId { get; set; }
        public int? MaxRedemptions { get; set; }
        public int Redemptions { get; set; }
        public DateTimeOffset? ValidFrom { get; set; }
        public DateTimeOffset? ValidTo { get; set; }
        public bool IsActive { get; set; } = true;

        public Event? Event { get; set; }
    }
}


