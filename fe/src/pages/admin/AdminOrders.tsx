import React, { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import { toast } from 'react-toastify';
import * as signalR from '@microsoft/signalr';
import { OrderSummary, OrderItem, OrderPayment, OrderAttendee } from '../../types';
import { fetchAllOrders, fetchOrderById, confirmPayment, PaymentConfirmationPayload } from '../../api/orders';
import { useSignalR } from '../../hooks/useSignalR';

const orderStatusOptions = [
  { value: 0, label: 'Pending', color: 'warning' },
  { value: 1, label: 'Confirmed', color: 'success' },
  { value: 2, label: 'Cancelled', color: 'danger' },
  { value: 3, label: 'Refunded', color: 'info' },
];

const paymentStatusOptions = [
  { value: 0, label: 'Unpaid', color: 'warning' },
  { value: 1, label: 'Paid', color: 'success' },
  { value: 2, label: 'Failed', color: 'danger' },
  { value: 3, label: 'Refunded', color: 'info' },
];

const AdminOrders: React.FC = () => {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterPaymentStatus, setFilterPaymentStatus] = useState<number | ''>('');
  const [filterOrderStatus, setFilterOrderStatus] = useState<number | ''>('');
  const [selectedOrder, setSelectedOrder] = useState<OrderSummary | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [paymentForm, setPaymentForm] = useState<PaymentConfirmationPayload>({
    amount: 0,
    currency: 'VND',
    provider: 'Manual',
    transactionId: '',
    paidAt: new Date().toISOString().slice(0, 16),
  });
  const { connection, joinOrderGroup } = useSignalR();

  const loadOrders = async () => {
    try {
      setLoading(true);
      setError(null);
      const params: {
        search?: string;
        paymentStatus?: number;
        orderStatus?: number;
      } = {};
      if (search.trim()) params.search = search.trim();
      if (filterPaymentStatus !== '') params.paymentStatus = filterPaymentStatus as number;
      if (filterOrderStatus !== '') params.orderStatus = filterOrderStatus as number;

      const data = await fetchAllOrders(params);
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
  }, [search, filterPaymentStatus, filterOrderStatus]);

  // Listen for SignalR order updates
  useEffect(() => {
    if (!connection) return;

    const handler = (updatedOrder: OrderSummary) => {
      setOrders((prevOrders) => {
        const index = prevOrders.findIndex((o) => o.id === updatedOrder.id);
        const currentOrder = index >= 0 ? prevOrders[index] : null;
        
        if (index >= 0) {
          // Update existing order
          const newOrders = [...prevOrders];
          newOrders[index] = updatedOrder;
          
          // Show toast notification for updates
          if (currentOrder) {
            if (!currentOrder.userPaymentConfirmed && updatedOrder.userPaymentConfirmed && updatedOrder.paymentStatus === 0) {
              toast.info(`Đơn hàng ${updatedOrder.id.slice(0, 8).toUpperCase()} đã được user xác nhận thanh toán!`);
            } else if (currentOrder.paymentStatus !== 1 && updatedOrder.paymentStatus === 1) {
              toast.success(`Đơn hàng ${updatedOrder.id.slice(0, 8).toUpperCase()} đã được xác nhận thanh toán!`);
            }
          }
          
          return newOrders;
        } else {
          // Add new order if not exists - always add new orders regardless of filters
          toast.info(`🆕 Đơn hàng mới: ${updatedOrder.id.slice(0, 8).toUpperCase()} từ ${updatedOrder.buyerEmail}`, {
            autoClose: 5000,
          });
          return [updatedOrder, ...prevOrders];
        }
      });
      
      // Update selected order if it's the one being viewed
      if (selectedOrder && selectedOrder.id === updatedOrder.id) {
        setSelectedOrder(updatedOrder);
      }
    };

    connection.on('OrderUpdated', handler);

    return () => {
      connection.off('OrderUpdated', handler);
    };
  }, [connection, selectedOrder, search, filterPaymentStatus, filterOrderStatus]);

  const handleViewDetail = async (orderId: string) => {
    try {
      const order = await fetchOrderById(orderId);
      setSelectedOrder(order);
      setShowDetailModal(true);
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải chi tiết đơn hàng');
    }
  };

  const handleOpenPaymentModal = (order: OrderSummary) => {
    if (order.paymentStatus === 1) {
      toast.warning('Đơn hàng đã được thanh toán');
      return;
    }
    setSelectedOrder(order);
    setPaymentForm({
      amount: order.totalAmount,
      currency: 'VND',
      provider: 'Manual',
      transactionId: '',
      paidAt: new Date().toISOString().slice(0, 16),
    });
    setShowPaymentModal(true);
  };

  const handleConfirmPayment = async () => {
    if (!selectedOrder) return;
    if (!paymentForm.amount || paymentForm.amount <= 0) {
      toast.error('Số tiền phải lớn hơn 0');
      return;
    }

    try {
      setConfirming(true);
      const payload: PaymentConfirmationPayload = {
        amount: paymentForm.amount,
        currency: paymentForm.currency || 'VND',
        provider: paymentForm.provider || 'Manual',
        transactionId: paymentForm.transactionId?.trim() || undefined,
        paidAt: paymentForm.paidAt ? new Date(paymentForm.paidAt).toISOString() : undefined,
      };

      await confirmPayment(selectedOrder.id, payload);
      toast.success('Xác nhận thanh toán thành công');
      setShowPaymentModal(false);
      setSelectedOrder(null);
      // Don't need to reload, SignalR will update automatically
    } catch (err) {
      console.error(err);
      toast.error('Không thể xác nhận thanh toán.');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h4 className="fw-bold mb-2" style={{ fontSize: '1.75rem', color: '#2c3e50' }}>
            Đơn hàng và Thanh toán
          </h4>
          <p className="text-muted mb-0">Quản lý đơn hàng và xác nhận thanh toán.</p>
        </div>
      </div>

      {/* Filters */}
      <Card className="mb-4 border-0 shadow-sm">
        <Card.Body className="p-4">
          <Row className="g-3">
            <Col md={4}>
              <Form.Group>
                <Form.Label className="fw-semibold mb-2">Tìm kiếm</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="Email, ghi chú, mã giảm giá..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="border-2"
                  style={{ borderRadius: '8px' }}
                />
              </Form.Group>
            </Col>
            <Col md={4}>
              <Form.Group>
                <Form.Label className="fw-semibold mb-2">Trạng thái thanh toán</Form.Label>
                <Form.Select
                  value={filterPaymentStatus}
                  onChange={(e) => setFilterPaymentStatus(e.target.value === '' ? '' : Number(e.target.value))}
                  className="border-2"
                  style={{ borderRadius: '8px' }}
                >
                  <option value="">Tất cả</option>
                  {paymentStatusOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </Col>
            <Col md={4}>
              <Form.Group>
                <Form.Label className="fw-semibold mb-2">Trạng thái đơn hàng</Form.Label>
                <Form.Select
                  value={filterOrderStatus}
                  onChange={(e) => setFilterOrderStatus(e.target.value === '' ? '' : Number(e.target.value))}
                  className="border-2"
                  style={{ borderRadius: '8px' }}
                >
                  <option value="">Tất cả</option>
                  {orderStatusOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {loading ? (
        <div className="d-flex justify-content-center py-5">
          <Spinner animation="border" />
        </div>
      ) : error ? (
        <Alert variant="danger">{error}</Alert>
      ) : orders.length === 0 ? (
        <Card className="border-0 shadow-sm">
          <Card.Body className="text-center py-5">
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📦</div>
            <h5 className="text-muted">Chưa có đơn hàng nào</h5>
            <p className="text-muted small">Hãy thử thay đổi bộ lọc để tìm kiếm.</p>
          </Card.Body>
        </Card>
      ) : (
        <Card className="border-0 shadow-sm">
          <Card.Body className="p-0">
            <div className="table-responsive">
              <Table hover className="align-middle mb-0" style={{ fontSize: '0.95rem' }}>
                <thead style={{ backgroundColor: '#f8f9fa' }}>
                  <tr>
                    <th className="px-4 py-3 fw-semibold border-0">Mã đơn</th>
                    <th className="px-4 py-3 fw-semibold border-0">Người mua</th>
                    <th className="px-4 py-3 fw-semibold border-0">Ngày tạo</th>
                    <th className="px-4 py-3 fw-semibold border-0">Tổng tiền</th>
                    <th className="px-4 py-3 fw-semibold border-0">Trạng thái đơn</th>
                    <th className="px-4 py-3 fw-semibold border-0">Trạng thái thanh toán</th>
                    <th className="px-4 py-3 fw-semibold border-0" style={{ width: 200 }}>
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const orderStatusInfo = orderStatusOptions.find((s) => s.value === order.status);
                    const paymentStatusInfo = paymentStatusOptions.find(
                      (s) => s.value === order.paymentStatus
                    );
                    return (
                      <tr
                        key={order.id}
                        style={{
                          transition: 'all 0.2s ease',
                          cursor: 'pointer',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#f8f9fa';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <td className="px-4 py-3">
                          <code className="text-primary fw-semibold">{order.id.slice(0, 8)}...</code>
                        </td>
                        <td className="px-4 py-3">
                          <span className="fw-medium">{order.buyerEmail}</span>
                        </td>
                        <td className="px-4 py-3 text-muted small">
                          {new Date(order.createdAt).toLocaleString('vi-VN')}
                        </td>
                        <td className="px-4 py-3">
                          <span className="fw-bold text-success">
                            {order.totalAmount.toLocaleString('vi-VN')}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            bg={orderStatusInfo?.color || 'secondary'}
                            className="px-3 py-2"
                            style={{ fontSize: '0.85rem', borderRadius: '6px' }}
                          >
                            {orderStatusInfo?.label || 'Unknown'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            bg={paymentStatusInfo?.color || 'secondary'}
                            className="px-3 py-2"
                            style={{ fontSize: '0.85rem', borderRadius: '6px' }}
                          >
                            {paymentStatusInfo?.label || 'Unknown'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="d-flex gap-2">
                            <Button
                              size="sm"
                              variant="outline-primary"
                              onClick={() => handleViewDetail(order.id)}
                              className="border-2 px-3"
                              style={{ borderRadius: '6px', fontWeight: '500', whiteSpace: 'nowrap' }}
                            >
                              Chi tiết
                            </Button>
                            {order.paymentStatus === 0 && order.status === 0 && (
                              <Button
                                size="sm"
                                variant="outline-success"
                                onClick={() => handleOpenPaymentModal(order)}
                                disabled={!order.userPaymentConfirmed}
                                className="border-2"
                                style={{ borderRadius: '6px', fontWeight: '500' }}
                                title={!order.userPaymentConfirmed ? 'Chờ user xác nhận thanh toán' : ''}
                              >
                                {order.userPaymentConfirmed ? 'Xác nhận' : 'Chờ user'}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>
          </Card.Body>
        </Card>
      )}

      {/* Order Detail Modal */}
      <Modal
        show={showDetailModal}
        onHide={() => setShowDetailModal(false)}
        size="xl"
        centered
        contentClassName="border-0 shadow-lg"
      >
        <Modal.Header closeButton className="border-0 pb-0" style={{ backgroundColor: '#f8f9fa' }}>
          <Modal.Title className="fw-bold" style={{ fontSize: '1.5rem', color: '#2c3e50' }}>
            Chi tiết đơn hàng
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="pt-4">
          {selectedOrder ? (
            <div>
              <Card className="border-0 shadow-sm mb-4" style={{ backgroundColor: '#f8f9fa' }}>
                <Card.Body className="p-4">
                  <Row>
                    <Col md={6} className="mb-3">
                      <div className="d-flex align-items-center mb-2">
                        <strong className="text-muted small">Mã đơn hàng:</strong>
                      </div>
                      <code className="text-primary fw-semibold">{selectedOrder.id}</code>
                    </Col>
                    <Col md={6} className="mb-3">
                      <div className="d-flex align-items-center mb-2">
                        <strong className="text-muted small">Người mua:</strong>
                      </div>
                      <p className="mb-0 fw-medium">{selectedOrder.buyerEmail}</p>
                    </Col>
                    <Col md={6} className="mb-3">
                      <div className="d-flex align-items-center mb-2">
                        <strong className="text-muted small">Ngày tạo:</strong>
                      </div>
                      <p className="mb-0">{new Date(selectedOrder.createdAt).toLocaleString('vi-VN')}</p>
                    </Col>
                    <Col md={6} className="mb-3">
                      <div className="d-flex align-items-center mb-2">
                        <strong className="text-muted small">Tổng tiền:</strong>
                      </div>
                      <p className="mb-0 fw-bold text-success" style={{ fontSize: '1.25rem' }}>
                        {selectedOrder.totalAmount.toLocaleString('vi-VN')} đ
                      </p>
                    </Col>
                    {selectedOrder.discountCode && (
                      <Col md={6} className="mb-3">
                        <div className="d-flex align-items-center mb-2">
                          <strong className="text-muted small">Mã giảm giá:</strong>
                        </div>
                        <Badge bg="info" className="px-3 py-2" style={{ fontSize: '0.9rem' }}>
                          {selectedOrder.discountCode}
                        </Badge>
                      </Col>
                    )}
                    {selectedOrder.notes && (
                      <Col md={12}>
                        <div className="d-flex align-items-center mb-2">  
                          <strong className="text-muted small">Ghi chú:</strong>
                        </div>
                        <p className="mb-0">{selectedOrder.notes}</p>
                      </Col>
                    )}
                  </Row>
                </Card.Body>
              </Card>

              <h5 className="fw-bold mb-3" style={{ color: '#2c3e50' }}>
                Danh sách vé
              </h5>
              {selectedOrder.items.map((item: OrderItem) => (
                <Card key={item.id} className="mb-3 border-0 shadow-sm">
                  <Card.Body className="p-4">
                    <div className="d-flex justify-content-between align-items-start mb-3">
                      <div>
                        <h6 className="fw-bold mb-2" style={{ color: '#2c3e50' }}>
                          {item.ticketTypeName}
                        </h6>
                        <p className="text-muted mb-0">
                          {item.quantity} vé × {item.unitPrice.toLocaleString('vi-VN')} đ ={' '}
                          <span className="fw-semibold text-primary">
                            {item.subtotal.toLocaleString('vi-VN')} đ
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-top">
                      <strong className="small d-block mb-2">Người tham gia:</strong>
                      <div className="row g-2">
                        {item.attendees.map((attendee: OrderAttendee) => (
                          <div key={attendee.id} className="col-md-6">
                            <div className="p-2 rounded" style={{ backgroundColor: '#f8f9fa' }}>
                              <div className="fw-medium small">{attendee.fullName}</div>
                              <code className="text-primary small">{attendee.ticketCode}</code>
                              {attendee.email && (
                                <div className="text-muted small mt-1">{attendee.email}</div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card.Body>
                </Card>
              ))}

              {selectedOrder.payments.length > 0 && (
                <>
                  <hr className="my-4" />
                  <h5 className="fw-bold mb-3" style={{ color: '#2c3e50' }}>
                    Lịch sử thanh toán
                  </h5>
                  {selectedOrder.payments.map((payment: OrderPayment) => (
                    <Card key={payment.id} className="mb-3 border-0 shadow-sm">
                      <Card.Body className="p-3">
                        <div className="d-flex justify-content-between align-items-center">
                          <div>
                            <strong className="text-success" style={{ fontSize: '1.1rem' }}>
                              {payment.amount.toLocaleString('vi-VN')} {payment.currency}
                            </strong>
                            <span className="text-muted small d-block mt-1">
                              {payment.provider}
                              {payment.transactionId && (
                                <span className="ms-2">
                                  <code>{payment.transactionId}</code>
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="text-end">
                            <Badge
                              bg={payment.status === 1 ? 'success' : 'secondary'}
                              className="px-3 py-2 mb-2"
                              style={{ fontSize: '0.85rem', borderRadius: '6px' }}
                            >
                              {paymentStatusOptions.find((s) => s.value === payment.status)?.label || 'Unknown'}
                            </Badge>
                            {payment.paidAt && (
                              <p className="text-muted small mb-0">
                                {new Date(payment.paidAt).toLocaleString('vi-VN')}
                              </p>
                            )}
                          </div>
                        </div>
                      </Card.Body>
                    </Card>
                  ))}
                </>
              )}
            </div>
          ) : (
            <Spinner animation="border" />
          )}
        </Modal.Body>
        <Modal.Footer className="border-0">
          <Button
            variant="secondary"
            onClick={() => setShowDetailModal(false)}
            className="px-4"
            style={{ borderRadius: '8px', fontWeight: '500' }}
          >
            Đóng
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Payment Confirmation Modal */}
      <Modal
        show={showPaymentModal}
        onHide={() => setShowPaymentModal(false)}
        centered
        contentClassName="border-0 shadow-lg"
      >
        <Modal.Header
          closeButton={!confirming}
          className="border-0 pb-0"
          style={{ backgroundColor: '#f8f9fa' }}
        >
          <Modal.Title className="fw-bold" style={{ fontSize: '1.5rem', color: '#2c3e50' }}>
            Xác nhận thanh toán
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="pt-4">
          {selectedOrder && (
            <div>
              <Alert variant="info" className="mb-4 border-0" style={{ backgroundColor: '#e7f3ff', borderRadius: '10px' }}>
                <div className="d-flex align-items-center mb-2">
                  <span className="me-2"></span>
                  <strong>Đơn hàng:</strong>
                  <code className="ms-2 text-primary">{selectedOrder.id.slice(0, 8)}...</code>
                </div>
                <div className="d-flex align-items-center">
                  <span className="me-2"></span>
                  <strong>Tổng tiền:</strong>
                  <span className="ms-2 fw-bold text-success" style={{ fontSize: '1.1rem' }}>
                    {selectedOrder.totalAmount.toLocaleString('vi-VN')} đ
                  </span>
                </div>
              </Alert>
              <Form>
                <Form.Group className="mb-3">
                  <Form.Label className="fw-semibold mb-2">Số tiền thanh toán</Form.Label>
                  <Form.Control
                    type="number"
                    min={0}
                    step={1000}
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })}
                    disabled={confirming}
                    required
                    className="border-2"
                    style={{ borderRadius: '8px', fontSize: '1.1rem' }}
                  />
                </Form.Group>
                <Row>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label className="fw-semibold mb-2">Loại tiền tệ</Form.Label>
                      <Form.Select
                        value={paymentForm.currency}
                        onChange={(e) => setPaymentForm({ ...paymentForm, currency: e.target.value })}
                        disabled={confirming}
                        className="border-2"
                        style={{ borderRadius: '8px' }}
                      >
                        <option value="VND">VND</option>
                        <option value="USD">USD</option>
                      </Form.Select>
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label className="fw-semibold mb-2">Phương thức thanh toán</Form.Label>
                      <Form.Control
                        type="text"
                        value={paymentForm.provider}
                        onChange={(e) => setPaymentForm({ ...paymentForm, provider: e.target.value })}
                        disabled={confirming}
                        placeholder="Manual, Bank Transfer, etc."
                        className="border-2"
                        style={{ borderRadius: '8px' }}
                      />
                    </Form.Group>
                  </Col>
                </Row>
                <Form.Group className="mb-3">
                  <Form.Label className="fw-semibold mb-2">Mã giao dịch (tùy chọn)</Form.Label>
                  <Form.Control
                    type="text"
                    value={paymentForm.transactionId}
                    onChange={(e) => setPaymentForm({ ...paymentForm, transactionId: e.target.value })}
                    disabled={confirming}
                    placeholder="Transaction ID"
                    className="border-2"
                    style={{ borderRadius: '8px' }}
                  />
                </Form.Group>
                <Form.Group className="mb-3">
                  <Form.Label className="fw-semibold mb-2">Ngày thanh toán</Form.Label>
                  <Form.Control
                    type="datetime-local"
                    value={paymentForm.paidAt}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paidAt: e.target.value })}
                    disabled={confirming}
                    className="border-2"
                    style={{ borderRadius: '8px' }}
                  />
                </Form.Group>
              </Form>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer className="border-0">
          <Button
            variant="secondary"
            onClick={() => setShowPaymentModal(false)}
            disabled={confirming}
            className="px-4"
            style={{ borderRadius: '8px', fontWeight: '500' }}
          >
            Hủy
          </Button>
          <Button
            variant="success"
            onClick={handleConfirmPayment}
            disabled={confirming}
            className="px-4"
            style={{ borderRadius: '8px', fontWeight: '500' }}
          >
            {confirming ? 'Đang xác nhận...' : 'Xác nhận thanh toán'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default AdminOrders;
