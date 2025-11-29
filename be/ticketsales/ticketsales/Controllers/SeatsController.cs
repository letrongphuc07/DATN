using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.SignalR;
using ticketsales.Data;
using ticketsales.DTOs;
using ticketsales.Hubs;
using ticketsales.Models;

namespace ticketsales.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class SeatsController : ControllerBase
    {
        private readonly ApplicationDbContext _db;
        private readonly IHubContext<OrderHub> _hub;

        public SeatsController(ApplicationDbContext db, IHubContext<OrderHub> hub)
        {
            _db = db;
            _hub = hub;
        }

        [HttpGet("event/{eventId}")]
        [AllowAnonymous]
        public async Task<ActionResult<SeatMapResponse>> GetSeatMap([FromRoute] Guid eventId)
        {
            // Làm sạch hold đã hết hạn
            var now = DateTimeOffset.UtcNow;
            
            // Xóa SeatHold hết hạn không có OrderId
            var expiredHolds = await _db.SeatHolds
                .Where(h => h.ExpiresAt <= now && h.OrderId == null)
                .ToListAsync();
            if (expiredHolds.Count > 0)
            {
                _db.SeatHolds.RemoveRange(expiredHolds);
            }
            
            // Xóa SeatHold của các order đã cancelled hoặc expired
            var expirationThreshold = now.AddMinutes(-5);
            var cancelledOrExpiredOrderIds = await _db.Orders
                .Where(o => o.Status == OrderStatus.Cancelled ||
                           (o.PaymentStatus == PaymentStatus.Unpaid && o.Status == OrderStatus.Pending && o.CreatedAt <= expirationThreshold))
                .Select(o => o.Id)
                .ToListAsync();
            
            var expiredOrderHolds = new List<SeatHold>();
            var expiredOrderSeats = new List<OrderSeat>();
            if (cancelledOrExpiredOrderIds.Any())
            {
                expiredOrderHolds = await _db.SeatHolds
                    .Where(h => h.OrderId.HasValue && cancelledOrExpiredOrderIds.Contains(h.OrderId.Value))
                    .ToListAsync();
                if (expiredOrderHolds.Any())
                {
                    _db.SeatHolds.RemoveRange(expiredOrderHolds);
                }

                expiredOrderSeats = await _db.OrderSeats
                    .Where(os => cancelledOrExpiredOrderIds.Contains(os.OrderId))
                    .ToListAsync();
                if (expiredOrderSeats.Any())
                {
                    _db.OrderSeats.RemoveRange(expiredOrderSeats);
                }
            }
            
            if (expiredHolds.Count > 0 || expiredOrderHolds.Count > 0 || expiredOrderSeats.Count > 0)
            {
                await _db.SaveChangesAsync();
            }

            var seats = await _db.Seats
                .Where(s => s.EventId == eventId)
                .ToListAsync();

            // Lấy tất cả SeatHold còn hiệu lực (bao gồm cả có OrderId - đang chờ thanh toán)
            var activeHolds = await _db.SeatHolds
                .Where(h => h.Seat.EventId == eventId && h.ExpiresAt > now)
                .Include(h => h.Seat)
                .ToListAsync();
            
            // Kiểm tra order status cho các SeatHold có OrderId
            var orderIds = activeHolds.Where(h => h.OrderId.HasValue).Select(h => h.OrderId.Value).Distinct().ToList();
            var cancelledOrderIds = new HashSet<Guid>();
            var paidOrderIds = new HashSet<Guid>();
            if (orderIds.Any())
            {
                var orders = await _db.Orders
                    .Where(o => orderIds.Contains(o.Id))
                    .Select(o => new { o.Id, o.Status, o.PaymentStatus })
                    .ToListAsync();
                
                cancelledOrderIds = new HashSet<Guid>(orders.Where(o => o.Status == OrderStatus.Cancelled).Select(o => o.Id));
                paidOrderIds = new HashSet<Guid>(orders.Where(o => o.PaymentStatus == PaymentStatus.Paid).Select(o => o.Id));
            }
            
            // Chỉ giữ lại các SeatHold có order chưa bị cancelled và chưa thanh toán
            // (Nếu order đã thanh toán thì ghế đã được đánh dấu Sold, không cần SeatHold nữa)
            var validHolds = activeHolds
                .Where(h => !h.OrderId.HasValue || (!cancelledOrderIds.Contains(h.OrderId.Value) && !paidOrderIds.Contains(h.OrderId.Value)))
                .ToList();
            
            var holdMap = validHolds.ToDictionary(h => h.SeatId, h => h.ExpiresAt);

            var resp = new SeatMapResponse
            {
                EventId = eventId,
                Seats = seats.Select(s => new SeatResponse
                {
                    Id = s.Id,
                    EventId = s.EventId,
                    Section = s.Section,
                    Row = s.Row,
                    Col = s.Col,
                    TicketTypeId = s.TicketTypeId,
                    Price = s.Price,
                    Status = s.Status == SeatStatus.Sold ? (int)SeatStatus.Sold :
                             holdMap.ContainsKey(s.Id) ? (int)SeatStatus.Held : (int)SeatStatus.Available,
                    HoldExpiresAt = holdMap.ContainsKey(s.Id) ? holdMap[s.Id] : null
                }).ToList()
            };

            return Ok(resp);
        }

        [HttpPost("hold")]
        [Authorize]
        public async Task<ActionResult<SeatMapResponse>> HoldSeats([FromBody] HoldSeatsRequest request)
        {
            var userId = User?.Identity?.IsAuthenticated == true ? User.FindFirst("sub")?.Value ?? User.FindFirst("nameidentifier")?.Value : null;
            if (userId == null) return Unauthorized();

            var now = DateTimeOffset.UtcNow;
            // Dọn hold hết hạn
            var expired = await _db.SeatHolds
                .Where(h => h.ExpiresAt <= now && h.OrderId == null)
                .ToListAsync();
            if (expired.Count > 0)
            {
                _db.SeatHolds.RemoveRange(expired);
                await _db.SaveChangesAsync();
            }

            var seats = await _db.Seats
                .Where(s => s.EventId == request.EventId && request.SeatIds.Contains(s.Id))
                .ToListAsync();
            if (seats.Count != request.SeatIds.Count)
            {
                return BadRequest("Một số ghế không tồn tại cho sự kiện.");
            }

            // Kiểm tra trạng thái ghế
            var activeHolds = await _db.SeatHolds
                .Where(h => request.SeatIds.Contains(h.SeatId) && h.ExpiresAt > now && h.OrderId == null)
                .ToListAsync();
            var heldIds = activeHolds.Select(h => h.SeatId).ToHashSet();

            if (seats.Any(s => s.Status == SeatStatus.Sold) || seats.Any(s => heldIds.Contains(s.Id)))
            {
                return Conflict("Một số ghế đã được giữ hoặc đã bán.");
            }

            var expiresAt = now.AddSeconds(Math.Max(30, Math.Min(300, request.TtlSeconds)));
            foreach (var seat in seats)
            {
                _db.SeatHolds.Add(new SeatHold
                {
                    SeatId = seat.Id,
                    UserId = userId,
                    CreatedAt = now,
                    ExpiresAt = expiresAt
                });
            }
            await _db.SaveChangesAsync();

            // Broadcast cập nhật seat cho event
            await _hub.Clients.Group($"event_{request.EventId}_seats").SendAsync("SeatsUpdated", new
            {
                eventId = request.EventId,
                seatIds = request.SeatIds,
                status = (int)SeatStatus.Held,
                holdExpiresAt = expiresAt
            });

            return await GetSeatMap(request.EventId);
        }

        [HttpPost("release")]
        [Authorize]
        public async Task<ActionResult<SeatMapResponse>> ReleaseSeats([FromBody] ReleaseSeatsRequest request, [FromQuery] Guid eventId)
        {
            var userId = User?.Identity?.IsAuthenticated == true ? User.FindFirst("sub")?.Value ?? User.FindFirst("nameidentifier")?.Value : null;
            if (userId == null) return Unauthorized();

            var holds = await _db.SeatHolds
                .Where(h => request.SeatIds.Contains(h.SeatId) && h.UserId == userId && h.OrderId == null)
                .ToListAsync();
            if (holds.Count > 0)
            {
                _db.SeatHolds.RemoveRange(holds);
                await _db.SaveChangesAsync();
            }

            await _hub.Clients.Group($"event_{eventId}_seats").SendAsync("SeatsUpdated", new
            {
                eventId,
                seatIds = request.SeatIds,
                status = (int)SeatStatus.Available
            });

            return await GetSeatMap(eventId);
        }

        [HttpPost("event/{eventId}/generate")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<GenerateSeatsResult>> GenerateSeats([FromRoute] Guid eventId, [FromBody] GenerateSeatsRequest request)
        {
            if (!ModelState.IsValid)
            {
                return ValidationProblem(ModelState);
            }

            var section = request.Section?.Trim();
            if (string.IsNullOrWhiteSpace(section))
            {
                return BadRequest("Section không hợp lệ.");
            }

            if (request.RowCount <= 0 || request.ColCount <= 0)
            {
                return BadRequest("Số hàng và cột phải lớn hơn 0.");
            }

            if (request.StartRow <= 0 || request.StartCol <= 0)
            {
                return BadRequest("Hàng và cột bắt đầu phải từ 1 trở lên.");
            }

            if (request.Price < 0)
            {
                return BadRequest("Giá ghế không hợp lệ.");
            }

            var eventExists = await _db.Events.AnyAsync(e => e.Id == eventId);
            if (!eventExists)
            {
                return NotFound("Không tìm thấy sự kiện.");
            }

            decimal seatPrice = request.Price;
            TicketType? ticketType = null;
            if (request.TicketTypeId.HasValue)
            {
                ticketType = await _db.TicketTypes
                    .Where(tt => tt.EventId == eventId && tt.Id == request.TicketTypeId.Value)
                    .FirstOrDefaultAsync();

                if (ticketType == null)
                {
                    return BadRequest("Loại vé không thuộc sự kiện này.");
                }

                if (seatPrice <= 0)
                {
                    seatPrice = ticketType.Price;
                }
            }

            if (seatPrice <= 0 && !request.TicketTypeId.HasValue)
            {
                return BadRequest("Giá ghế phải lớn hơn 0 hoặc chọn loại vé để lấy giá.");
            }

            var existingSeats = await _db.Seats
                .Where(s => s.EventId == eventId)
                .Select(s => new { s.Row, s.Col })
                .ToListAsync();

            var existingSet = new HashSet<string>(existingSeats.Select(s => $"{s.Row}:{s.Col}"));

            var toCreate = new List<Seat>();
            var skipped = 0;

            for (var r = 0; r < request.RowCount; r++)
            {
                var row = request.StartRow + r;
                for (var c = 0; c < request.ColCount; c++)
                {
                    var col = request.StartCol + c;
                    var key = $"{row}:{col}";
                    if (existingSet.Contains(key))
                    {
                        skipped++;
                        continue;
                    }

                    toCreate.Add(new Seat
                    {
                        EventId = eventId,
                        Section = section,
                        Row = row,
                        Col = col,
                        TicketTypeId = request.TicketTypeId,
                        Price = seatPrice,
                        Status = SeatStatus.Available
                    });

                    existingSet.Add(key);
                }
            }

            // Kiểm tra số ghế không vượt quá số lượng vé nếu ghế được gán cho ticket type
            if (toCreate.Count > 0 && request.TicketTypeId.HasValue && ticketType != null)
            {
                var currentSeatCount = await _db.Seats
                    .CountAsync(s => s.EventId == eventId && s.TicketTypeId == request.TicketTypeId.Value);
                
                var totalSeatsAfterCreate = currentSeatCount + toCreate.Count;
                
                if (totalSeatsAfterCreate > ticketType.QuantityTotal)
                {
                    return BadRequest($"Không thể tạo {toCreate.Count} ghế. Loại vé '{ticketType.Name}' chỉ có {ticketType.QuantityTotal} vé, hiện đã có {currentSeatCount} ghế. Chỉ có thể tạo thêm tối đa {ticketType.QuantityTotal - currentSeatCount} ghế.");
                }
            }

            if (toCreate.Count > 0)
            {
                await _db.Seats.AddRangeAsync(toCreate);
                await _db.SaveChangesAsync();
            }

            return Ok(new GenerateSeatsResult
            {
                SeatsCreated = toCreate.Count,
                SeatsSkipped = skipped
            });
        }

        [HttpDelete("event/{eventId}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> DeleteSeats([FromRoute] Guid eventId, [FromBody] DeleteSeatsRequest request)
        {
            if (request.SeatIds == null || request.SeatIds.Count == 0)
            {
                return BadRequest("Danh sách ghế cần xóa không được để trống.");
            }

            var seats = await _db.Seats
                .Where(s => s.EventId == eventId && request.SeatIds.Contains(s.Id))
                .Include(s => s.Event)
                .ToListAsync();

            if (seats.Count != request.SeatIds.Count)
            {
                return BadRequest("Một số ghế không tồn tại cho sự kiện này.");
            }

            // Kiểm tra ghế đã bán hoặc đang được giữ
            var soldSeats = seats.Where(s => s.Status == SeatStatus.Sold).ToList();
            if (soldSeats.Any())
            {
                return BadRequest($"Không thể xóa {soldSeats.Count} ghế đã được bán.");
            }

            var now = DateTimeOffset.UtcNow;
            var activeHolds = await _db.SeatHolds
                .Where(h => request.SeatIds.Contains(h.SeatId) && h.ExpiresAt > now && h.OrderId == null)
                .ToListAsync();

            if (activeHolds.Any())
            {
                return BadRequest($"Không thể xóa {activeHolds.Count} ghế đang được giữ.");
            }

            // Xóa seat holds liên quan (nếu có)
            var allHolds = await _db.SeatHolds
                .Where(h => request.SeatIds.Contains(h.SeatId))
                .ToListAsync();
            if (allHolds.Any())
            {
                _db.SeatHolds.RemoveRange(allHolds);
            }

            // Xóa ghế
            _db.Seats.RemoveRange(seats);
            await _db.SaveChangesAsync();

            // Broadcast cập nhật
            await _hub.Clients.Group($"event_{eventId}_seats").SendAsync("SeatsUpdated", new
            {
                eventId,
                seatIds = request.SeatIds,
                status = -1, // -1 means deleted
                deleted = true
            });

            return Ok(new { message = $"Đã xóa {seats.Count} ghế thành công." });
        }

        [HttpDelete("event/{eventId}/section/{section}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> DeleteSeatsBySection([FromRoute] Guid eventId, [FromRoute] string section)
        {
            var seats = await _db.Seats
                .Where(s => s.EventId == eventId && s.Section == section)
                .ToListAsync();

            if (!seats.Any())
            {
                return NotFound("Không tìm thấy ghế nào trong section này.");
            }

            // Kiểm tra ghế đã bán hoặc đang được giữ
            var soldSeats = seats.Where(s => s.Status == SeatStatus.Sold).ToList();
            if (soldSeats.Any())
            {
                return BadRequest($"Không thể xóa section vì có {soldSeats.Count} ghế đã được bán.");
            }

            var now = DateTimeOffset.UtcNow;
            var seatIds = seats.Select(s => s.Id).ToList();
            var activeHolds = await _db.SeatHolds
                .Where(h => seatIds.Contains(h.SeatId) && h.ExpiresAt > now && h.OrderId == null)
                .ToListAsync();

            if (activeHolds.Any())
            {
                return BadRequest($"Không thể xóa section vì có {activeHolds.Count} ghế đang được giữ.");
            }

            // Xóa seat holds liên quan
            var allHolds = await _db.SeatHolds
                .Where(h => seatIds.Contains(h.SeatId))
                .ToListAsync();
            if (allHolds.Any())
            {
                _db.SeatHolds.RemoveRange(allHolds);
            }

            // Xóa ghế
            _db.Seats.RemoveRange(seats);
            await _db.SaveChangesAsync();

            // Broadcast cập nhật
            await _hub.Clients.Group($"event_{eventId}_seats").SendAsync("SeatsUpdated", new
            {
                eventId,
                seatIds,
                status = -1,
                deleted = true
            });

            return Ok(new { message = $"Đã xóa {seats.Count} ghế trong section '{section}' thành công." });
        }
    }
}

