using System;
using System.Collections.Generic;

namespace ticketsales.Models
{
    public class Organizer
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? ContactEmail { get; set; }
        public string? ContactPhone { get; set; }
        public string? Website { get; set; }
        public string? Description { get; set; }
        public string? OwnerUserId { get; set; }

        public ApplicationUser? OwnerUser { get; set; }
        public ICollection<Event> Events { get; set; } = new List<Event>();
    }
}


