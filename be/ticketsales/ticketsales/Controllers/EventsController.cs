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
    [Route("api/[controller]")]
    public class EventsController : ControllerBase
    {
        private readonly ApplicationDbContext _db;

        public EventsController(ApplicationDbContext db)
        {
            _db = db;
        }

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetAll([FromQuery] string? search, [FromQuery] Guid? categoryId,
            [FromQuery] Guid? venueId, [FromQuery] Guid? organizerId, [FromQuery] EventStatus? status,
            [FromQuery] int page = 1, [FromQuery] int pageSize = 12)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);

            var isAdmin = false;
            try
            {
                isAdmin = User.Identity?.IsAuthenticated == true && User.IsInRole(IdentitySeeder.AdminRole);
            }
            catch
            {
                // If role check fails, treat as non-admin
                isAdmin = false;
            }

            var query = _db.Events
                .AsNoTracking()
                .Include(e => e.Venue)
                .Include(e => e.Organizer)
                .Include(e => e.Category)
                .AsQueryable();

            // Non-admin users can only see Published events by default
            if (!isAdmin && !status.HasValue)
            {
                query = query.Where(e => e.Status == EventStatus.Published);
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                search = search.Trim();
                query = query.Where(e => EF.Functions.Like(e.Name, $"%{search}%") || (e.Description != null && EF.Functions.Like(e.Description, $"%{search}%")));
            }

            if (categoryId.HasValue)
            {
                query = query.Where(e => e.CategoryId == categoryId);
            }

            if (venueId.HasValue)
            {
                query = query.Where(e => e.VenueId == venueId);
            }

            if (organizerId.HasValue)
            {
                query = query.Where(e => e.OrganizerId == organizerId);
            }

            if (status.HasValue)
            {
                query = query.Where(e => e.Status == status);
            }

            var total = await query.CountAsync();
            var items = await query
                .OrderByDescending(e => e.StartTime)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(e => new EventListItemResponse
                {
                    Id = e.Id,
                    Name = e.Name,
                    Slug = e.Slug,
                    CoverImageUrl = e.CoverImageUrl,
                    StartTime = e.StartTime,
                    EndTime = e.EndTime,
                    VenueName = e.Venue != null ? e.Venue.Name : string.Empty,
                    OrganizerName = e.Organizer != null ? e.Organizer.Name : string.Empty,
                    CategoryName = e.Category != null ? e.Category.Name : null,
                    Status = e.Status
                })
                .ToListAsync();

            return Ok(new
            {
                items,
                pagination = new
                {
                    page,
                    pageSize,
                    total
                }
            });
        }

        [HttpGet("{id:guid}")]
        [AllowAnonymous]
        public async Task<IActionResult> GetById(Guid id)
        {
            var isAdmin = false;
            try
            {
                isAdmin = User.Identity?.IsAuthenticated == true && User.IsInRole(IdentitySeeder.AdminRole);
            }
            catch
            {
                // If role check fails, treat as non-admin
                isAdmin = false;
            }

            var entity = await _db.Events
                .AsNoTracking()
                .Include(e => e.Venue)
                .Include(e => e.Organizer)
                .Include(e => e.Category)
                .Include(e => e.TicketTypes)
                .SingleOrDefaultAsync(e => e.Id == id);

            if (entity == null) return NotFound();

            // Non-admin users can only view Published events
            if (!isAdmin && entity.Status != EventStatus.Published)
            {
                return NotFound();
            }

            var response = new EventDetailResponse
            {
                Id = entity.Id,
                Name = entity.Name,
                Slug = entity.Slug,
                Description = entity.Description,
                StartTime = entity.StartTime,
                EndTime = entity.EndTime,
                Status = entity.Status,
                CoverImageUrl = entity.CoverImageUrl,
                VenueId = entity.VenueId,
                VenueName = entity.Venue?.Name ?? string.Empty,
                VenueAddress = entity.Venue != null ? string.Join(", ", new[]
                {
                    entity.Venue.AddressLine1,
                    entity.Venue.AddressLine2,
                    entity.Venue.Ward,
                    entity.Venue.District,
                    entity.Venue.City,
                    entity.Venue.Province,
                    entity.Venue.Country,
                    entity.Venue.PostalCode
                }.Where(v => !string.IsNullOrWhiteSpace(v))) : null,
                VenueMapUrl = entity.Venue?.MapUrl,
                OrganizerId = entity.OrganizerId,
                OrganizerName = entity.Organizer?.Name ?? string.Empty,
                CategoryId = entity.CategoryId,
                CategoryName = entity.Category?.Name,
                TicketTypes = entity.TicketTypes
                    .OrderBy(tt => tt.Price)
                    .Select(tt => new TicketTypeSummary
                    {
                        Id = tt.Id,
                        Name = tt.Name,
                        Price = tt.Price,
                        QuantityTotal = tt.QuantityTotal,
                        QuantitySold = tt.QuantitySold,
                        IsActive = tt.IsActive
                    })
                    .ToArray()
            };

            return Ok(response);
        }

        [HttpPost]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Create([FromBody] EventCreateRequest request)
        {
            var validation = await ValidateReferences(request.VenueId, request.OrganizerId, request.CategoryId);
            if (validation != null) return validation;

            if (request.EndTime <= request.StartTime)
            {
                return BadRequest(new { message = "EndTime must be greater than StartTime" });
            }

            var entity = new Event
            {
                Id = Guid.NewGuid(),
                Name = request.Name,
                Slug = request.Slug,
                Description = request.Description,
                StartTime = request.StartTime,
                EndTime = request.EndTime,
                VenueId = request.VenueId,
                OrganizerId = request.OrganizerId,
                CategoryId = request.CategoryId,
                Status = request.Status,
                CoverImageUrl = request.CoverImageUrl,
                CreatedAt = DateTimeOffset.UtcNow
            };

            _db.Events.Add(entity);
            await _db.SaveChangesAsync();

            return CreatedAtAction(nameof(GetById), new { id = entity.Id }, new { entity.Id });
        }

        [HttpPut("{id:guid}")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Update(Guid id, [FromBody] EventUpdateRequest request)
        {
            var entity = await _db.Events.FindAsync(id);
            if (entity == null) return NotFound();

            var validation = await ValidateReferences(request.VenueId, request.OrganizerId, request.CategoryId);
            if (validation != null) return validation;

            if (request.EndTime <= request.StartTime)
            {
                return BadRequest(new { message = "EndTime must be greater than StartTime" });
            }

            entity.Name = request.Name;
            entity.Slug = request.Slug;
            entity.Description = request.Description;
            entity.StartTime = request.StartTime;
            entity.EndTime = request.EndTime;
            entity.VenueId = request.VenueId;
            entity.OrganizerId = request.OrganizerId;
            entity.CategoryId = request.CategoryId;
            entity.Status = request.Status;
            entity.CoverImageUrl = request.CoverImageUrl;
            entity.UpdatedAt = DateTimeOffset.UtcNow;

            await _db.SaveChangesAsync();

            return NoContent();
        }

        [HttpDelete("{id:guid}")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Delete(Guid id)
        {
            var entity = await _db.Events.FindAsync(id);
            if (entity == null) return NotFound();

            _db.Events.Remove(entity);
            await _db.SaveChangesAsync();
            return NoContent();
        }

        private async Task<IActionResult?> ValidateReferences(Guid venueId, Guid organizerId, Guid? categoryId)
        {
            if (!await _db.Venues.AnyAsync(v => v.Id == venueId))
                return BadRequest(new { message = "Venue not found" });

            if (!await _db.Organizers.AnyAsync(o => o.Id == organizerId))
                return BadRequest(new { message = "Organizer not found" });

            if (categoryId.HasValue && !await _db.Categories.AnyAsync(c => c.Id == categoryId))
                return BadRequest(new { message = "Category not found" });

            return null;
        }
    }
}
