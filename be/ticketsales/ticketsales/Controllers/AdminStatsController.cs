using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ticketsales.Data;
using ticketsales.DTOs;
using ticketsales.Models;

namespace ticketsales.Controllers
{
    [ApiController]
    [Route("api/stats")]
    [Authorize(Roles = IdentitySeeder.AdminRole)]
    public class AdminStatsController : ControllerBase
    {
        private readonly ApplicationDbContext _db;

        public AdminStatsController(ApplicationDbContext db)
        {
            _db = db;
        }

        [HttpGet("overview")]
        public async Task<ActionResult<AdminOverviewStatsResponse>> GetOverview([FromQuery] int days = 30)
        {
            days = Math.Clamp(days, 1, 365);
            var now = DateTimeOffset.UtcNow;
            var fromDate = now.AddDays(-days);

            var paidOrdersQuery = _db.Orders
                .AsNoTracking()
                .Where(o => o.PaymentStatus == PaymentStatus.Paid)
                .Where(o => o.CreatedAt >= fromDate);

            var paidStats = await paidOrdersQuery
                .GroupBy(_ => 1)
                .Select(g => new
                {
                    Revenue = g.Sum(x => x.TotalAmount),
                    Count = g.Count()
                })
                .FirstOrDefaultAsync();

            var pendingOrders = await _db.Orders
                .AsNoTracking()
                .Where(o => o.Status == OrderStatus.Pending && o.CreatedAt >= fromDate)
                .CountAsync();

            var cancelledOrders = await _db.Orders
                .AsNoTracking()
                .Where(o => o.Status == OrderStatus.Cancelled && o.CreatedAt >= fromDate)
                .CountAsync();

            var ticketsSold = await _db.OrderSeats
                .AsNoTracking()
                .Where(os => os.Order.PaymentStatus == PaymentStatus.Paid && os.Order.CreatedAt >= fromDate)
                .CountAsync();

            var seatsAvailable = await _db.Seats
                .AsNoTracking()
                .CountAsync(s => s.Status == SeatStatus.Available);

            var activeEvents = await _db.Events
                .AsNoTracking()
                .CountAsync(e => e.Status == EventStatus.Published);

            var completedEvents = await _db.Events
                .AsNoTracking()
                .CountAsync(e => e.Status == EventStatus.Completed);

            var totalCustomers = await _db.Orders
                .AsNoTracking()
                .Where(o => o.PaymentStatus == PaymentStatus.Paid)
                .Select(o => o.BuyerUserId)
                .Distinct()
                .CountAsync();

            return new AdminOverviewStatsResponse
            {
                TotalRevenue = paidStats?.Revenue ?? 0,
                OrdersPaid = paidStats?.Count ?? 0,
                OrdersPending = pendingOrders,
                OrdersCancelled = cancelledOrders,
                TicketsSold = ticketsSold,
                SeatsAvailable = seatsAvailable,
                ActiveEvents = activeEvents,
                CompletedEvents = completedEvents,
                TotalCustomers = totalCustomers
            };
        }

        [HttpGet("revenue-series")]
        public async Task<ActionResult<RevenueSeriesResponse>> GetRevenueSeries([FromQuery] DateOnly? from = null, [FromQuery] DateOnly? to = null)
        {
            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            var fromDate = from ?? today.AddDays(-6);
            var toDate = to ?? today;

            if (toDate < fromDate)
            {
                return BadRequest("Invalid date range");
            }

            var fromDateTime = fromDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            var toDateTime = toDate.ToDateTime(TimeOnly.MaxValue, DateTimeKind.Utc);

            var data = await _db.Orders
                .AsNoTracking()
                .Where(o => o.PaymentStatus == PaymentStatus.Paid)
                .Where(o => o.CreatedAt >= fromDateTime && o.CreatedAt <= toDateTime)
                .Select(o => new
                {
                    Date = o.CreatedAt,
                    o.TotalAmount
                })
                .ToListAsync();

            var groupedData = data
                .GroupBy(o => DateOnly.FromDateTime(o.Date.UtcDateTime.Date))
                .ToDictionary(
                    g => g.Key,
                    g => new
                    {
                        Revenue = g.Sum(x => x.TotalAmount),
                        Orders = g.Count()
                    });

            var response = new RevenueSeriesResponse
            {
                From = fromDate,
                To = toDate
            };

            for (var date = fromDate; date <= toDate; date = date.AddDays(1))
            {
                if (groupedData.TryGetValue(date, out var stats))
                {
                    response.Points.Add(new RevenueSeriesPoint
                    {
                        Date = date,
                        Revenue = stats.Revenue,
                        Orders = stats.Orders
                    });
                }
                else
                {
                    response.Points.Add(new RevenueSeriesPoint { Date = date, Revenue = 0, Orders = 0 });
                }
            }

            return response;
        }

        [HttpGet("top-events")]
        public async Task<ActionResult<List<TopEventStatsResponse>>> GetTopEvents([FromQuery] int limit = 5, [FromQuery] int days = 30)
        {
            limit = Math.Clamp(limit, 1, 20);
            days = Math.Clamp(days, 1, 365);

            var fromDate = DateTimeOffset.UtcNow.AddDays(-days);

            var stats = await _db.OrderSeats
                .AsNoTracking()
                .Where(os => os.Order.PaymentStatus == PaymentStatus.Paid && os.Order.CreatedAt >= fromDate)
                .GroupBy(os => os.Seat.EventId)
                .Select(g => new
                {
                    EventId = g.Key,
                    TicketsSold = g.Count(),
                    Revenue = g.Sum(os => os.Seat.Price)
                })
                .OrderByDescending(x => x.Revenue)
                .ThenByDescending(x => x.TicketsSold)
                .Take(limit)
                .ToListAsync();

            var eventIds = stats.Select(e => e.EventId).ToList();

            var eventDetails = await _db.Events
                .Where(e => eventIds.Contains(e.Id))
                .Select(e => new
                {
                    e.Id,
                    e.Name,
                    e.StartTime,
                    e.EndTime
                })
                .ToListAsync();

            var result = stats.Join(
                eventDetails,
                stats => stats.EventId,
                evt => evt.Id,
                (stats, evt) => new TopEventStatsResponse
                {
                    EventId = evt.Id,
                    EventName = evt.Name,
                    TicketsSold = stats.TicketsSold,
                    Revenue = stats.Revenue,
                    StartTime = evt.StartTime,
                    EndTime = evt.EndTime
                })
                .ToList();

            return result;
        }
    }
}

