import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { fetchEvents } from '../api/events';
import { EventListItem } from '../types';
import { useSignalR } from '../hooks/useSignalR';

const EventsList: React.FC = () => {
  const [events, setEvents] = useState<EventListItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const navigate = useNavigate();
  const { connection } = useSignalR();

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const data = await fetchEvents();
        if (mounted) setEvents(data.items);
      } catch (err) {
        console.error(err);
        if (mounted) setError('Không thể tải danh sách sự kiện, vui lòng thử lại.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!connection || connection.state !== 'Connected') return;
    const groupName = 'event_status';

    const joinGroup = async () => {
      try {
        await connection.invoke('JoinOrderGroup', groupName);
      } catch (err) {
        console.error('Không thể tham gia nhóm event_status:', err);
      }
    };

    joinGroup();

    const handler = (payload: any) => {
      if (!payload?.eventId) return;
      setEvents((prev) => {
        const exists = prev.some((evt) => evt.id === payload.eventId);
        if (!exists) return prev;
        if (payload.status === 1) {
          return prev.map((evt) => (evt.id === payload.eventId ? { ...evt, status: payload.status } : evt));
        }
        return prev.filter((evt) => evt.id !== payload.eventId);
      });
    };

    connection.on('EventStatusUpdated', handler);

    return () => {
      connection.off('EventStatusUpdated', handler);
      connection.invoke('LeaveOrderGroup', groupName).catch(() => {});
    };
  }, [connection]);

  const filtered = events.filter((evt) =>
    evt.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div>
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3">
        <div>
          <h3 className="fw-semibold mb-1">Sự kiện đang mở bán</h3>
          <p className="text-muted mb-0">Khám phá và chọn sự kiện phù hợp cho bạn.</p>
        </div>
        <Form className="d-flex" style={{ maxWidth: 300 }}>
          <Form.Control
            type="search"
            placeholder="Tìm kiếm sự kiện"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </Form>
      </div>

      {loading ? (
        <div className="d-flex justify-content-center py-5">
          <Spinner animation="border" />
        </div>
      ) : error ? (
        <Alert variant="danger">{error}</Alert>
      ) : filtered.length === 0 ? (
        <Alert variant="info">Chưa có sự kiện nào phù hợp.</Alert>
      ) : (
        <Row className="g-4">
          {filtered.map((event) => (
            <Col md={4} key={event.id}>
              <Card className="h-100 border-0 card-shadow">
                {event.coverImageUrl && (
                  <Card.Img variant="top" src={event.coverImageUrl} alt={event.name} style={{ height: 180, objectFit: 'cover' }} />
                )}
                <Card.Body className="d-flex flex-column">
                  <Card.Title>{event.name}</Card.Title>
                  <Card.Text className="text-muted mb-4">
                    {new Date(event.startTime).toLocaleString('vi-VN')} · {event.venueName}
                  </Card.Text>
                  <Button
                    variant="primary"
                    className="mt-auto"
                    onClick={() => navigate(`/events/${event.id}`)}
                  >
                    Xem chi tiết
                  </Button>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>
      )}
    </div>
  );
};

export default EventsList;


