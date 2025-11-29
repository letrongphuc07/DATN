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
    public class VenuesController : ControllerBase
    {
        private readonly ApplicationDbContext _db;

        public VenuesController(ApplicationDbContext db)
        {
            _db = db;
        }

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetAll([FromQuery] string? search)
        {
            var query = _db.Venues.AsNoTracking().AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                search = search.Trim();
                query = query.Where(v => EF.Functions.Like(v.Name, $"%{search}%") || (v.City != null && EF.Functions.Like(v.City, $"%{search}%")));
            }

            var items = await query
                .OrderBy(v => v.Name)
                .Select(v => ToResponse(v))
                .ToListAsync();

            return Ok(items);
        }

        [HttpGet("{id:guid}")]
        [AllowAnonymous]
        public async Task<IActionResult> GetById(Guid id)
        {
            var entity = await _db.Venues.FindAsync(id);
            return entity == null ? NotFound() : Ok(ToResponse(entity));
        }

        [HttpPost]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Create([FromBody] VenueCreateRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Name))
                return BadRequest(new { message = "Name is required" });

            var entity = new Venue
            {
                Id = Guid.NewGuid(),
                Name = request.Name,
                AddressLine1 = request.AddressLine1,
                AddressLine2 = request.AddressLine2,
                Ward = request.Ward,
                District = request.District,
                City = request.City,
                Province = request.Province,
                Country = request.Country,
                PostalCode = request.PostalCode,
                Capacity = request.Capacity,
                MapUrl = request.MapUrl
            };

            _db.Venues.Add(entity);
            await _db.SaveChangesAsync();

            return CreatedAtAction(nameof(GetById), new { id = entity.Id }, ToResponse(entity));
        }

        [HttpPut("{id:guid}")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Update(Guid id, [FromBody] VenueUpdateRequest request)
        {
            var entity = await _db.Venues.FindAsync(id);
            if (entity == null) return NotFound();

            entity.Name = request.Name;
            entity.AddressLine1 = request.AddressLine1;
            entity.AddressLine2 = request.AddressLine2;
            entity.Ward = request.Ward;
            entity.District = request.District;
            entity.City = request.City;
            entity.Province = request.Province;
            entity.Country = request.Country;
            entity.PostalCode = request.PostalCode;
            entity.Capacity = request.Capacity;
            entity.MapUrl = request.MapUrl;

            await _db.SaveChangesAsync();

            return Ok(ToResponse(entity));
        }

        [HttpDelete("{id:guid}")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Delete(Guid id)
        {
            var entity = await _db.Venues.FindAsync(id);
            if (entity == null) return NotFound();

            var hasEvents = await _db.Events.AnyAsync(e => e.VenueId == id);
            if (hasEvents)
                return BadRequest(new { message = "Cannot delete venue with linked events" });

            _db.Venues.Remove(entity);
            await _db.SaveChangesAsync();
            return NoContent();
        }

        private static VenueResponse ToResponse(Venue v) => new VenueResponse
        {
            Id = v.Id,
            Name = v.Name,
            AddressLine1 = v.AddressLine1,
            AddressLine2 = v.AddressLine2,
            Ward = v.Ward,
            District = v.District,
            City = v.City,
            Province = v.Province,
            Country = v.Country,
            PostalCode = v.PostalCode,
            Capacity = v.Capacity,
            MapUrl = v.MapUrl
        };
    }
}
