using System;
using ticketsales.Models;

namespace ticketsales.DTOs
{
    public class EventListItemResponse
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? Slug { get; set; }
        public string? CoverImageUrl { get; set; }
        public DateTimeOffset StartTime { get; set; }
        public DateTimeOffset EndTime { get; set; }
        public string VenueName { get; set; } = string.Empty;
        public string OrganizerName { get; set; } = string.Empty;
        public string? CategoryName { get; set; }
        public EventStatus Status { get; set; }
    }

    public class EventDetailResponse
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? Slug { get; set; }
        public string? Description { get; set; }
        public DateTimeOffset StartTime { get; set; }
        public DateTimeOffset EndTime { get; set; }
        public EventStatus Status { get; set; }
        public string? CoverImageUrl { get; set; }
        public Guid VenueId { get; set; }
        public string VenueName { get; set; } = string.Empty;
        public string? VenueAddress { get; set; }
        public string? VenueMapUrl { get; set; }
        public Guid OrganizerId { get; set; }
        public string OrganizerName { get; set; } = string.Empty;
        public Guid? CategoryId { get; set; }
        public string? CategoryName { get; set; }
        public TicketTypeSummary[] TicketTypes { get; set; } = Array.Empty<TicketTypeSummary>();
    }

    public class TicketTypeSummary
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public decimal Price { get; set; }
        public int QuantityTotal { get; set; }
        public int QuantitySold { get; set; }
        public bool IsActive { get; set; }
    }

    public class EventCreateRequest
    {
        public string Name { get; set; } = string.Empty;
        public string? Slug { get; set; }
        public string? Description { get; set; }
        public DateTimeOffset StartTime { get; set; }
        public DateTimeOffset EndTime { get; set; }
        public Guid VenueId { get; set; }
        public Guid OrganizerId { get; set; }
        public Guid? CategoryId { get; set; }
        public EventStatus Status { get; set; } = EventStatus.Draft;
        public string? CoverImageUrl { get; set; }
    }

    public class EventUpdateRequest
    {
        public string Name { get; set; } = string.Empty;
        public string? Slug { get; set; }
        public string? Description { get; set; }
        public DateTimeOffset StartTime { get; set; }
        public DateTimeOffset EndTime { get; set; }
        public Guid VenueId { get; set; }
        public Guid OrganizerId { get; set; }
        public Guid? CategoryId { get; set; }
        public EventStatus Status { get; set; }
        public string? CoverImageUrl { get; set; }
    }
}
