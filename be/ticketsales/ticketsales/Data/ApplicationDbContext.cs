using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using ticketsales.Models;

namespace ticketsales.Data
{
    public class ApplicationDbContext : IdentityDbContext<ApplicationUser>
    {
        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options)
        {
        }

        public DbSet<Event> Events { get; set; }
        public DbSet<Venue> Venues { get; set; }
        public DbSet<Category> Categories { get; set; }
        public DbSet<Organizer> Organizers { get; set; }
        public DbSet<TicketType> TicketTypes { get; set; }
        public DbSet<Order> Orders { get; set; }
        public DbSet<OrderItem> OrderItems { get; set; }
        public DbSet<OrderSeat> OrderSeats { get; set; }
        public DbSet<Attendee> Attendees { get; set; }
        public DbSet<DiscountCode> DiscountCodes { get; set; }
        public DbSet<Payment> Payments { get; set; }
        public DbSet<CheckInLog> CheckInLogs { get; set; }
        public DbSet<Seat> Seats { get; set; }
        public DbSet<SeatHold> SeatHolds { get; set; }

        protected override void OnModelCreating(ModelBuilder builder)
        {
            base.OnModelCreating(builder);

            builder.Entity<Event>()
                .HasOne(e => e.Venue)
                .WithMany(v => v.Events)
                .HasForeignKey(e => e.VenueId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<Event>()
                .HasOne(e => e.Organizer)
                .WithMany(o => o.Events)
                .HasForeignKey(e => e.OrganizerId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<Event>()
                .HasOne(e => e.Category)
                .WithMany(c => c.Events)
                .HasForeignKey(e => e.CategoryId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.Entity<TicketType>()
                .HasOne(tt => tt.Event)
                .WithMany(e => e.TicketTypes)
                .HasForeignKey(tt => tt.EventId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.Entity<Organizer>()
                .HasOne(o => o.OwnerUser)
                .WithMany()
                .HasForeignKey(o => o.OwnerUserId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.Entity<Order>()
                .HasOne(o => o.BuyerUser)
                .WithMany()
                .HasForeignKey(o => o.BuyerUserId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<Order>()
                .HasOne(o => o.DiscountCode)
                .WithMany()
                .HasForeignKey(o => o.DiscountCodeId)
                .OnDelete(DeleteBehavior.SetNull);

            builder.Entity<OrderItem>()
                .HasOne(oi => oi.Order)
                .WithMany(o => o.Items)
                .HasForeignKey(oi => oi.OrderId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.Entity<OrderItem>()
                .HasOne(oi => oi.TicketType)
                .WithMany()
                .HasForeignKey(oi => oi.TicketTypeId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.Entity<Attendee>()
                .HasOne(a => a.OrderItem)
                .WithMany(oi => oi.Attendees)
                .HasForeignKey(a => a.OrderItemId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.Entity<DiscountCode>()
                .HasIndex(dc => dc.Code)
                .IsUnique();

            builder.Entity<CheckInLog>()
                .HasOne(c => c.Attendee)
                .WithMany()
                .HasForeignKey(c => c.AttendeeId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.Entity<CheckInLog>()
                .HasOne(c => c.StaffUser)
                .WithMany()
                .HasForeignKey(c => c.StaffUserId)
                .OnDelete(DeleteBehavior.SetNull);

            // Seats
            builder.Entity<Seat>()
                .HasIndex(s => new { s.EventId, s.Row, s.Col })
                .IsUnique();

            builder.Entity<Seat>()
                .HasOne(s => s.Event)
                .WithMany()
                .HasForeignKey(s => s.EventId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.Entity<Seat>()
                .HasOne(s => s.TicketType)
                .WithMany()
                .HasForeignKey(s => s.TicketTypeId)
                .OnDelete(DeleteBehavior.Restrict);

            // SeatHolds
            builder.Entity<SeatHold>()
                .HasOne(sh => sh.Seat)
                .WithMany()
                .HasForeignKey(sh => sh.SeatId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.Entity<SeatHold>()
                .HasOne<ApplicationUser>(sh => sh.User)
                .WithMany()
                .HasForeignKey(sh => sh.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.Entity<OrderSeat>()
                .HasIndex(os => os.SeatId)
                .IsUnique();

            builder.Entity<OrderSeat>()
                .HasOne(os => os.Order)
                .WithMany(o => o.OrderSeats)
                .HasForeignKey(os => os.OrderId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.Entity<OrderSeat>()
                .HasOne(os => os.Seat)
                .WithMany()
                .HasForeignKey(os => os.SeatId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}
