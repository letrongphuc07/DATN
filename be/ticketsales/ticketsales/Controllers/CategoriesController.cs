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
    public class CategoriesController : ControllerBase
    {
        private readonly ApplicationDbContext _db;

        public CategoriesController(ApplicationDbContext db)
        {
            _db = db;
        }

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetAll()
        {
            var items = await _db.Categories
                .Select(c => new CategoryResponse { Id = c.Id, Name = c.Name, Description = c.Description })
                .ToListAsync();
            return Ok(items);
        }

        [HttpGet("{id:guid}")]
        [AllowAnonymous]
        public async Task<IActionResult> GetById(Guid id)
        {
            var c = await _db.Categories.FindAsync(id);
            if (c == null) return NotFound();
            return Ok(new CategoryResponse { Id = c.Id, Name = c.Name, Description = c.Description });
        }

        [HttpPost]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Create([FromBody] CategoryCreateRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Name)) return BadRequest(new { message = "Name is required" });
            var entity = new Category { Id = Guid.NewGuid(), Name = request.Name, Description = request.Description };
            _db.Categories.Add(entity);
            await _db.SaveChangesAsync();
            return CreatedAtAction(nameof(GetById), new { id = entity.Id }, new CategoryResponse { Id = entity.Id, Name = entity.Name, Description = entity.Description });
        }

        [HttpPut("{id:guid}")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Update(Guid id, [FromBody] CategoryUpdateRequest request)
        {
            var entity = await _db.Categories.FindAsync(id);
            if (entity == null) return NotFound();
            entity.Name = request.Name;
            entity.Description = request.Description;
            await _db.SaveChangesAsync();
            return Ok(new CategoryResponse { Id = entity.Id, Name = entity.Name, Description = entity.Description });
        }

        [HttpDelete("{id:guid}")]
        [Authorize(Roles = IdentitySeeder.AdminRole)]
        public async Task<IActionResult> Delete(Guid id)
        {
            var entity = await _db.Categories.FindAsync(id);
            if (entity == null) return NotFound();
            _db.Categories.Remove(entity);
            await _db.SaveChangesAsync();
            return NoContent();
        }
    }
}


