using System;

namespace ticketsales.DTOs
{
    public class OrganizerResponse
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? ContactEmail { get; set; }
        public string? ContactPhone { get; set; }
        public string? Website { get; set; }
        public string? Description { get; set; }
        public string? OwnerUserId { get; set; }
        public string? OwnerUserEmail { get; set; }
    }

    public class OrganizerCreateRequest
    {
        public string Name { get; set; } = string.Empty;
        public string? ContactEmail { get; set; }
        public string? ContactPhone { get; set; }
        public string? Website { get; set; }
        public string? Description { get; set; }
        public string? OwnerUserId { get; set; }
    }

    public class OrganizerUpdateRequest : OrganizerCreateRequest
    {
    }
}
