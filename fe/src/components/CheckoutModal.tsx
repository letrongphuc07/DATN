import React, { useMemo, useState, useEffect } from 'react';
import { Modal, Button, Form, Row, Col, Alert } from 'react-bootstrap';
import { TicketType } from '../types';

type Props = {
  show: boolean;
  ticketType: TicketType | null;
  seatCount?: number;
  onClose: () => void;
  onSubmit: (quantity: number, attendees: { fullName: string; email?: string; phone?: string }[]) => Promise<void>;
};

const CheckoutModal: React.FC<Props> = ({ show, ticketType, seatCount, onClose, onSubmit }) => {
  const [quantity, setQuantity] = useState<number>(1);
  const [attendees, setAttendees] = useState<{ fullName: string; email?: string; phone?: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const available = useMemo(() => {
    if (!ticketType) return 0;
    return ticketType.quantityTotal - ticketType.quantitySold;
  }, [ticketType]);

  const handleQuantityChange = (value: number) => {
    const safeValue = Math.max(1, Math.min(value, available));
    setQuantity(safeValue);
    setAttendees((prev) => {
      const next = [...prev];
      if (next.length < safeValue) {
        for (let i = next.length; i < safeValue; i++) {
          next.push({ fullName: '' });
        }
      } else if (next.length > safeValue) {
        next.splice(safeValue);
      }
      return next;
    });
  };

  useEffect(() => {
    if (show && ticketType) {
      const initQuantity = seatCount && seatCount > 0 ? seatCount : 1;
      setQuantity(initQuantity);
      setAttendees(
        Array.from({ length: initQuantity }, () => ({
          fullName: '',
        }))
      );
      setError(null);
    }
  }, [show, ticketType, seatCount]);

  useEffect(() => {
    if (!show) return;
    if (seatCount && seatCount > 0) {
      handleQuantityChange(seatCount);
    }
  }, [seatCount, show]);

  const handleAttendeeChange = (index: number, field: 'fullName' | 'email' | 'phone', value: string) => {
    setAttendees((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!ticketType) return;
    setError(null);
    setSubmitting(true);
    try {
      const formatted = attendees.map((attendee, idx) => ({
        fullName: attendee.fullName || `Khách ${idx + 1}`,
        email: attendee.email,
        phone: attendee.phone,
      }));
      await onSubmit(quantity, formatted);
      setQuantity(1);
      setAttendees([]);
    } catch (err) {
      const message =
        err && typeof err === 'object' && 'response' in err && err.response && typeof err.response === 'object' && 'data' in err.response
          ? (err.response as { data?: { message?: string } }).data?.message
          : null;
      setError(message || 'Không thể hoàn tất đặt vé');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal show={show} onHide={onClose} centered>
      <Modal.Header closeButton>
        <Modal.Title>Đặt vé {ticketType?.name}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {ticketType && (
          <>
            <p className="text-muted">
              Giá vé: <strong>{ticketType.price.toLocaleString('vi-VN')} đ</strong> · Còn lại {available}
            </p>
            <Form.Group className="mb-3">
              <Form.Label>Số lượng vé</Form.Label>
              <Form.Control
                type="number"
                min={1}
                max={available}
                value={quantity}
                onChange={(e) => handleQuantityChange(Number(e.target.value))}
                disabled={!!seatCount && seatCount > 0}
              />
              {seatCount && seatCount > 0 && (
                <Form.Text className="text-muted">Số lượng vé được cố định theo số ghế đã chọn.</Form.Text>
              )}
            </Form.Group>

            {attendees.map((attendee, idx) => (
              <Row className="g-2 mb-3" key={idx}>
                <Col md={6}>
                  <Form.Label className="small text-muted">Họ tên #{idx + 1}</Form.Label>
                  <Form.Control
                    value={attendee.fullName}
                    onChange={(e) => handleAttendeeChange(idx, 'fullName', e.target.value)}
                    placeholder="Tên người tham dự"
                  />
                </Col>
                <Col md={6}>
                  <Form.Label className="small text-muted">Email</Form.Label>
                  <Form.Control
                    value={attendee.email || ''}
                    onChange={(e) => handleAttendeeChange(idx, 'email', e.target.value)}
                    placeholder="Email (tuỳ chọn)"
                  />
                </Col>
                <Col md={6}>
                  <Form.Label className="small text-muted">SĐT</Form.Label>
                  <Form.Control
                    value={attendee.phone || ''}
                    onChange={(e) => handleAttendeeChange(idx, 'phone', e.target.value)}
                    placeholder="Số điện thoại (tuỳ chọn)"
                  />
                </Col>
              </Row>
            ))}

            {error && <Alert variant="danger">{error}</Alert>}
          </>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onClose} disabled={submitting}>
          Hủy
        </Button>
        <Button variant="primary" onClick={handleSubmit} disabled={submitting || !ticketType}>
          {submitting ? 'Đang xử lý...' : 'Xác nhận đặt vé'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default CheckoutModal;


