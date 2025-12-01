using System.Text;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MimeKit;
using ticketsales.Data;
using ticketsales.Models;

namespace ticketsales.Services
{
    public class EmailService : IEmailService
    {
        private readonly IConfiguration _configuration;
        private readonly ILogger<EmailService> _logger;
        private readonly IServiceScopeFactory _serviceScopeFactory;

        public EmailService(
            IConfiguration configuration,
            ILogger<EmailService> logger,
            IServiceScopeFactory serviceScopeFactory)
        {
            _configuration = configuration;
            _logger = logger;
            _serviceScopeFactory = serviceScopeFactory;
        }

        public async Task SendOrderCreatedEmailAsync(Order order, CancellationToken cancellationToken = default)
        {
            try
            {
                using var scope = _serviceScopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

                var orderWithDetails = await db.Orders
                    .AsNoTracking()
                    .Include(o => o.BuyerUser)
                    .Include(o => o.Items)
                        .ThenInclude(oi => oi.TicketType)
                            .ThenInclude(tt => tt.Event)
                    .Include(o => o.Items)
                        .ThenInclude(oi => oi.Attendees)
                    .Include(o => o.DiscountCode)
                    .SingleOrDefaultAsync(o => o.Id == order.Id, cancellationToken);

                if (orderWithDetails?.BuyerUser == null || string.IsNullOrWhiteSpace(orderWithDetails.BuyerUser.Email))
                {
                    _logger.LogWarning("Cannot send email: Order {OrderId} has no buyer email", order.Id);
                    return;
                }

                var eventName = orderWithDetails.Items.FirstOrDefault()?.TicketType?.Event?.Name ?? "Sự kiện";
                var totalAmount = orderWithDetails.TotalAmount;
                var orderId = orderWithDetails.Id.ToString("N")[..8].ToUpperInvariant();

                var message = new MimeMessage();
                message.From.Add(new MailboxAddress("Ticket Sales", _configuration["Email:FromAddress"]));
                message.To.Add(new MailboxAddress(orderWithDetails.BuyerUser.Email, orderWithDetails.BuyerUser.Email));
                message.Subject = $"Đặt vé thành công - {eventName}";

                var bodyBuilder = new BodyBuilder
                {
                    HtmlBody = $@"
                        <!DOCTYPE html>
                        <html>
                        <head>
                            <meta charset='utf-8'>
                            <style>
                                body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
                                .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
                                .header {{ background-color: #0d6efd; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }}
                                .content {{ background-color: #f8f9fa; padding: 20px; border: 1px solid #dee2e6; }}
                                .order-info {{ background-color: white; padding: 15px; margin: 15px 0; border-radius: 5px; }}
                                .order-id {{ font-size: 18px; font-weight: bold; color: #0d6efd; }}
                                .amount {{ font-size: 24px; font-weight: bold; color: #198754; margin: 10px 0; }}
                                .footer {{ text-align: center; padding: 20px; color: #6c757d; font-size: 12px; }}
                                .button {{ display: inline-block; padding: 10px 20px; background-color: #0d6efd; color: white; text-decoration: none; border-radius: 5px; margin: 10px 0; }}
                                table {{ width: 100%; border-collapse: collapse; margin: 15px 0; }}
                                th, td {{ padding: 10px; text-align: left; border-bottom: 1px solid #dee2e6; }}
                                th {{ background-color: #f8f9fa; }}
                            </style>
                        </head>
                        <body>
                            <div class='container'>
                                <div class='header'>
                                    <h1>Đặt vé thành công!</h1>
                                </div>
                                <div class='content'>
                                    <p>Xin chào <strong>{orderWithDetails.BuyerUser.Email}</strong>,</p>
                                    <p>Cảm ơn bạn đã đặt vé cho sự kiện <strong>{eventName}</strong>.</p>
            
                                    <div class='order-info'>
                                        <div class='order-id'>Mã đơn hàng: {orderId}</div>
                                        <div class='amount'>{FormatCurrency(totalAmount)}</div>
                                        <p>Thời gian đặt: {orderWithDetails.CreatedAt.ToLocalTime():dd/MM/yyyy HH:mm}</p>
                                        <p>Trạng thái: <strong>Chờ thanh toán</strong></p>
                                    </div>

                                    <h3>Chi tiết đơn hàng:</h3>
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Loại vé</th>
                                                <th>Số lượng</th>
                                                <th>Đơn giá</th>
                                                <th>Thành tiền</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {string.Join("", orderWithDetails.Items.Select(item => $@"
                                            <tr>
                                                <td>{item.TicketType?.Name ?? "N/A"}</td>
                                                <td>{item.Quantity}</td>
                                                <td>{FormatCurrency(item.UnitPrice)}</td>
                                                <td>{FormatCurrency(item.Subtotal)}</td>
                                            </tr>"))}
                                        </tbody>
                                    </table>

                                    {(orderWithDetails.DiscountCode != null ? $@"
                                    <p><strong>Mã giảm giá:</strong> {orderWithDetails.DiscountCode.Code}</p>" : "")}

                                    <p><strong>Lưu ý:</strong> Vui lòng thanh toán trong vòng 5 phút để giữ chỗ. Sau 5 phút, đơn hàng sẽ tự động hủy.</p>
                                </div>
                                <div class='footer'>
                                    <p>Đây là email tự động, vui lòng không trả lời email này.</p>
                                    <p>&copy; {DateTime.Now.Year} Ticket Sales System</p>
                                </div>
                            </div>
                        </body>
                        </html>"
                };

                message.Body = bodyBuilder.ToMessageBody();
                await SendEmailAsync(message, cancellationToken);
                _logger.LogInformation("Order created email sent to {Email} for order {OrderId}", orderWithDetails.BuyerUser.Email, order.Id);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send order created email for order {OrderId}", order.Id);
            }
        }

        public async Task SendPaymentConfirmedByUserEmailAsync(Order order, CancellationToken cancellationToken = default)
        {
            try
            {
                using var scope = _serviceScopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

                var orderWithDetails = await db.Orders
                    .AsNoTracking()
                    .Include(o => o.BuyerUser)
                    .Include(o => o.Items)
                        .ThenInclude(oi => oi.TicketType)
                            .ThenInclude(tt => tt.Event)
                    .Include(o => o.Items)
                        .ThenInclude(oi => oi.Attendees)
                    .Include(o => o.DiscountCode)
                    .SingleOrDefaultAsync(o => o.Id == order.Id, cancellationToken);

                if (orderWithDetails?.BuyerUser == null || string.IsNullOrWhiteSpace(orderWithDetails.BuyerUser.Email))
                {
                    _logger.LogWarning("Cannot send email: Order {OrderId} has no buyer email", order.Id);
                    return;
                }

                var eventName = orderWithDetails.Items.FirstOrDefault()?.TicketType?.Event?.Name ?? "Sự kiện";
                var totalAmount = orderWithDetails.TotalAmount;
                var orderId = orderWithDetails.Id.ToString("N")[..8].ToUpperInvariant();

                var message = new MimeMessage();
                message.From.Add(new MailboxAddress("Ticket Sales", _configuration["Email:FromAddress"]));
                message.To.Add(new MailboxAddress(orderWithDetails.BuyerUser.Email, orderWithDetails.BuyerUser.Email));
                message.Subject = $"Xác nhận thanh toán - {eventName}";

                var bodyBuilder = new BodyBuilder
                {
                    HtmlBody = $@"
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta charset='utf-8'>
                        <style>
                            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
                            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
                            .header {{ background-color: #ffc107; color: #000; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }}
                            .content {{ background-color: #f8f9fa; padding: 20px; border: 1px solid #dee2e6; }}
                            .order-info {{ background-color: white; padding: 15px; margin: 15px 0; border-radius: 5px; }}
                            .order-id {{ font-size: 18px; font-weight: bold; color: #0d6efd; }}
                            .amount {{ font-size: 24px; font-weight: bold; color: #198754; margin: 10px 0; }}
                            .footer {{ text-align: center; padding: 20px; color: #6c757d; font-size: 12px; }}
                            table {{ width: 100%; border-collapse: collapse; margin: 15px 0; }}
                            th, td {{ padding: 10px; text-align: left; border-bottom: 1px solid #dee2e6; }}
                            th {{ background-color: #f8f9fa; }}
                        </style>
                    </head>
                    <body>
                        <div class='container'>
                            <div class='header'>
                                <h1>Xác nhận thanh toán thành công!</h1>
                            </div>
                            <div class='content'>
                                <p>Xin chào <strong>{orderWithDetails.BuyerUser.Email}</strong>,</p>
                                <p>Chúng tôi đã nhận được xác nhận thanh toán của bạn cho đơn hàng <strong>{orderId}</strong>.</p>
            
                                <div class='order-info'>
                                    <div class='order-id'>Mã đơn hàng: {orderId}</div>
                                    <div class='amount'>{FormatCurrency(totalAmount)}</div>
                                    <p>Sự kiện: <strong>{eventName}</strong></p>
                                    <p>Thời gian xác nhận: {orderWithDetails.UserPaymentConfirmedAt?.ToLocalTime():dd/MM/yyyy HH:mm}</p>
                                    <p>Trạng thái: <strong>Đang chờ admin xác nhận</strong></p>
                                </div>

                                <p>Đơn hàng của bạn đang được xử lý. Chúng tôi sẽ gửi email xác nhận cuối cùng sau khi admin xác nhận thanh toán.</p>
                            </div>
                            <div class='footer'>
                                <p>Đây là email tự động, vui lòng không trả lời email này.</p>
                                <p>&copy; {DateTime.Now.Year} Ticket Sales System</p>
                            </div>
                        </div>
                    </body>
                    </html>"
                };

                message.Body = bodyBuilder.ToMessageBody();
                await SendEmailAsync(message, cancellationToken);
                _logger.LogInformation("Payment confirmed by user email sent to {Email} for order {OrderId}", orderWithDetails.BuyerUser.Email, order.Id);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send payment confirmed by user email for order {OrderId}", order.Id);
            }
        }

        public async Task SendPaymentConfirmedByAdminEmailAsync(Order order, CancellationToken cancellationToken = default)
        {
            try
            {
                using var scope = _serviceScopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

                var orderWithDetails = await db.Orders
                    .AsNoTracking()
                    .Include(o => o.BuyerUser)
                    .Include(o => o.Items)
                        .ThenInclude(oi => oi.TicketType)
                            .ThenInclude(tt => tt.Event)
                                .ThenInclude(e => e.Venue)
                    .Include(o => o.Items)
                        .ThenInclude(oi => oi.Attendees)
                    .Include(o => o.DiscountCode)
                    .Include(o => o.Payments)
                    .SingleOrDefaultAsync(o => o.Id == order.Id, cancellationToken);

                if (orderWithDetails?.BuyerUser == null || string.IsNullOrWhiteSpace(orderWithDetails.BuyerUser.Email))
                {
                    _logger.LogWarning("Cannot send email: Order {OrderId} has no buyer email", order.Id);
                    return;
                }

                var eventName = orderWithDetails.Items.FirstOrDefault()?.TicketType?.Event?.Name ?? "Sự kiện";
                var eventEntity = orderWithDetails.Items.FirstOrDefault()?.TicketType?.Event;
                var venueName = eventEntity?.Venue?.Name ?? "Địa điểm";
                var eventStartTime = eventEntity?.StartTime ?? DateTimeOffset.UtcNow;
                var totalAmount = orderWithDetails.TotalAmount;
                var orderId = orderWithDetails.Id.ToString("N")[..8].ToUpperInvariant();
                var payment = orderWithDetails.Payments.FirstOrDefault(p => p.Status == PaymentStatus.Paid);

                var message = new MimeMessage();
                message.From.Add(new MailboxAddress("Ticket Sales", _configuration["Email:FromAddress"]));
                message.To.Add(new MailboxAddress(orderWithDetails.BuyerUser.Email, orderWithDetails.BuyerUser.Email));
                message.Subject = $"Thanh toán thành công - {eventName}";

                var bodyBuilder = new BodyBuilder
                {
                    HtmlBody = $@"
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta charset='utf-8'>
                        <style>
                            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
                            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
                            .header {{ background-color: #198754; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }}
                            .content {{ background-color: #f8f9fa; padding: 20px; border: 1px solid #dee2e6; }}
                            .order-info {{ background-color: white; padding: 15px; margin: 15px 0; border-radius: 5px; }}
                            .order-id {{ font-size: 18px; font-weight: bold; color: #0d6efd; }}
                            .amount {{ font-size: 24px; font-weight: bold; color: #198754; margin: 10px 0; }}
                            .success-badge {{ display: inline-block; padding: 5px 15px; background-color: #198754; color: white; border-radius: 20px; font-weight: bold; }}
                            .footer {{ text-align: center; padding: 20px; color: #6c757d; font-size: 12px; }}
                            table {{ width: 100%; border-collapse: collapse; margin: 15px 0; }}
                            th, td {{ padding: 10px; text-align: left; border-bottom: 1px solid #dee2e6; }}
                            th {{ background-color: #f8f9fa; }}
                            .ticket-code {{ font-family: monospace; background-color: #f8f9fa; padding: 5px 10px; border-radius: 3px; }}
                        </style>
                    </head>
                    <body>
                        <div class='container'>
                            <div class='header'>
                                <h1>Thanh toán thành công!</h1>
                            </div>
                            <div class='content'>
                                <p>Xin chào <strong>{orderWithDetails.BuyerUser.Email}</strong>,</p>
                                <p>Đơn hàng của bạn đã được xác nhận thanh toán thành công!</p>
            
                                <div class='order-info'>
                                    <div class='order-id'>Mã đơn hàng: {orderId}</div>
                                    <div class='amount'>{FormatCurrency(totalAmount)}</div>
                                    <p><span class='success-badge'> Đã thanh toán</span></p>
                                    {(payment != null ? $@"
                                    <p>Phương thức: {payment.Provider}</p>
                                    {(string.IsNullOrWhiteSpace(payment.TransactionId) ? "" : $@"<p>Mã giao dịch: {payment.TransactionId}</p>")}
                                    <p>Thời gian thanh toán: {payment.PaidAt?.ToLocalTime():dd/MM/yyyy HH:mm}</p>" : "")}
                                </div>

                                <h3>Thông tin sự kiện:</h3>
                                <div class='order-info'>
                                    <p><strong>{eventName}</strong></p>
                                    <p>Địa điểm: {venueName}</p>
                                    <p>Thời gian: {eventStartTime.ToLocalTime():dd/MM/yyyy HH:mm}</p>
                                </div>

                                <h3>Chi tiết vé:</h3>
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Loại vé</th>
                                            <th>Số lượng</th>
                                            <th>Mã vé</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {string.Join("", orderWithDetails.Items.SelectMany(item => 
                                            item.Attendees.Select((attendee, idx) => $@"
                                        <tr>
                                            <td>{item.TicketType?.Name ?? "N/A"}</td>
                                            <td>{idx + 1}/{item.Quantity}</td>
                                            <td><span class='ticket-code'>{attendee.TicketCode}</span></td>
                                        </tr>")))}
                                    </tbody>
                                </table>

                                <p><strong>Lưu ý:</strong> Vui lòng mang mã vé này khi tham gia sự kiện để check-in.</p>
                            </div>
                            <div class='footer'>
                                <p>Đây là email tự động, vui lòng không trả lời email này.</p>
                                <p>&copy; {DateTime.Now.Year} Ticket Sales System</p>
                            </div>
                        </div>
                    </body>
                    </html>"
                };

                message.Body = bodyBuilder.ToMessageBody();
                await SendEmailAsync(message, cancellationToken);
                _logger.LogInformation("Payment confirmed by admin email sent to {Email} for order {OrderId}", orderWithDetails.BuyerUser.Email, order.Id);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send payment confirmed by admin email for order {OrderId}", order.Id);
            }
        }

        private async Task SendEmailAsync(MimeMessage message, CancellationToken cancellationToken)
        {
            using var client = new SmtpClient();
            try
            {
                var smtpHost = _configuration["Email:SmtpHost"] ?? "smtp.gmail.com";
                var smtpPort = int.Parse(_configuration["Email:SmtpPort"] ?? "587");
                var smtpUser = _configuration["Email:SmtpUser"];
                var smtpPassword = _configuration["Email:SmtpPassword"];

                if (string.IsNullOrWhiteSpace(smtpUser) || string.IsNullOrWhiteSpace(smtpPassword))
                {
                    _logger.LogError("Email configuration is missing. Cannot send email.");
                    return;
                }

                await client.ConnectAsync(smtpHost, smtpPort, SecureSocketOptions.StartTls, cancellationToken);
                await client.AuthenticateAsync(smtpUser, smtpPassword, cancellationToken);
                await client.SendAsync(message, cancellationToken);
                await client.DisconnectAsync(true, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send email");
                throw;
            }
        }

        private static string FormatCurrency(decimal amount)
        {
            return $"{amount:N0} ₫";
        }
    }
}

