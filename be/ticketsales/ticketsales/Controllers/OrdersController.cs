using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using ticketsales.Data;
using ticketsales.DTOs;
using ticketsales.Hubs;
using ticketsales.Models;
using ticketsales.Services;

namespace ticketsales.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class OrdersController : ControllerBase
    {
        private readonly ApplicationDbContext _db;
        private readonly IHubContext<OrderHub> _hubContext;
        private readonly IEmailService _emailService;

        public OrdersController(ApplicationDbContext db, IHubContext<OrderHub> hubContext, IEmailService emailService)
        {
            _db = db;
            _hubContext = hubContext;
            _emailService = emailService;
        }

        [HttpPost("checkout")]
        public async Task<IActionResult> Checkout([FromBody] CheckoutRequest request)
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (string.IsNullOrEmpty(userId)) return Unauthorized();

            if (request.Items == null || request.Items.Count == 0)
            {
                return BadRequest(new { message = "At least one ticket item is required" });
            }

            foreach (var item in request.Items)
            {
                if (item.Quantity <= 0)
                {
                    return BadRequest(new { message = "Quantity must be greater than zero" });
                }
            }

            using var transaction = await _db.Database.BeginTransactionAsync();

            var ticketTypeIds = request.Items.Select(i => i.TicketTypeId).Distinct().ToList();
            var ticketTypes = await _db.TicketTypes
                .Where(tt => ticketTypeIds.Contains(tt.Id))
                .ToDictionaryAsync(tt => tt.Id);

            if (ticketTypes.Count != ticketTypeIds.Count)
            {
                return BadRequest(new { message = "One or more ticket types not found" });
            }

            decimal totalBeforeDiscount = 0m;
            var order = new Order
            {
                Id = Guid.NewGuid(),
                BuyerUserId = userId,
                CreatedAt = DateTimeOffset.UtcNow,
                Status = OrderStatus.Pending,
                PaymentStatus = PaymentStatus.Unpaid,
                PaymentMethod = request.PaymentMethod,
                Notes = request.Notes,
                Items = new List<OrderItem>(),
                Payments = new List<Payment>()
            };

            foreach (var item in request.Items)
            {
                var ticketType = ticketTypes[item.TicketTypeId];

                if (!ticketType.IsActive)
                {
                    return BadRequest(new { message = $"Ticket type '{ticketType.Name}' is not active" });
                }

                if (ticketType.SalesStart.HasValue && DateTimeOffset.UtcNow < ticketType.SalesStart)
                {
                    return BadRequest(new { message = $"Ticket type '{ticketType.Name}' is not yet on sale" });
                }

                if (ticketType.SalesEnd.HasValue && DateTimeOffset.UtcNow > ticketType.SalesEnd)
                {
                    return BadRequest(new { message = $"Ticket type '{ticketType.Name}' sales period has ended" });
                }

                var available = ticketType.QuantityTotal - ticketType.QuantitySold;
                if (item.Quantity > available)
                {
                    return BadRequest(new { message = $"Not enough tickets available for '{ticketType.Name}'. Remaining: {available}" });
                }

                var subtotal = ticketType.Price * item.Quantity;
                totalBeforeDiscount += subtotal;

                var orderItem = new OrderItem
                {
                    Id = Guid.NewGuid(),
                    TicketTypeId = ticketType.Id,
                    Quantity = item.Quantity,
                    UnitPrice = ticketType.Price,
                    Subtotal = subtotal,
                    Attendees = new List<Attendee>()
                };

                var attendees = item.Attendees ?? new List<AttendeeRequest>();
                for (int i = 0; i < item.Quantity; i++)
                {
                    var attendeeReq = i < attendees.Count ? attendees[i] : null;
                    var attendee = new Attendee
                    {
                        Id = Guid.NewGuid(),
                        FullName = attendeeReq?.FullName ?? string.Empty,
                        Email = attendeeReq?.Email,
                        Phone = attendeeReq?.Phone,
                        TicketCode = GenerateTicketCode(ticketType.Id)
                    };
                    orderItem.Attendees.Add(attendee);
                }

                order.Items.Add(orderItem);
                ticketType.QuantitySold += item.Quantity;
            }

            DiscountCode? discount = null;
            if (!string.IsNullOrWhiteSpace(request.DiscountCode))
            {
                var code = request.DiscountCode.Trim().ToUpperInvariant();
                discount = await _db.DiscountCodes.SingleOrDefaultAsync(dc => dc.Code == code && dc.IsActive);
                if (discount == null)
                {
                    return BadRequest(new { message = "Discount code not valid" });
                }

                var now = DateTimeOffset.UtcNow;
                if (discount.ValidFrom.HasValue && now < discount.ValidFrom.Value)
                {
                    return BadRequest(new { message = "Discount code not yet active" });
                }
                if (discount.ValidTo.HasValue && now > discount.ValidTo.Value)
                {
                    return BadRequest(new { message = "Discount code has expired" });
                }
                if (discount.EventId.HasValue)
                {
                    var discountEventId = discount.EventId.Value;
                    if (order.Items.Any(oi => ticketTypes[oi.TicketTypeId].EventId != discountEventId))
                    {
                        return BadRequest(new { message = "Discount code not applicable for selected tickets" });
                    }
                }
                if (discount.MaxRedemptions.HasValue && discount.Redemptions >= discount.MaxRedemptions.Value)
                {
                    return BadRequest(new { message = "Discount code redemption limit reached" });
                }

                order.DiscountCodeId = discount.Id;
            }

            var total = totalBeforeDiscount;
            if (discount != null)
            {
                decimal discountAmount = 0m;
                if (discount.Type == DiscountType.Percentage)
                {
                    discountAmount = Math.Round(totalBeforeDiscount * (discount.Value / 100m), 2);
                }
                else if (discount.Type == DiscountType.FixedAmount)
                {
                    discountAmount = discount.Value;
                }

                total = Math.Max(0, totalBeforeDiscount - discountAmount);
                discount.Redemptions += 1;
            }

            order.TotalAmount = total;

            _db.Orders.Add(order);
            await _db.SaveChangesAsync();

            // Liên kết ghế với order qua SeatHold
            var allSeatIds = request.Items.SelectMany(i => i.SeatIds ?? new List<int>()).Distinct().ToList();
            DateTimeOffset? checkoutHoldExpiresAt = null;
            if (allSeatIds.Any())
            {
                var now = DateTimeOffset.UtcNow;
                checkoutHoldExpiresAt = now.AddMinutes(5);
                var existingHolds = await _db.SeatHolds
                    .Where(sh => allSeatIds.Contains(sh.SeatId) && sh.UserId == userId && sh.OrderId == null && sh.ExpiresAt > now)
                    .ToListAsync();

                // Cập nhật SeatHold hiện có
                foreach (var hold in existingHolds)
                {
                    hold.OrderId = order.Id;
                    hold.ExpiresAt = checkoutHoldExpiresAt.Value;
                }

                // Tạo SeatHold mới cho các ghế chưa có hold
                var heldSeatIds = existingHolds.Select(h => h.SeatId).ToHashSet();
                var seatsToHold = allSeatIds.Where(id => !heldSeatIds.Contains(id)).ToList();
                
                foreach (var seatId in seatsToHold)
                {
                    _db.SeatHolds.Add(new SeatHold
                    {
                        SeatId = seatId,
                        UserId = userId,
                        OrderId = order.Id,
                        CreatedAt = now,
                        ExpiresAt = checkoutHoldExpiresAt.Value
                    });
                }

                // Validate: số ghế phải khớp với quantity
                var seatIdsByTicketType = new Dictionary<Guid, List<int>>();
                foreach (var item in request.Items)
                {
                    if (item.SeatIds != null && item.SeatIds.Any())
                    {
                        seatIdsByTicketType[item.TicketTypeId] = item.SeatIds.ToList();
                    }
                }

                // Kiểm tra ghế có thuộc đúng ticket type không
                Dictionary<int, Seat>? seatLookup = null;
                if (seatIdsByTicketType.Any())
                {
                    var seats = await _db.Seats
                        .Where(s => allSeatIds.Contains(s.Id))
                        .ToListAsync();

                    seatLookup = seats.ToDictionary(s => s.Id, s => s);

                    foreach (var kvp in seatIdsByTicketType)
                    {
                        var ticketTypeId = kvp.Key;
                        var seatIds = kvp.Value;
                        var mismatchedSeats = seats
                            .Where(s => seatIds.Contains(s.Id) && s.TicketTypeId != ticketTypeId)
                            .ToList();

                        if (mismatchedSeats.Any())
                        {
                            await transaction.RollbackAsync();
                            return BadRequest(new { message = $"Một số ghế không thuộc loại vé đã chọn." });
                        }
                    }
                }

                // Lưu mapping ghế -> đơn hàng để đảm bảo ghế không bị bán lại
                if (seatIdsByTicketType.Any())
                {
                    seatLookup ??= await _db.Seats
                        .Where(s => allSeatIds.Contains(s.Id))
                        .ToDictionaryAsync(s => s.Id, s => s);

                    var orderSeatEntities = new List<OrderSeat>();
                    foreach (var kvp in seatIdsByTicketType)
                    {
                        foreach (var seatId in kvp.Value.Distinct())
                        {
                            if (!seatLookup.TryGetValue(seatId, out var seatEntity))
                            {
                                continue;
                            }

                            orderSeatEntities.Add(new OrderSeat
                            {
                                OrderId = order.Id,
                                SeatId = seatId,
                                TicketTypeId = seatEntity.TicketTypeId ?? kvp.Key,
                                CreatedAt = DateTimeOffset.UtcNow
                            });
                        }
                    }

                    if (orderSeatEntities.Count > 0)
                    {
                        _db.OrderSeats.AddRange(orderSeatEntities);
                    }
                }

                await _db.SaveChangesAsync();

                await BroadcastSeatStatusAsync(allSeatIds, SeatStatus.Held, checkoutHoldExpiresAt);
            }

            await transaction.CommitAsync();

            var createdOrder = await _db.Orders
                .AsNoTracking()
                .Include(o => o.BuyerUser)
                .Include(o => o.DiscountCode)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.TicketType)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.Attendees)
                .Include(o => o.Payments)
                .SingleAsync(o => o.Id == order.Id);

            var response = ToResponse(createdOrder);

            // Notify via SignalR
            await _hubContext.Clients.Group($"order_{order.Id}").SendAsync("OrderUpdated", response);
            await _hubContext.Clients.Group($"user_{userId}").SendAsync("OrderUpdated", response);
            await _hubContext.Clients.Group("admin").SendAsync("OrderUpdated", response);

            // Send email notification
            _ = Task.Run(async () =>
            {
                try
                {
                    await _emailService.SendOrderCreatedEmailAsync(createdOrder);
                }
                catch (Exception ex)
                {
                    // Log error but don't fail the request
                    Console.WriteLine($"Failed to send order created email: {ex.Message}");
                }
            });

            return CreatedAtAction(nameof(GetById), new { orderId = createdOrder.Id }, response);
        }

        [HttpGet]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> GetAll([FromQuery] string? search, [FromQuery] int? paymentStatus, [FromQuery] int? orderStatus)
        {
            var query = _db.Orders
                .AsNoTracking()
                .Include(o => o.BuyerUser)
                .Include(o => o.DiscountCode)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.TicketType)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.Attendees)
                .Include(o => o.Payments)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                search = search.Trim();
                query = query.Where(o => 
                    (o.BuyerUser != null && EF.Functions.Like(o.BuyerUser.Email, $"%{search}%")) ||
                    (o.Notes != null && EF.Functions.Like(o.Notes, $"%{search}%")) ||
                    (o.DiscountCode != null && EF.Functions.Like(o.DiscountCode.Code, $"%{search}%"))
                );
            }

            if (paymentStatus.HasValue)
            {
                query = query.Where(o => o.PaymentStatus == (PaymentStatus)paymentStatus.Value);
            }

            if (orderStatus.HasValue)
            {
                query = query.Where(o => o.Status == (OrderStatus)orderStatus.Value);
            }

            var orders = await query
                .OrderByDescending(o => o.CreatedAt)
                .ToListAsync();

            // Auto-cancel expired orders (5 minutes)
            var now = DateTimeOffset.UtcNow;
            var expiredOrderIds = orders
                .Where(o => o.PaymentStatus == PaymentStatus.Unpaid && o.Status == OrderStatus.Pending)
                .Where(o => (now - o.CreatedAt).TotalMinutes > 5)
                .Select(o => o.Id)
                .ToList();

            if (expiredOrderIds.Any())
            {
                await _db.Orders
                    .Where(o => expiredOrderIds.Contains(o.Id))
                    .ExecuteUpdateAsync(o => o.SetProperty(x => x.Status, OrderStatus.Cancelled));

                await ReleaseSeatsForOrdersAsync(expiredOrderIds);
            }

            // Reload to get updated status
            if (expiredOrderIds.Any())
            {
                orders = await query
                    .OrderByDescending(o => o.CreatedAt)
                    .ToListAsync();
            }

            return Ok(orders.Select(ToResponse).ToList());
        }

        [HttpGet("me")]
        public async Task<IActionResult> GetMyOrders()
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (string.IsNullOrEmpty(userId)) return Unauthorized();

            var orders = await _db.Orders
                .AsNoTracking()
                .Include(o => o.BuyerUser)
                .Include(o => o.DiscountCode)
                .Where(o => o.BuyerUserId == userId)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.TicketType)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.Attendees)
                .Include(o => o.Payments)
                .OrderByDescending(o => o.CreatedAt)
                .ToListAsync();

            // Auto-cancel expired orders (5 minutes)
            var now = DateTimeOffset.UtcNow;
            var expiredOrderIds = orders
                .Where(o => o.PaymentStatus == PaymentStatus.Unpaid && o.Status == OrderStatus.Pending)
                .Where(o => (now - o.CreatedAt).TotalMinutes > 5)
                .Select(o => o.Id)
                .ToList();

            if (expiredOrderIds.Any())
            {
                await _db.Orders
                    .Where(o => expiredOrderIds.Contains(o.Id) && o.BuyerUserId == userId)
                    .ExecuteUpdateAsync(o => o.SetProperty(x => x.Status, OrderStatus.Cancelled));
                
                await ReleaseSeatsForOrdersAsync(expiredOrderIds);
                
                // Reload to get updated status
                orders = await _db.Orders
                    .AsNoTracking()
                    .Include(o => o.BuyerUser)
                    .Include(o => o.DiscountCode)
                    .Where(o => o.BuyerUserId == userId)
                    .Include(o => o.Items)
                        .ThenInclude(oi => oi.TicketType)
                    .Include(o => o.Items)
                        .ThenInclude(oi => oi.Attendees)
                    .Include(o => o.Payments)
                    .OrderByDescending(o => o.CreatedAt)
                    .ToListAsync();
            }

            return Ok(orders.Select(ToResponse).ToList());
        }

        [HttpGet("{orderId:guid}")]
        public async Task<IActionResult> GetById(Guid orderId)
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (string.IsNullOrEmpty(userId)) return Unauthorized();

            var orderQuery = _db.Orders
                .AsNoTracking()
                .Include(o => o.BuyerUser)
                .Include(o => o.DiscountCode)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.TicketType)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.Attendees)
                .Include(o => o.Payments)
                .Where(o => o.Id == orderId);

            var isAdmin = User.IsInRole(IdentitySeeder.AdminRole);
            if (!isAdmin)
            {
                orderQuery = orderQuery.Where(o => o.BuyerUserId == userId);
            }

            var order = await orderQuery.SingleOrDefaultAsync();
            if (order == null) return NotFound();

            // Auto-cancel expired order (5 minutes)
            if (order.PaymentStatus == PaymentStatus.Unpaid && order.Status == OrderStatus.Pending)
            {
                var timeElapsed = DateTimeOffset.UtcNow - order.CreatedAt;
                if (timeElapsed.TotalMinutes > 5)
                {
                    await _db.Orders
                        .Where(o => o.Id == orderId)
                        .ExecuteUpdateAsync(o => o.SetProperty(x => x.Status, OrderStatus.Cancelled));

                    await ReleaseSeatsForOrdersAsync(new[] { orderId });
                    
                    // Reload order
                    order = await orderQuery.SingleAsync();
                }
            }

            return Ok(ToResponse(order));
        }

        [HttpPost("{orderId:guid}/user-confirm-payment")]
        public async Task<IActionResult> UserConfirmPayment(Guid orderId)
        {
            var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (string.IsNullOrEmpty(userId)) return Unauthorized();

            var order = await _db.Orders
                .SingleOrDefaultAsync(o => o.Id == orderId && o.BuyerUserId == userId);

            if (order == null) return NotFound();

            if (order.PaymentStatus == PaymentStatus.Paid)
            {
                return BadRequest(new { message = "Order already marked as paid" });
            }

            if (order.UserPaymentConfirmed)
            {
                return BadRequest(new { message = "Payment already confirmed by user" });
            }

            // Check if order is expired (5 minutes)
            var timeElapsed = DateTimeOffset.UtcNow - order.CreatedAt;
            if (timeElapsed.TotalMinutes > 5)
            {
                order.Status = OrderStatus.Cancelled;
                await _db.SaveChangesAsync();
                await ReleaseSeatsForOrdersAsync(new[] { order.Id });
                return BadRequest(new { message = "Order has expired. Please create a new order." });
            }

            order.UserPaymentConfirmed = true;
            order.UserPaymentConfirmedAt = DateTimeOffset.UtcNow;

            await _db.SaveChangesAsync();

            var updatedOrder = await _db.Orders
                .AsNoTracking()
                .Include(o => o.BuyerUser)
                .Include(o => o.DiscountCode)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.TicketType)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.Attendees)
                .Include(o => o.Payments)
                .SingleAsync(o => o.Id == order.Id);

            var response = ToResponse(updatedOrder);

            // Notify via SignalR
            await _hubContext.Clients.Group($"order_{orderId}").SendAsync("OrderUpdated", response);
            await _hubContext.Clients.Group("admin").SendAsync("OrderUpdated", response);

            // Send email notification
            _ = Task.Run(async () =>
            {
                try
                {
                    await _emailService.SendPaymentConfirmedByUserEmailAsync(updatedOrder);
                }
                catch (Exception ex)
                {
                    // Log error but don't fail the request
                    Console.WriteLine($"Failed to send payment confirmed by user email: {ex.Message}");
                }
            });

            return Ok(response);
        }

        [HttpPost("{orderId:guid}/confirm-payment")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> ConfirmPayment(Guid orderId, [FromBody] PaymentConfirmationRequest request)
        {
            var order = await _db.Orders
                .AsNoTracking()
                .Include(o => o.BuyerUser)
                .Include(o => o.DiscountCode)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.TicketType)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.Attendees)
                .Include(o => o.Payments)
                .SingleOrDefaultAsync(o => o.Id == orderId);

            if (order == null) return NotFound();

            if (order.PaymentStatus == PaymentStatus.Paid)
            {
                return BadRequest(new { message = "Order already marked as paid" });
            }

            if (!order.UserPaymentConfirmed)
            {
                return BadRequest(new { message = "User has not confirmed payment yet" });
            }

            var amount = request.Amount > 0 ? request.Amount : order.TotalAmount;
            if (amount <= 0)
            {
                return BadRequest(new { message = "Payment amount must be greater than zero" });
            }

            var payment = new Payment
            {
                Id = Guid.NewGuid(),
                OrderId = order.Id,
                Amount = amount,
                Currency = string.IsNullOrWhiteSpace(request.Currency) ? "VND" : request.Currency,
                Provider = string.IsNullOrWhiteSpace(request.Provider) ? "Manual" : request.Provider,
                TransactionId = request.TransactionId,
                Status = PaymentStatus.Paid,
                PaidAt = request.PaidAt ?? DateTimeOffset.UtcNow,
                Raw = null
            };

            await _db.Payments.AddAsync(payment);

            var orderUpdate = new Order
            {
                Id = order.Id,
                PaymentStatus = PaymentStatus.Paid,
                Status = OrderStatus.Confirmed
            };

            _db.Attach(orderUpdate);
            _db.Entry(orderUpdate).Property(o => o.PaymentStatus).IsModified = true;
            _db.Entry(orderUpdate).Property(o => o.Status).IsModified = true;

            // Đánh dấu ghế là đã bán
            var seatHolds = await _db.SeatHolds
                .Where(sh => sh.OrderId == orderId)
                .Include(sh => sh.Seat)
                .ToListAsync();

            var holdSeatIds = seatHolds.Select(sh => sh.SeatId).ToList();
            var orderSeatIds = await _db.OrderSeats
                .Where(os => os.OrderId == orderId)
                .Select(os => os.SeatId)
                .ToListAsync();

            var affectedSeatIds = holdSeatIds
                .Concat(orderSeatIds)
                .Distinct()
                .ToList();

            if (affectedSeatIds.Any())
            {
                var now = DateTimeOffset.UtcNow;
                var seatsForBroadcast = await _db.Seats
                    .Where(s => affectedSeatIds.Contains(s.Id))
                    .Select(s => new { s.Id, s.EventId })
                    .ToListAsync();
                
                // Đánh dấu ghế là đã bán
                await _db.Seats
                    .Where(s => affectedSeatIds.Contains(s.Id))
                    .ExecuteUpdateAsync(s => s
                        .SetProperty(x => x.Status, SeatStatus.Sold)
                        .SetProperty(x => x.SoldAt, now));

                // Xóa SeatHold vì ghế đã được bán, không cần giữ nữa
                if (seatHolds.Any())
                {
                    _db.SeatHolds.RemoveRange(seatHolds);
                }

                // Broadcast cập nhật seat status
                foreach (var group in seatsForBroadcast.GroupBy(s => s.EventId))
                {
                    await _hubContext.Clients.Group($"event_{group.Key}_seats").SendAsync("SeatsUpdated", new
                    {
                        eventId = group.Key,
                        seatIds = group.Select(s => s.Id).ToList(),
                        status = (int)SeatStatus.Sold
                    });
                }

                await BroadcastTicketStatsAsync(seatsForBroadcast.Select(s => s.EventId));
            }

            await _db.SaveChangesAsync();

            var updatedOrder = await _db.Orders
                .AsNoTracking()
                .Include(o => o.BuyerUser)
                .Include(o => o.DiscountCode)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.TicketType)
                .Include(o => o.Items)
                    .ThenInclude(oi => oi.Attendees)
                .Include(o => o.Payments)
                .SingleAsync(o => o.Id == order.Id);

            var response = ToResponse(updatedOrder);

            // Notify via SignalR
            var orderGroup = $"order_{orderId}";
            var userGroup = $"user_{order.BuyerUserId}";
            var adminGroup = "admin";
            
            Console.WriteLine($"[SignalR] Sending OrderUpdated for order {orderId}");
            Console.WriteLine($"[SignalR] Groups: {orderGroup}, {userGroup}, {adminGroup}");
            Console.WriteLine($"[SignalR] PaymentStatus: {response.PaymentStatus}, Status: {response.Status}");
            
            await _hubContext.Clients.Group(orderGroup).SendAsync("OrderUpdated", response);
            await _hubContext.Clients.Group(userGroup).SendAsync("OrderUpdated", response);
            await _hubContext.Clients.Group(adminGroup).SendAsync("OrderUpdated", response);

            // Send email notification
            _ = Task.Run(async () =>
            {
                try
                {
                    await _emailService.SendPaymentConfirmedByAdminEmailAsync(updatedOrder);
                }
                catch (Exception ex)
                {
                    // Log error but don't fail the request
                    Console.WriteLine($"Failed to send payment confirmed by admin email: {ex.Message}");
                }
            });

            return Ok(response);
        }

        private async Task ReleaseSeatsForOrdersAsync(IEnumerable<Guid> orderIds)
        {
            var ids = orderIds.Distinct().ToList();
            if (!ids.Any()) return;

            var seatHolds = await _db.SeatHolds
                .Where(sh => sh.OrderId.HasValue && ids.Contains(sh.OrderId.Value))
                .Include(sh => sh.Seat)
                .ToListAsync();

            var orderSeats = await _db.OrderSeats
                .Where(os => ids.Contains(os.OrderId))
                .ToListAsync();

            var releaseEvents = new Dictionary<Guid, HashSet<int>>();

            foreach (var hold in seatHolds)
            {
                if (!releaseEvents.TryGetValue(hold.Seat.EventId, out var set))
                {
                    set = new HashSet<int>();
                    releaseEvents[hold.Seat.EventId] = set;
                }
                set.Add(hold.SeatId);
            }

            var seatIdsFromOrderSeats = orderSeats
                .Select(os => os.SeatId)
                .Except(seatHolds.Select(sh => sh.SeatId))
                .Distinct()
                .ToList();

            if (seatIdsFromOrderSeats.Any())
            {
                var seats = await _db.Seats
                    .Where(s => seatIdsFromOrderSeats.Contains(s.Id))
                    .Select(s => new { s.Id, s.EventId })
                    .ToListAsync();

                foreach (var seat in seats)
                {
                    if (!releaseEvents.TryGetValue(seat.EventId, out var set))
                    {
                        set = new HashSet<int>();
                        releaseEvents[seat.EventId] = set;
                    }
                    set.Add(seat.Id);
                }
            }

            if (seatHolds.Any())
            {
                _db.SeatHolds.RemoveRange(seatHolds);
            }

            if (orderSeats.Any())
            {
                _db.OrderSeats.RemoveRange(orderSeats);
            }

            if (seatHolds.Any() || orderSeats.Any())
            {
                await _db.SaveChangesAsync();

                foreach (var kvp in releaseEvents)
                {
                    await _hubContext.Clients.Group($"event_{kvp.Key}_seats").SendAsync("SeatsUpdated", new
                    {
                        eventId = kvp.Key,
                        seatIds = kvp.Value.ToList(),
                        status = (int)SeatStatus.Available
                    });
                }
            }
        }

        private async Task BroadcastSeatStatusAsync(IEnumerable<int> seatIds, SeatStatus status, DateTimeOffset? holdExpiresAt = null)
        {
            var ids = seatIds.Distinct().ToList();
            if (!ids.Any()) return;

            var seatInfos = await _db.Seats
                .Where(s => ids.Contains(s.Id))
                .Select(s => new { s.Id, s.EventId })
                .ToListAsync();

            foreach (var group in seatInfos.GroupBy(s => s.EventId))
            {
                await _hubContext.Clients.Group($"event_{group.Key}_seats").SendAsync("SeatsUpdated", new
                {
                    eventId = group.Key,
                    seatIds = group.Select(s => s.Id).ToList(),
                    status = (int)status,
                    holdExpiresAt
                });
            }
        }

        private async Task BroadcastTicketStatsAsync(IEnumerable<Guid> eventIds)
        {
            var ids = eventIds.Distinct().ToList();
            if (!ids.Any()) return;

            var ticketData = await _db.TicketTypes
                .Where(tt => ids.Contains(tt.EventId))
                .Select(tt => new
                {
                    tt.EventId,
                    Ticket = new
                    {
                        id = tt.Id,
                        name = tt.Name,
                        price = tt.Price,
                        quantityTotal = tt.QuantityTotal,
                        quantitySold = tt.QuantitySold,
                        isActive = tt.IsActive
                    }
                })
                .ToListAsync();

            foreach (var group in ticketData.GroupBy(t => t.EventId))
            {
                var payload = new
                {
                    eventId = group.Key,
                    ticketTypes = group.Select(g => g.Ticket).ToList()
                };

                await _hubContext.Clients.Group($"event_{group.Key}_tickets").SendAsync("TicketTypeStatsUpdated", payload);
                await _hubContext.Clients.Group("admin").SendAsync("TicketTypeStatsUpdated", payload);
            }
        }

        private static string GenerateTicketCode(Guid ticketTypeId)
        {
            var randomPart = Guid.NewGuid().ToString("N").Substring(0, 8).ToUpperInvariant();
            return $"{ticketTypeId.ToString("N").Substring(0, 6).ToUpperInvariant()}-{randomPart}";
        }

        private static OrderSummaryResponse ToResponse(Order order)
        {
            return new OrderSummaryResponse
            {
                Id = order.Id,
                BuyerEmail = order.BuyerUser?.Email ?? string.Empty,
                CreatedAt = order.CreatedAt,
                Status = order.Status,
                PaymentStatus = order.PaymentStatus,
                UserPaymentConfirmed = order.UserPaymentConfirmed,
                UserPaymentConfirmedAt = order.UserPaymentConfirmedAt,
                TotalAmount = order.TotalAmount,
                DiscountCode = order.DiscountCodeId.HasValue ? order.DiscountCode?.Code : null,
                Notes = order.Notes,
                Items = order.Items.Select(oi => new OrderItemResponse
                {
                    Id = oi.Id,
                    TicketTypeId = oi.TicketTypeId,
                    TicketTypeName = oi.TicketType?.Name ?? string.Empty,
                    Quantity = oi.Quantity,
                    UnitPrice = oi.UnitPrice,
                    Subtotal = oi.Subtotal,
                    Attendees = oi.Attendees.Select(a => new AttendeeResponse
                    {
                        Id = a.Id,
                        FullName = a.FullName,
                        Email = a.Email,
                        Phone = a.Phone,
                        TicketCode = a.TicketCode,
                        CheckedInAt = a.CheckedInAt
                    }).ToList()
                }).ToList(),
                Payments = order.Payments.Select(p => new PaymentResponse
                {
                    Id = p.Id,
                    Amount = p.Amount,
                    Currency = p.Currency,
                    Provider = p.Provider,
                    TransactionId = p.TransactionId,
                    Status = p.Status,
                    PaidAt = p.PaidAt
                }).ToList()
            };
        }
    }
}


