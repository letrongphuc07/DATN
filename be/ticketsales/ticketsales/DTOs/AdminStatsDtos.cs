using System;
using System.Collections.Generic;

namespace ticketsales.DTOs
{
    public class AdminOverviewStatsResponse
    {
        public decimal TotalRevenue { get; set; }
        public int OrdersPaid { get; set; }
        public int OrdersPending { get; set; }
        public int OrdersCancelled { get; set; }
        public int TicketsSold { get; set; }
        public int SeatsAvailable { get; set; }
        public int ActiveEvents { get; set; }
        public int CompletedEvents { get; set; }
        public int TotalCustomers { get; set; }
    }

    public class RevenueSeriesPoint
    {
        public DateOnly Date { get; set; }
        public decimal Revenue { get; set; }
        public int Orders { get; set; }
    }

    public class RevenueSeriesResponse
    {
        public DateOnly From { get; set; }
        public DateOnly To { get; set; }
        public List<RevenueSeriesPoint> Points { get; set; } = new();
    }

    public class TopEventStatsResponse
    {
        public Guid EventId { get; set; }
        public string EventName { get; set; } = string.Empty;
        public int TicketsSold { get; set; }
        public decimal Revenue { get; set; }
        public DateTimeOffset StartTime { get; set; }
        public DateTimeOffset EndTime { get; set; }
    }
}

