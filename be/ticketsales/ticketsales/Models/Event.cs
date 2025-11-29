using System;
using System.Collections.Generic;

namespace ticketsales.Models
{
    public enum EventStatus
    {
        Draft = 0,
        Published = 1,
        Cancelled = 2,
        Completed = 3
    }

    public class Event
    {
        public Guid Id { get; set; }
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
        public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
        public DateTimeOffset? UpdatedAt { get; set; }

        public Venue? Venue { get; set; }
        public Organizer? Organizer { get; set; }
        public Category? Category { get; set; }
        public ICollection<TicketType> TicketTypes { get; set; } = new List<TicketType>();
    }
}


