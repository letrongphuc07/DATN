using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.AspNetCore.SignalR;
using ticketsales.Data;
using ticketsales.Hubs;
using ticketsales.Models;

namespace ticketsales.Services
{
    public class OrderExpirationService : BackgroundService
    {
        private readonly IServiceProvider _serviceProvider;
        private readonly ILogger<OrderExpirationService> _logger;
        private readonly TimeSpan _checkInterval = TimeSpan.FromMinutes(1); // Check every minute

        public OrderExpirationService(IServiceProvider serviceProvider, ILogger<OrderExpirationService> logger)
        {
            _serviceProvider = serviceProvider;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            _logger.LogInformation("OrderExpirationService is starting.");

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    await CheckAndCancelExpiredOrdersAsync(stoppingToken);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error occurred while checking expired orders.");
                }

                await Task.Delay(_checkInterval, stoppingToken);
            }

            _logger.LogInformation("OrderExpirationService is stopping.");
        }

        private async Task CheckAndCancelExpiredOrdersAsync(CancellationToken cancellationToken)
        {
            using var scope = _serviceProvider.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

            var now = DateTimeOffset.UtcNow;
            var expirationThreshold = now.AddMinutes(-5);
            var expiredOrderIds = await db.Orders
                .Where(o => o.PaymentStatus == PaymentStatus.Unpaid && o.Status == OrderStatus.Pending)
                .Where(o => o.CreatedAt <= expirationThreshold)
                .Select(o => o.Id)
                .ToListAsync(cancellationToken);

            if (expiredOrderIds.Any())
            {
                var updatedCount = await db.Orders
                    .Where(o => expiredOrderIds.Contains(o.Id))
                    .ExecuteUpdateAsync(
                        o => o.SetProperty(x => x.Status, OrderStatus.Cancelled),
                        cancellationToken);

                _logger.LogInformation($"Cancelled {updatedCount} expired orders.");

                // Release seat holds for cancelled orders
                var seatHolds = await db.SeatHolds
                    .Where(sh => sh.OrderId.HasValue && expiredOrderIds.Contains(sh.OrderId.Value))
                    .Include(sh => sh.Seat)
                    .ToListAsync(cancellationToken);

                var orderSeats = await db.OrderSeats
                    .Where(os => expiredOrderIds.Contains(os.OrderId))
                    .ToListAsync(cancellationToken);

                if (seatHolds.Any() || orderSeats.Any())
                {
                    // Broadcast seat updates before removing holds
                    var hubContext = scope.ServiceProvider.GetRequiredService<IHubContext<OrderHub>>();
                    var releaseMap = new Dictionary<Guid, HashSet<int>>();

                    foreach (var hold in seatHolds)
                    {
                        if (!releaseMap.TryGetValue(hold.Seat.EventId, out var set))
                        {
                            set = new HashSet<int>();
                            releaseMap[hold.Seat.EventId] = set;
                        }
                        set.Add(hold.SeatId);
                    }

                    var orderSeatIds = orderSeats
                        .Select(os => os.SeatId)
                        .Except(seatHolds.Select(sh => sh.SeatId))
                        .Distinct()
                        .ToList();

                    if (orderSeatIds.Any())
                    {
                        var seats = await db.Seats
                            .Where(s => orderSeatIds.Contains(s.Id))
                            .Select(s => new { s.Id, s.EventId })
                            .ToListAsync(cancellationToken);

                        foreach (var seat in seats)
                        {
                            if (!releaseMap.TryGetValue(seat.EventId, out var set))
                            {
                                set = new HashSet<int>();
                                releaseMap[seat.EventId] = set;
                            }
                            set.Add(seat.Id);
                        }
                    }
                    
                    db.SeatHolds.RemoveRange(seatHolds);
                    if (orderSeats.Any())
                    {
                        db.OrderSeats.RemoveRange(orderSeats);
                    }
                    await db.SaveChangesAsync(cancellationToken);
                    
                    // Broadcast updates for each event
                    foreach (var kvp in releaseMap)
                    {
                        await hubContext.Clients.Group($"event_{kvp.Key}_seats").SendAsync("SeatsUpdated", new
                        {
                            eventId = kvp.Key,
                            seatIds = kvp.Value.ToList(),
                            status = 0, // Available
                            deleted = false
                        });
                    }
                    
                    _logger.LogInformation($"Released {seatHolds.Count + orderSeats.Count} seat holds/assignments for cancelled orders.");
                }
            }
        }
    }
}

