using System;

namespace ticketsales.Models
{
    public class CheckInLog
    {
        public Guid Id { get; set; }
        public Guid AttendeeId { get; set; }
        public DateTimeOffset ScannedAt { get; set; } = DateTimeOffset.UtcNow;
        public string? StaffUserId { get; set; }

        public Attendee? Attendee { get; set; }
        public ApplicationUser? StaffUser { get; set; }
    }
}


