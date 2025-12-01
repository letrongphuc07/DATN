import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Alert, Badge, Button, Card, Col, Row, Spinner } from 'react-bootstrap';
import { fetchEventDetail } from '../api/events';
import { EventDetail as EventDetailType, TicketType } from '../types';
import CheckoutModal from '../components/CheckoutModal';
import { checkout } from '../api/orders';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-toastify';
import SeatMap from '../components/SeatMap';
import { SeatResponse } from '../api/seats';
import { useSignalR } from '../hooks/useSignalR';

const EventDetail: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const isAdmin = user?.roles?.includes('Admin') ?? false;
  const { connection } = useSignalR();
  const [event, setEvent] = useState<EventDetailType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkoutTickets, setCheckoutTickets] = useState<Map<string, TicketType>>(new Map());
  const [selectedSeats, setSelectedSeats] = useState<SeatResponse[]>([]);

  useEffect(() => {
    if (!id) return;
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const data = await fetchEventDetail(id);
        if (mounted) setEvent(data);
      } catch (err) {
        console.error(err);
        if (mounted) setError('Không thể tải thông tin sự kiện.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [id]);

  useEffect(() => {
    if (!connection || connection.state !== 'Connected' || !id) return;
    let active = true;
    const statusGroup = `event_${id}_status`;
    const ticketGroup = `event_${id}_tickets`;

    const joinGroups = async () => {
      try {
        await connection.invoke('JoinOrderGroup', statusGroup);
        await connection.invoke('JoinOrderGroup', ticketGroup);
      } catch (err) {
        console.error('Không thể tham gia nhóm SignalR sự kiện:', err);
      }
    };

    joinGroups();

    const handleStatusUpdated = (payload: any) => {
      if (!active || payload.eventId !== id) return;
      setEvent((prev) => {
        if (!prev || prev.id !== payload.eventId) return prev;
        if (prev.status === payload.status) return prev;
        toast.info(`Trạng thái sự kiện cập nhật: ${payload.status === 3 ? 'Đã hoàn thành' : payload.status === 2 ? 'Đã hủy' : 'Đã xuất bản'}`);
        return { ...prev, status: payload.status };
      });
      if (payload.status !== 1) {
        setCheckoutTickets(new Map());
        setSelectedSeats([]);
      }
    };

    const handleTicketStatsUpdated = (payload: any) => {
      if (!active || payload.eventId !== id) return;
      setEvent((prev) => {
        if (!prev || prev.id !== payload.eventId) return prev;
        const nextTicketTypes = prev.ticketTypes.map((ticket) => {
          const updated = payload.ticketTypes?.find((t: any) => t.id === ticket.id);
          if (!updated) return ticket;
          return {
            ...ticket,
            quantitySold: updated.quantitySold,
            quantityTotal: updated.quantityTotal ?? ticket.quantityTotal,
            isActive: updated.isActive ?? ticket.isActive,
          };
        });
        return { ...prev, ticketTypes: nextTicketTypes };
      });
    };

    connection.on('EventStatusUpdated', handleStatusUpdated);
    connection.on('TicketTypeStatsUpdated', handleTicketStatsUpdated);

    return () => {
      active = false;
      connection.off('EventStatusUpdated', handleStatusUpdated);
      connection.off('TicketTypeStatsUpdated', handleTicketStatsUpdated);
      connection.invoke('LeaveOrderGroup', statusGroup).catch(() => {});
      connection.invoke('LeaveOrderGroup', ticketGroup).catch(() => {});
    };
  }, [connection, id]);

  const handleBuy = (ticket: TicketType, seatsForThisType: SeatResponse[]) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (seatsForThisType.length === 0) {
      toast.error('Vui lòng chọn ghế trước khi đặt vé.');
      return;
    }
    setCheckoutTickets((prev) => {
      const next = new Map(prev);
      next.set(ticket.id, ticket);
      return next;
    });
  };

  const handleCheckout = async (ticketId: string, quantity: number, attendees: { fullName: string; email?: string; phone?: string }[]) => {
    if (!event) return;
    const ticket = event.ticketTypes.find((t) => t.id === ticketId);
    if (!ticket) return;
    
    const seatsForThisType = selectedSeats.filter((s) => s.ticketTypeId === ticketId);
    const seatIds = seatsForThisType.map((s) => s.id);
    
    await checkout({
      items: [
        {
          ticketTypeId: ticket.id,
          quantity,
          seatIds: seatIds.length > 0 ? seatIds : undefined,
          attendees,
        },
      ],
      paymentMethod: 'Manual',
      notes: `Đặt vé sự kiện ${event.name}`,
    });
    toast.success(`Đặt ${quantity} vé ${ticket.name} thành công! Vui lòng kiểm tra mục đơn hàng của bạn.`);
    
    // Xóa ticket khỏi checkout map
    setCheckoutTickets((prev) => {
      const next = new Map(prev);
      next.delete(ticketId);
      return next;
    });
    
    // Xóa ghế đã đặt khỏi selection
    setSelectedSeats((prev) => {
      const seatsForThisType = prev.filter((s) => s.ticketTypeId === ticketId);
      return prev.filter((s) => !seatsForThisType.some((st) => st.id === s.id));
    });
  };

  const handleCheckoutAll = async () => {
    if (!event || selectedSeats.length === 0) return;
    
    // Group ghế theo ticketTypeId
    const seatsByTicketType = new Map<string, SeatResponse[]>();
    for (const seat of selectedSeats) {
      if (!seat.ticketTypeId) continue;
      if (!seatsByTicketType.has(seat.ticketTypeId)) {
        seatsByTicketType.set(seat.ticketTypeId, []);
      }
      seatsByTicketType.get(seat.ticketTypeId)!.push(seat);
    }
    
    // Tạo items cho checkout
    const items: { ticketTypeId: string; quantity: number; seatIds?: number[]; attendees: { fullName: string; email?: string; phone?: string }[] }[] = [];
    
    for (const [ticketTypeId, seats] of seatsByTicketType.entries()) {
      const ticket = event.ticketTypes.find((t) => t.id === ticketTypeId);
      if (!ticket) continue;
      
      items.push({
        ticketTypeId,
        quantity: seats.length,
        seatIds: seats.map((s) => s.id),
        attendees: seats.map((_, idx) => ({
          fullName: `Khách ${idx + 1}`,
        })),
      });
    }
    
    if (items.length === 0) {
      toast.error('Không có vé nào để đặt.');
      return;
    }
    
    await checkout({
      items,
      paymentMethod: 'Manual',
      notes: `Đặt vé sự kiện ${event.name}`,
    });
    
    toast.success(`Đặt ${selectedSeats.length} vé thành công! Vui lòng kiểm tra mục đơn hàng của bạn.`);
    setCheckoutTickets(new Map());
    setSelectedSeats([]);
  };

  if (loading) {
    return (
      <div className="d-flex justify-content-center py-5">
        <Spinner animation="border" />
      </div>
    );
  }

  if (error || !event) {
    return <Alert variant="danger">{error || 'Sự kiện không tồn tại.'}</Alert>;
  }

  const upcoming = new Date(event.startTime) > new Date();
  const isPublished = event.status === 1;
  const canSelectSeats = isPublished && !isAdmin;

  return (
    <>
      <Row className="g-4 mb-4">
        <Col lg={8}>
          <Card className="border-0 card-shadow">
            {event.coverImageUrl && (
              <Card.Img variant="top" src={event.coverImageUrl} alt={event.name} style={{ maxHeight: 320, objectFit: 'cover' }} />
            )}
            <Card.Body className="text-start">
              <div className="d-flex align-items-center gap-2 mb-2">
                <Badge bg={upcoming ? 'success' : 'secondary'}>
                  {upcoming ? 'Sắp diễn ra' : 'Đang diễn ra / đã kết thúc'}
                </Badge>
                {event.categoryName && <Badge bg="info">{event.categoryName}</Badge>}
              </div>
              <h2 className="fw-bold mb-3">{event.name}</h2>
              <p className="text-muted mb-2">
                <strong>Thời gian:</strong> {new Date(event.startTime).toLocaleString('vi-VN')} - {new Date(event.endTime).toLocaleString('vi-VN')}
              </p>
              <p className="text-muted mb-2">
                <strong>Địa điểm:</strong> {event.venueName}
                {event.venueAddress ? <span className="d-block small text-muted">{event.venueAddress}</span> : null}
              </p>
              <p className="text-muted mb-4">
                <strong>Đơn vị tổ chức:</strong> {event.organizerName}
              </p>
              {event.venueMapUrl && (
                <Button
                  variant="outline-secondary"
                  size="sm"
                  className="mb-4"
                  onClick={() => window.open(event.venueMapUrl!, '_blank')}
                >
                  Xem trên Google Maps
                </Button>
              )}
              <p className="text-muted mb-4"> <strong>Mô tả chi tiết:</strong> {event.description || 'Chưa có mô tả chi tiết.'}</p>
            </Card.Body>
          </Card>
        </Col>
        <Col lg={4}>
          <Card className="border-0 card-shadow h-100">
            <Card.Body>
              <Card.Title className="mb-3">Sơ đồ ghế</Card.Title>
              {!isPublished && (
                <Alert variant="warning" className="mb-3">
                  Sự kiện đã kết thúc hoặc không còn mở bán. Bạn vẫn có thể xem sơ đồ ghế nhưng không thể đặt vé.
                </Alert>
              )}
              <div className="mb-4">
                {id ? (
                  <SeatMap
                    eventId={id}
                    onSelectionChange={setSelectedSeats}
                    ticketTypes={event.ticketTypes}
                    showControls={canSelectSeats}
                  />
                ) : null}
              </div>
              
              {/* Chỉ hiển thị loại vé khi có ghế được chọn */}
              {canSelectSeats && selectedSeats.length > 0 && (() => {
                // Group ghế theo ticketTypeId
                const seatsByTicketType = new Map<string, SeatResponse[]>();
                const seatsWithoutType: SeatResponse[] = [];
                
                for (const seat of selectedSeats) {
                  if (!seat.ticketTypeId) {
                    seatsWithoutType.push(seat);
                  } else {
                    if (!seatsByTicketType.has(seat.ticketTypeId)) {
                      seatsByTicketType.set(seat.ticketTypeId, []);
                    }
                    seatsByTicketType.get(seat.ticketTypeId)!.push(seat);
                  }
                }
                
                const totalAmount = Array.from(seatsByTicketType.entries()).reduce((sum, [ticketTypeId, seats]) => {
                  const ticket = event.ticketTypes.find((t) => t.id === ticketTypeId);
                  return sum + (ticket ? ticket.price * seats.length : 0);
                }, 0);
                
                return (
                  <>
                    <Card.Title className="mb-3">Loại vé đã chọn</Card.Title>
                    
                    {seatsWithoutType.length > 0 && (
                      <Alert variant="warning" className="mb-3">
                        Có {seatsWithoutType.length} ghế chưa được gán loại vé. Vui lòng chọn ghế khác.
                      </Alert>
                    )}
                    
                    {Array.from(seatsByTicketType.entries()).map(([ticketTypeId, seats]) => {
                      const ticket = event.ticketTypes.find((t) => t.id === ticketTypeId);
                      if (!ticket) return null;
                      
                      const remaining = ticket.quantityTotal - ticket.quantitySold;
                      const soldOut = remaining <= 0 || !ticket.isActive;
                      
                      return (
                        <div key={ticketTypeId} className="border rounded-4 p-3 mb-3">
                          <h5 className="mb-1">{ticket.name}</h5>
                          <div className="text-muted mb-2">{ticket.description || 'Không có mô tả.'}</div>
                          <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="fw-semibold text-primary">{ticket.price.toLocaleString('vi-VN')} đ</span>
                            <span className="small text-muted">Còn {remaining}</span>
                          </div>
                          <div className="small text-muted mb-3">
                            Đã chọn: <strong>{seats.length}</strong> ghế · Tổng: <strong>{(ticket.price * seats.length).toLocaleString('vi-VN')} đ</strong>
                          </div>
                          {isAdmin ? (
                            <Alert variant="info" className="mb-0 small">
                              Admin không thể đặt vé. Vui lòng đăng nhập bằng tài khoản User để đặt vé.
                            </Alert>
                          ) : (
                            <Button
                              variant="primary"
                              className="w-100"
                              disabled={soldOut}
                              onClick={() => handleBuy(ticket, seats)}
                            >
                              {soldOut ? 'Đã hết vé' : `Đặt ${seats.length} vé ${ticket.name}`}
                            </Button>
                          )}
                        </div>
                      );
                    })}
                    
                    {seatsByTicketType.size > 1 && !isAdmin && (
                      <div className="border-top pt-3 mt-3">
                        <div className="d-flex justify-content-between align-items-center mb-3">
                          <span className="fw-semibold">Tổng cộng:</span>
                          <span className="fw-bold text-primary fs-5">{totalAmount.toLocaleString('vi-VN')} đ</span>
                        </div>
                        <Button
                          variant="success"
                          className="w-100"
                          size="lg"
                          onClick={handleCheckoutAll}
                        >
                          Đặt tất cả {selectedSeats.length} vé
                        </Button>
                      </div>
                    )}
                  </>
                );
              })()}
              
              {selectedSeats.length === 0 && (
                <Alert variant="info" className="mb-0">
                  Vui lòng chọn ghế từ sơ đồ bên trên để xem thông tin loại vé và đặt vé.
                </Alert>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {Array.from(checkoutTickets.entries()).map(([ticketId, ticket]) => {
        const seatsForThisType = selectedSeats.filter((s) => s.ticketTypeId === ticketId);
        return (
          <CheckoutModal
            key={ticketId}
            show={true}
            ticketType={ticket}
            seatCount={seatsForThisType.length}
            onClose={() => {
              setCheckoutTickets((prev) => {
                const next = new Map(prev);
                next.delete(ticketId);
                return next;
              });
            }}
            onSubmit={async (quantity, attendees) => {
              await handleCheckout(ticketId, quantity, attendees);
            }}
          />
        );
      })}
    </>
  );
};

export default EventDetail;


