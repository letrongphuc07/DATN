import React, { useEffect, useState } from 'react';
import { Alert, Badge, Card, Col, Collapse, Row, Spinner, Table, Button } from 'react-bootstrap';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'react-toastify';
import * as signalR from '@microsoft/signalr';
import { fetchMyOrders, userConfirmPayment } from '../api/orders';
import { OrderSummary } from '../types';
import { useSignalR } from '../hooks/useSignalR';

const orderStatusLabel = (status: number) => {
  switch (status) {
    case 0:
      return { text: 'Pending', variant: 'warning' as const };
    case 1:
      return { text: 'Confirmed', variant: 'success' as const };
    case 2:
      return { text: 'Cancelled', variant: 'secondary' as const };
    case 3:
      return { text: 'Refunded', variant: 'info' as const };
    default:
      return { text: 'Unknown', variant: 'dark' as const };
  }
};

const paymentStatusLabel = (status: number) => {
  switch (status) {
    case 0:
      return { text: 'Unpaid', variant: 'warning' as const };
    case 1:
      return { text: 'Paid', variant: 'success' as const };
    case 2:
      return { text: 'Failed', variant: 'danger' as const };
    case 3:
      return { text: 'Refunded', variant: 'info' as const };
    default:
      return { text: 'Unknown', variant: 'dark' as const };
  }
};

type PaymentQRSectionProps = {
  order: OrderSummary;
  onConfirmPayment: (orderId: string) => void;
  isConfirming: boolean;
};

const PaymentQRSection: React.FC<PaymentQRSectionProps> = ({ order, onConfirmPayment, isConfirming }) => {
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [isExpired, setIsExpired] = useState(false);

  useEffect(() => {
    const calculateTimeLeft = () => {
      const createdAt = new Date(order.createdAt).getTime();
      const now = Date.now();
      const elapsed = now - createdAt;
      const fiveMinutes = 5 * 60 * 1000; // 5 minutes in milliseconds
      const remaining = fiveMinutes - elapsed;

      if (remaining <= 0) {
        setIsExpired(true);
        return 0;
      }

      return Math.floor(remaining / 1000); // Convert to seconds
    };

    setTimeLeft(calculateTimeLeft());

    const interval = setInterval(() => {
      const remaining = calculateTimeLeft();
      setTimeLeft(remaining);
      if (remaining <= 0) {
        setIsExpired(true);
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [order.createdAt]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (isExpired) {
    return (
      <Alert variant="danger">
        <strong>Đơn hàng đã hết hạn</strong>
        <p className="mb-0 mt-2 small">
          Đơn hàng đã tự động hủy do quá thời gian thanh toán (5 phút). Vui lòng tạo đơn hàng mới.
        </p>
      </Alert>
    );
  }

  return (
    <div>
      <Alert variant="info" className="mb-3">
        <strong>Vui lòng quét mã QR để thanh toán</strong>
        <p className="mb-0 mt-2 small">
          Quét mã QR bằng ứng dụng ngân hàng của bạn để thanh toán số tiền{' '}
          <strong>{order.totalAmount.toLocaleString('vi-VN')} đ</strong>
        </p>
        <p className="mb-0 mt-2 small text-muted">
          Sau khi thanh toán, vui lòng nhấn nút "Xác nhận đã thanh toán" bên dưới.
        </p>
      </Alert>
      <div className="d-flex justify-content-center mb-3">
        <Card className="border-2 p-4" style={{ backgroundColor: '#f8f9fa' }}>
          <Card.Body className="text-center p-3">
            <QRCodeSVG
              value={JSON.stringify({
                orderId: order.id,
                amount: order.totalAmount,
                currency: 'VND',
                description: `Thanh toan don hang ${order.id.slice(0, 8)}`,
              })}
              size={200}
              level="H"
              includeMargin={true}
            />
            <div className="mt-3">
              <div className="fw-bold text-primary" style={{ fontSize: '1.25rem' }}>
                {order.totalAmount.toLocaleString('vi-VN')} đ
              </div>
              <div className="text-muted small mt-1">
                Mã đơn: {order.id.slice(0, 8).toUpperCase()}
              </div>
              <div className="mt-3">
                <Badge bg={timeLeft < 60 ? 'danger' : 'warning'} className="px-3 py-2" style={{ fontSize: '1rem' }}>
                  Còn lại: {formatTime(timeLeft)}
                </Badge>
              </div>
            </div>
          </Card.Body>
        </Card>
      </div>
      <div className="text-center">
        <Button
          variant="success"
          size="lg"
          onClick={() => onConfirmPayment(order.id)}
          disabled={isConfirming || isExpired}
          className="px-5"
          style={{ borderRadius: '8px', fontWeight: '500' }}
        >
          {isConfirming ? 'Đang xác nhận...' : 'Xác nhận đã thanh toán'}
        </Button>
        <p className="text-muted small mt-2 mb-0">
          Nhấn nút này sau khi bạn đã hoàn tất thanh toán qua QR code
        </p>
      </div>
    </div>
  );
};

const MyOrders: React.FC = () => {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const { connection, joinOrderGroup } = useSignalR();

  const loadOrders = async () => {
    try {
      setLoading(true);
      const data = await fetchMyOrders();
      setOrders(data);
      
      // Join SignalR groups for all orders
      if (connection && connection.state === signalR.HubConnectionState.Connected) {
        for (const order of data) {
          await joinOrderGroup(order.id);
        }
      }
    } catch (err) {
      console.error(err);
      setError('Không thể tải danh sách đơn hàng.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  // Join order groups when connection is ready and orders are loaded
  useEffect(() => {
    if (connection && connection.state === signalR.HubConnectionState.Connected && orders.length > 0) {
      // Join SignalR groups for all orders
      orders.forEach((order) => {
        joinOrderGroup(order.id).catch((err) => {
          console.error('Failed to join order group:', err);
        });
      });
    }
  }, [connection, orders, joinOrderGroup]);

  // Listen for SignalR order updates
  useEffect(() => {
    if (!connection) {
      console.log('MyOrders: No SignalR connection');
      return;
    }

    console.log('MyOrders: Setting up OrderUpdated handler, connection state:', connection.state);

    const handler = (updatedOrder: OrderSummary) => {
      console.log('MyOrders: Received OrderUpdated', {
        orderId: updatedOrder.id,
        paymentStatus: updatedOrder.paymentStatus,
        status: updatedOrder.status,
        userPaymentConfirmed: updatedOrder.userPaymentConfirmed,
        paymentsCount: updatedOrder.payments?.length || 0,
      });

      setOrders((prevOrders) => {
        const index = prevOrders.findIndex((o) => o.id === updatedOrder.id);
        const currentOrder = index >= 0 ? prevOrders[index] : null;
        
        console.log('MyOrders: Current order state', {
          found: index >= 0,
          currentPaymentStatus: currentOrder?.paymentStatus,
          newPaymentStatus: updatedOrder.paymentStatus,
          currentStatus: currentOrder?.status,
          newStatus: updatedOrder.status,
        });
        
        if (index >= 0) {
          // Update existing order
          const newOrders = [...prevOrders];
          newOrders[index] = updatedOrder;
          
          // Show toast notification for status changes
          if (currentOrder) {
            if (currentOrder.paymentStatus !== 1 && updatedOrder.paymentStatus === 1) {
              console.log('MyOrders: Payment confirmed! Status changed from', currentOrder.paymentStatus, 'to', updatedOrder.paymentStatus);
              toast.success(`Đơn hàng ${updatedOrder.id.slice(0, 8).toUpperCase()} đã được xác nhận thanh toán!`);
            } else if (!currentOrder.userPaymentConfirmed && updatedOrder.userPaymentConfirmed && updatedOrder.paymentStatus === 0) {
              toast.info(`Đơn hàng ${updatedOrder.id.slice(0, 8).toUpperCase()} đã được xác nhận, đang chờ admin xác nhận.`);
            }
          }
          
          return newOrders;
        } else {
          // Add new order if not exists
          console.log('MyOrders: Adding new order');
          return [updatedOrder, ...prevOrders];
        }
      });
    };

    connection.on('OrderUpdated', handler);
    console.log('MyOrders: OrderUpdated handler registered');

    return () => {
      console.log('MyOrders: Unregistering OrderUpdated handler');
      connection.off('OrderUpdated', handler);
    };
  }, [connection]);

  const handleUserConfirmPayment = async (orderId: string) => {
    if (!window.confirm('Bạn đã thanh toán thành công? Vui lòng xác nhận.')) return;

    try {
      setConfirmingOrderId(orderId);
      
      // Optimistic update: update UI immediately
      setOrders((prevOrders) => {
        return prevOrders.map((order) => {
          if (order.id === orderId) {
            return {
              ...order,
              userPaymentConfirmed: true,
              userPaymentConfirmedAt: new Date().toISOString(),
            };
          }
          return order;
        });
      });
      
      await userConfirmPayment(orderId);
      toast.success('Đã xác nhận thanh toán. Vui lòng chờ admin xác nhận.');
      // Don't need to reload, SignalR will update automatically
    } catch (err: unknown) {
      console.error(err);
      const errorMessage = err instanceof Error ? err.message : 'Không thể xác nhận thanh toán.';
      toast.error(errorMessage);
      
      // Revert optimistic update on error
      await loadOrders();
    } finally {
      setConfirmingOrderId(null);
    }
  };

  if (loading) {
    return (
      <div className="d-flex justify-content-center py-5">
        <Spinner animation="border" />
      </div>
    );
  }

  if (error) {
    return <Alert variant="danger">{error}</Alert>;
  }

  if (orders.length === 0) {
    return <Alert variant="info">Bạn chưa có đơn hàng nào. Hãy đặt vé cho sự kiện yêu thích!</Alert>;
  }

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h3 className="fw-semibold mb-1">Đơn hàng của tôi</h3>
          <p className="text-muted mb-0">Theo dõi trạng thái thanh toán và danh sách vé đã mua.</p>
        </div>
      </div>

      <Row className="g-3">
        {orders.map((order) => {
          const statusInfo = orderStatusLabel(order.status);
          const paymentInfo = paymentStatusLabel(order.paymentStatus);
          const isExpanded = expandedOrderId === order.id;

          return (
            <Col key={order.id} md={12}>
              <Card className="border-0 card-shadow">
                <Card.Body>
                  <div className="d-flex justify-content-between flex-wrap gap-3">
                    <div>
                      <h5 className="mb-1">Đơn #{order.id.slice(0, 8).toUpperCase()}</h5>
                      <div className="text-muted">Ngày đặt: {new Date(order.createdAt).toLocaleString('vi-VN')}</div>
                      <div className="text-muted">Email: {order.buyerEmail}</div>
                    </div>
                    <div className="d-flex flex-column align-items-end gap-2">
                      <div className="d-flex gap-2">
                        <Badge bg={statusInfo.variant}>{statusInfo.text}</Badge>
                        <Badge bg={paymentInfo.variant}>{paymentInfo.text}</Badge>
                      </div>
                      <div className="fw-semibold text-primary fs-5">
                        Tổng: {order.totalAmount.toLocaleString('vi-VN')} đ
                      </div>
                      <Button
                        variant="outline-primary"
                        size="sm"
                        onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                      >
                        {isExpanded ? 'Thu gọn' : 'Chi tiết'}
                      </Button>
                    </div>
                  </div>

                  <Collapse in={isExpanded}>
                    <div>
                      <hr />
                      <h6 className="fw-semibold mb-3">Danh sách vé</h6>
                      <Table responsive hover size="sm" className="align-middle">
                        <thead>
                          <tr>
                            <th>Loại vé</th>
                            <th>Số lượng</th>
                            <th>Đơn giá</th>
                            <th>Thành tiền</th>
                          </tr>
                        </thead>
                        <tbody>
                          {order.items.map((item) => (
                            <tr key={item.id}>
                              <td>
                                <div className="fw-semibold">{item.ticketTypeName}</div>
                                <div className="text-muted small">
                                  {item.attendees.length} khách | Mã vé ví dụ: {item.attendees[0]?.ticketCode}
                                </div>
                              </td>
                              <td>{item.quantity}</td>
                              <td>{item.unitPrice.toLocaleString('vi-VN')} đ</td>
                              <td>{item.subtotal.toLocaleString('vi-VN')} đ</td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>

                      <h6 className="fw-semibold mb-3">Thanh toán</h6>
                      {order.paymentStatus === 0 && order.status === 0 && !order.userPaymentConfirmed ? (
                        <PaymentQRSection
                          order={order}
                          onConfirmPayment={handleUserConfirmPayment}
                          isConfirming={confirmingOrderId === order.id}
                        />
                      ) : order.paymentStatus === 0 && order.userPaymentConfirmed ? (
                        <Alert variant="success">
                          <strong>Đã xác nhận thanh toán</strong>
                          <p className="mb-0 mt-2 small">
                            Bạn đã xác nhận thanh toán. Vui lòng chờ admin xác nhận để hoàn tất đơn hàng.
                            {order.userPaymentConfirmedAt && (
                              <span className="d-block text-muted mt-1">
                                Đã xác nhận lúc: {new Date(order.userPaymentConfirmedAt).toLocaleString('vi-VN')}
                              </span>
                            )}
                          </p>
                        </Alert>
                      ) : order.payments.length === 0 ? (
                        <Alert variant="warning">Chưa ghi nhận thanh toán.</Alert>
                      ) : (
                        <Table responsive size="sm" className="align-middle">
                          <thead>
                            <tr>
                              <th>Nhà cung cấp</th>
                              <th>Số tiền</th>
                              <th>Ngày thanh toán</th>
                              <th>Transaction</th>
                            </tr>
                          </thead>
                          <tbody>
                            {order.payments.map((payment) => (
                              <tr key={payment.id}>
                                <td>{payment.provider}</td>
                                <td>{payment.amount.toLocaleString('vi-VN')} đ</td>
                                <td>{payment.paidAt ? new Date(payment.paidAt).toLocaleString('vi-VN') : '-'}</td>
                                <td className="text-muted small">{payment.transactionId || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </Table>
                      )}
                    </div>
                  </Collapse>
                </Card.Body>
              </Card>
            </Col>
          );
        })}
      </Row>
    </div>
  );
};

export default MyOrders;


