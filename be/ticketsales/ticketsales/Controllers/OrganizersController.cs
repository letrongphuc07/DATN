using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ticketsales.Data;
using ticketsales.DTOs;
using ticketsales.Models;

namespace ticketsales.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class OrganizersController : ControllerBase
    {
        private readonly ApplicationDbContext _db;
        private readonly UserManager<ApplicationUser> _userManager;

        public OrganizersController(ApplicationDbContext db, UserManager<ApplicationUser> userManager)
        {
            _db = db;
            _userManager = userManager;
        }

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetAll([FromQuery] string? search)
        {
            var query = _db.Organizers
                .AsNoTracking()
                .Include(o => o.OwnerUser)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                search = search.Trim();
                query = query.Where(o => EF.Functions.Like(o.Name, $"%{search}%"));
            }

            var entities = await query
                .OrderBy(o => o.Name)
                .ToListAsync();

            var items = entities.Select(o => ToResponse(o)).ToList();

            return Ok(items);
        }

        [HttpGet("{id:guid}")]
        [AllowAnonymous]
        public async Task<IActionResult> GetById(Guid id)
        {
            var entity = await _db.Organizers
                .AsNoTracking()
                .Include(o => o.OwnerUser)
                .SingleOrDefaultAsync(o => o.Id == id);

            return entity == null ? NotFound() : Ok(ToResponse(entity));
        }

        [HttpPost]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Create([FromBody] OrganizerCreateRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Name))
                return BadRequest(new { message = "Name is required" });

            if (!string.IsNullOrWhiteSpace(request.OwnerUserId))
            {
                var owner = await _userManager.FindByIdAsync(request.OwnerUserId);
                if (owner == null)
                    return BadRequest(new { message = "Owner user not found" });
            }

            var entity = new Organizer
            {
                Id = Guid.NewGuid(),
                Name = request.Name,
                ContactEmail = request.ContactEmail,
                ContactPhone = request.ContactPhone,
                Website = request.Website,
                Description = request.Description,
                OwnerUserId = request.OwnerUserId
            };

            _db.Organizers.Add(entity);
            await _db.SaveChangesAsync();

            // Reload with OwnerUser for response
            var created = await _db.Organizers
                .AsNoTracking()
                .Include(o => o.OwnerUser)
                .SingleAsync(o => o.Id == entity.Id);

            return CreatedAtAction(nameof(GetById), new { id = entity.Id }, ToResponse(created));
        }

        [HttpPut("{id:guid}")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Update(Guid id, [FromBody] OrganizerUpdateRequest request)
        {
            var entity = await _db.Organizers.FindAsync(id);
            if (entity == null) return NotFound();

            if (!string.IsNullOrWhiteSpace(request.OwnerUserId))
            {
                var owner = await _userManager.FindByIdAsync(request.OwnerUserId);
                if (owner == null)
                    return BadRequest(new { message = "Owner user not found" });
            }

            entity.Name = request.Name;
            entity.ContactEmail = request.ContactEmail;
            entity.ContactPhone = request.ContactPhone;
            entity.Website = request.Website;
            entity.Description = request.Description;
            entity.OwnerUserId = request.OwnerUserId;

            await _db.SaveChangesAsync();

            // Reload with OwnerUser for response
            var updated = await _db.Organizers
                .AsNoTracking()
                .Include(o => o.OwnerUser)
                .SingleAsync(o => o.Id == id);

            return Ok(ToResponse(updated));
        }

        [HttpDelete("{id:guid}")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Delete(Guid id)
        {
            var entity = await _db.Organizers.FindAsync(id);
            if (entity == null) return NotFound();

            var hasEvents = await _db.Events.AnyAsync(e => e.OrganizerId == id);
            if (hasEvents)
                return BadRequest(new { message = "Cannot delete organizer with linked events" });

            _db.Organizers.Remove(entity);
            await _db.SaveChangesAsync();
            return NoContent();
        }

        private OrganizerResponse ToResponse(Organizer o)
        {
            return new OrganizerResponse
            {
                Id = o.Id,
                Name = o.Name,
                ContactEmail = o.ContactEmail,
                ContactPhone = o.ContactPhone,
                Website = o.Website,
                Description = o.Description,
                OwnerUserId = o.OwnerUserId,
                OwnerUserEmail = o.OwnerUser?.Email
            };
        }
    }
}
