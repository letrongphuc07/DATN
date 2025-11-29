using System;

namespace ticketsales.DTOs
{
    public class VenueResponse
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? AddressLine1 { get; set; }
        public string? AddressLine2 { get; set; }
        public string? Ward { get; set; }
        public string? District { get; set; }
        public string? City { get; set; }
        public string? Province { get; set; }
        public string? Country { get; set; }
        public string? PostalCode { get; set; }
        public int? Capacity { get; set; }
        public string? MapUrl { get; set; }
    }

    public class VenueCreateRequest
    {
        public string Name { get; set; } = string.Empty;
        public string? AddressLine1 { get; set; }
        public string? AddressLine2 { get; set; }
        public string? Ward { get; set; }
        public string? District { get; set; }
        public string? City { get; set; }
        public string? Province { get; set; }
        public string? Country { get; set; }
        public string? PostalCode { get; set; }
        public int? Capacity { get; set; }
        public string? MapUrl { get; set; }
    }

    public class VenueUpdateRequest : VenueCreateRequest
    {
    }
}
