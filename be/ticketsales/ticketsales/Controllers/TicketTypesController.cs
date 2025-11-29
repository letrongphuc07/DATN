using System;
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
    [Route("api/events/{eventId:guid}/[controller]")]
    public class TicketTypesController : ControllerBase
    {
        private readonly ApplicationDbContext _db;

        public TicketTypesController(ApplicationDbContext db)
        {
            _db = db;
        }

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetAll(Guid eventId, [FromQuery] bool includeInactive = false)
        {
            if (!await _db.Events.AsNoTracking().AnyAsync(e => e.Id == eventId))
            {
                return NotFound(new { message = "Event not found" });
            }

            var query = _db.TicketTypes
                .AsNoTracking()
                .Where(tt => tt.EventId == eventId);

            if (!includeInactive)
            {
                query = query.Where(tt => tt.IsActive);
            }

            var items = await query
                .OrderBy(tt => tt.Price)
                .Select(tt => ToResponse(tt))
                .ToListAsync();

            return Ok(items);
        }

        [HttpGet("{ticketTypeId:guid}")]
        [AllowAnonymous]
        public async Task<IActionResult> GetById(Guid eventId, Guid ticketTypeId)
        {
            var entity = await _db.TicketTypes
                .AsNoTracking()
                .SingleOrDefaultAsync(tt => tt.EventId == eventId && tt.Id == ticketTypeId);

            return entity == null ? NotFound() : Ok(ToResponse(entity));
        }

        [HttpPost]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Create(Guid eventId, [FromBody] TicketTypeCreateRequest request)
        {
            var evt = await _db.Events.FindAsync(eventId);
            if (evt == null) return NotFound(new { message = "Event not found" });

            var validation = ValidateRequest(request);
            if (validation != null) return validation;

            var entity = new TicketType
            {
                Id = Guid.NewGuid(),
                EventId = eventId,
                Name = request.Name,
                Description = request.Description,
                Price = request.Price,
                QuantityTotal = request.QuantityTotal,
                QuantitySold = 0,
                SalesStart = request.SalesStart,
                SalesEnd = request.SalesEnd,
                IsActive = request.IsActive
            };

            _db.TicketTypes.Add(entity);
            await _db.SaveChangesAsync();

            return CreatedAtAction(nameof(GetById), new { eventId, ticketTypeId = entity.Id }, ToResponse(entity));
        }

        [HttpPut("{ticketTypeId:guid}")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Update(Guid eventId, Guid ticketTypeId, [FromBody] TicketTypeUpdateRequest request)
        {
            var entity = await _db.TicketTypes.SingleOrDefaultAsync(tt => tt.EventId == eventId && tt.Id == ticketTypeId);
            if (entity == null) return NotFound();

            var validation = ValidateRequest(request, entity.QuantitySold);
            if (validation != null) return validation;

            // Kiểm tra số ghế hiện có nếu giảm số lượng vé
            if (request.QuantityTotal < entity.QuantityTotal)
            {
                var seatCount = await _db.Seats
                    .CountAsync(s => s.EventId == eventId && s.TicketTypeId == ticketTypeId);
                
                if (seatCount > request.QuantityTotal)
                {
                    return BadRequest(new { 
                        message = $"Không thể giảm số lượng vé xuống {request.QuantityTotal} vì hiện có {seatCount} ghế. Vui lòng xóa bớt ghế trước." 
                    });
                }
            }

            entity.Name = request.Name;
            entity.Description = request.Description;
            entity.Price = request.Price;
            entity.QuantityTotal = request.QuantityTotal;
            entity.SalesStart = request.SalesStart;
            entity.SalesEnd = request.SalesEnd;
            entity.IsActive = request.IsActive;

            await _db.SaveChangesAsync();

            return Ok(ToResponse(entity));
        }

        [HttpDelete("{ticketTypeId:guid}")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Delete(Guid eventId, Guid ticketTypeId)
        {
            var entity = await _db.TicketTypes.SingleOrDefaultAsync(tt => tt.EventId == eventId && tt.Id == ticketTypeId);
            if (entity == null) return NotFound();

            var hasOrderItems = await _db.OrderItems.AnyAsync(oi => oi.TicketTypeId == ticketTypeId);
            if (hasOrderItems)
            {
                return BadRequest(new { message = "Cannot delete ticket type with existing orders" });
            }

            _db.TicketTypes.Remove(entity);
            await _db.SaveChangesAsync();
            return NoContent();
        }

        private static IActionResult? ValidateRequest(TicketTypeCreateRequest request, int existingSold = 0)
        {
            if (string.IsNullOrWhiteSpace(request.Name))
            {
                return new BadRequestObjectResult(new { message = "Name is required" });
            }

            if (request.Price < 0)
            {
                return new BadRequestObjectResult(new { message = "Price must be non-negative" });
            }

            if (request.QuantityTotal < existingSold)
            {
                return new BadRequestObjectResult(new { message = "QuantityTotal cannot be less than QuantitySold" });
            }

            if (request.SalesEnd.HasValue && request.SalesStart.HasValue && request.SalesEnd <= request.SalesStart)
            {
                return new BadRequestObjectResult(new { message = "SalesEnd must be greater than SalesStart" });
            }

            return null;
        }

        private static TicketTypeResponse ToResponse(TicketType tt) => new TicketTypeResponse
        {
            Id = tt.Id,
            EventId = tt.EventId,
            Name = tt.Name,
            Description = tt.Description,
            Price = tt.Price,
            QuantityTotal = tt.QuantityTotal,
            QuantitySold = tt.QuantitySold,
            SalesStart = tt.SalesStart,
            SalesEnd = tt.SalesEnd,
            IsActive = tt.IsActive
        };
    }
}


