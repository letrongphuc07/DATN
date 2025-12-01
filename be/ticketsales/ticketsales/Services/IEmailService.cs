using ticketsales.Models;

namespace ticketsales.Services
{
    public interface IEmailService
    {
        Task SendOrderCreatedEmailAsync(Order order, CancellationToken cancellationToken = default);
        Task SendPaymentConfirmedByUserEmailAsync(Order order, CancellationToken cancellationToken = default);
        Task SendPaymentConfirmedByAdminEmailAsync(Order order, CancellationToken cancellationToken = default);
    }
}

