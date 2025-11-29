using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using ticketsales.Data;
using ticketsales.Hubs;
using ticketsales.Models;

namespace ticketsales.Services
{
    public class EventStatusService : BackgroundService
    {
        private readonly IServiceProvider _serviceProvider;
        private readonly ILogger<EventStatusService> _logger;
        private readonly TimeSpan _checkInterval = TimeSpan.FromMinutes(1);

        public EventStatusService(IServiceProvider serviceProvider, ILogger<EventStatusService> logger)
        {
            _serviceProvider = serviceProvider;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            _logger.LogInformation("EventStatusService is starting.");

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    await UpdateCompletedEventsAsync(stoppingToken);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error occurred while updating completed events.");
                }

                try
                {
                    await Task.Delay(_checkInterval, stoppingToken);
                }
                catch (TaskCanceledException)
                {
                    // shutting down
                }
            }
        }

        private async Task UpdateCompletedEventsAsync(CancellationToken cancellationToken)
        {
            using var scope = _serviceProvider.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hub = scope.ServiceProvider.GetRequiredService<IHubContext<OrderHub>>();
            var now = DateTimeOffset.UtcNow;

            var eventsToComplete = await db.Events
                .Where(e => e.Status == EventStatus.Published && e.EndTime <= now)
                .Select(e => new { e.Id, e.Name })
                .ToListAsync(cancellationToken);

            if (!eventsToComplete.Any())
            {
                return;
            }

            var eventIds = eventsToComplete.Select(e => e.Id).ToList();

            await db.Events
                .Where(e => eventIds.Contains(e.Id))
                .ExecuteUpdateAsync(
                    e => e.SetProperty(x => x.Status, EventStatus.Completed)
                          .SetProperty(x => x.UpdatedAt, now),
                    cancellationToken);

            _logger.LogInformation("Marked {Count} events as completed automatically.", eventsToComplete.Count);

            var payloadTasks = eventsToComplete.Select(async evt =>
            {
                var payload = new
                {
                    eventId = evt.Id,
                    name = evt.Name,
                    status = (int)EventStatus.Completed,
                    updatedAt = now
                };

                await hub.Clients.Group($"event_{evt.Id}_status")
                    .SendAsync("EventStatusUpdated", payload, cancellationToken);

                await hub.Clients.Group("event_status")
                    .SendAsync("EventStatusUpdated", payload, cancellationToken);

                await hub.Clients.Group("admin")
                    .SendAsync("EventStatusUpdated", payload, cancellationToken);
            });

            await Task.WhenAll(payloadTasks);
        }
    }
}


