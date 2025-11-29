import React, { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
  Table,
  Tab,
  Tabs,
} from 'react-bootstrap';
import { toast } from 'react-toastify';
import { EventListItem, Venue, Organizer, Category, TicketType } from '../../types';
import { fetchEvents, fetchEventDetail, createEvent, updateEvent, deleteEvent, EventCreatePayload } from '../../api/events';
import { fetchTicketTypes, createTicketType, updateTicketType, deleteTicketType, TicketTypeCreatePayload } from '../../api/ticketTypes';
import { fetchVenues } from '../../api/venues';
import { fetchOrganizers } from '../../api/organizers';
import { fetchCategories } from '../../api/categories';
import SeatMap from '../../components/SeatMap';
import { generateSeats, deleteSeatsBySection, fetchSeatMap, SeatResponse } from '../../api/seats';
import { useSignalR } from '../../hooks/useSignalR';

const eventStatusOptions = [
  { value: 0, label: 'Nháp', color: 'secondary' },
  { value: 1, label: 'Đã xuất bản', color: 'success' },
  { value: 2, label: 'Đã hủy', color: 'danger' },
  { value: 3, label: 'Đã hoàn thành', color: 'info' },
];

const toLocalInputValue = (isoDate?: string | null) => {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const tzOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
};

const fromLocalInputValue = (localValue: string) => {
  if (!localValue) return '';
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
};

const AdminEvents: React.FC = () => {
  const [events, setEvents] = useState<EventListItem[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [organizers, setOrganizers] = useState<Organizer[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEventModal, setShowEventModal] = useState(false);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState<EventCreatePayload>({
    name: '',
    slug: '',
    description: '',
    startTime: new Date().toISOString(),
    endTime: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    venueId: '',
    organizerId: '',
    categoryId: '',
    status: 0,
    coverImageUrl: '',
  });
  const [editingEvent, setEditingEvent] = useState<EventListItem | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [ticketTypes, setTicketTypes] = useState<TicketType[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [ticketForm, setTicketForm] = useState<TicketTypeCreatePayload>({
    name: '',
    description: '',
    price: 0,
    quantityTotal: 0,
    salesStart: '',
    salesEnd: '',
    isActive: true,
  });
  const [editingTicket, setEditingTicket] = useState<TicketType | null>(null);
  const [seatForm, setSeatForm] = useState({
    section: 'A',
    startRow: 1,
    rowCount: 5,
    startCol: 1,
    colCount: 10,
    price: 0,
    ticketTypeId: '',
  });
  const [generatingSeats, setGeneratingSeats] = useState(false);
  const [seatMapRefreshKey, setSeatMapRefreshKey] = useState(0);
  const [seatMapData, setSeatMapData] = useState<SeatResponse[]>([]);
  const [deletingSeats, setDeletingSeats] = useState(false);
  const { connection } = useSignalR();
  const resetSeatForm = () => {
    setSeatForm({
      section: 'A',
      startRow: 1,
      rowCount: 5,
      startCol: 1,
      colCount: 10,
      price: 0,
      ticketTypeId: '',
    });
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [eventsData, venuesData, organizersData, categoriesData] = await Promise.all([
        fetchEvents({ pageSize: 100 }),
        fetchVenues(),
        fetchOrganizers(),
        fetchCategories(),
      ]);
      setEvents(eventsData.items);
      setVenues(venuesData);
      setOrganizers(organizersData);
      setCategories(categoriesData);
    } catch (err) {
      console.error(err);
      setError('Không thể tải dữ liệu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!connection || connection.state !== 'Connected') return;

    const handleStatusUpdated = (payload: any) => {
      if (!payload?.eventId) return;
      setEvents((prev) =>
        prev.map((evt) => (evt.id === payload.eventId ? { ...evt, status: payload.status ?? evt.status } : evt))
      );
    };

    const handleTicketStatsUpdated = (payload: any) => {
      if (!payload?.eventId) return;
      if (selectedEventId && payload.eventId === selectedEventId) {
        setTicketTypes((prev) =>
          prev.map((ticket) => {
            const updated = payload.ticketTypes?.find((t: any) => t.id === ticket.id);
            if (!updated) return ticket;
            return {
              ...ticket,
              quantitySold: updated.quantitySold ?? ticket.quantitySold,
              quantityTotal: updated.quantityTotal ?? ticket.quantityTotal,
              isActive: updated.isActive ?? ticket.isActive,
            };
          })
        );
      }
    };

    connection.on('EventStatusUpdated', handleStatusUpdated);
    connection.on('TicketTypeStatsUpdated', handleTicketStatsUpdated);

    return () => {
      connection.off('EventStatusUpdated', handleStatusUpdated);
      connection.off('TicketTypeStatsUpdated', handleTicketStatsUpdated);
    };
  }, [connection, selectedEventId]);

  const openCreateEvent = () => {
    setEditingEvent(null);
    setEventForm({
      name: '',
      slug: '',
      description: '',
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      venueId: '',
      organizerId: '',
      categoryId: '',
      status: 0,
      coverImageUrl: '',
    });
    setShowEventModal(true);
  };

  const openEditEvent = async (event: EventListItem) => {
    try {
      const detail = await fetchEventDetail(event.id);
      setEditingEvent(event);
      setEventForm({
        name: detail.name,
        slug: detail.slug || '',
        description: detail.description || '',
        startTime: detail.startTime,
        endTime: detail.endTime,
        venueId: detail.venueId,
        organizerId: detail.organizerId,
        categoryId: detail.categoryId || '',
        status: detail.status,
        coverImageUrl: detail.coverImageUrl || '',
      });
      setShowEventModal(true);
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải chi tiết sự kiện');
    }
  };

  const closeEventModal = () => {
    if (saving) return;
    setShowEventModal(false);
    setEditingEvent(null);
  };

  const handleEventSubmit = async () => {
    if (!eventForm.name.trim()) {
      toast.error('Tên sự kiện không được để trống');
      return;
    }
    if (!eventForm.venueId || !eventForm.organizerId) {
      toast.error('Vui lòng chọn địa điểm và nhà tổ chức');
      return;
    }
    if (new Date(eventForm.endTime) <= new Date(eventForm.startTime)) {
      toast.error('Thời gian kết thúc phải sau thời gian bắt đầu');
      return;
    }

    try {
      setSaving(true);
      const payload: EventCreatePayload = {
        ...eventForm,
        slug: eventForm.slug?.trim() || undefined,
        description: eventForm.description?.trim() || undefined,
        categoryId: eventForm.categoryId || undefined,
        coverImageUrl: eventForm.coverImageUrl?.trim() || undefined,
      };

      if (editingEvent) {
        await updateEvent(editingEvent.id, payload);
        toast.success('Cập nhật sự kiện thành công');
      } else {
        await createEvent(payload);
        toast.success('Tạo sự kiện mới thành công');
      }

      closeEventModal();
      loadData();
    } catch (err) {
      console.error(err);
      toast.error('Không thể lưu sự kiện.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    const event = events.find((e) => e.id === id);
    if (!event) return;
    if (!window.confirm(`Xóa sự kiện "${event.name}"?`)) return;

    try {
      setDeletingId(id);
      await deleteEvent(id);
      toast.success('Đã xóa sự kiện');
      loadData();
    } catch (err) {
      console.error(err);
      toast.error('Không thể xóa sự kiện.');
    } finally {
      setDeletingId(null);
    }
  };

  const openManageTickets = async (eventId: string) => {
    setSelectedEventId(eventId);
    setTicketForm({
      name: '',
      description: '',
      price: 0,
      quantityTotal: 0,
      salesStart: '',
      salesEnd: '',
      isActive: true,
    });
    setEditingTicket(null);
    resetSeatForm();
    setGeneratingSeats(false);
    setSeatMapRefreshKey((prev) => prev + 1);
    await loadTicketTypes(eventId);
    setShowTicketModal(true);
  };

  const loadTicketTypes = async (eventId: string) => {
    try {
      setLoadingTickets(true);
      const data = await fetchTicketTypes(eventId, true);
      setTicketTypes(data);
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải danh sách vé');
    } finally {
      setLoadingTickets(false);
    }
  };

  const openEditTicket = (ticket: TicketType) => {
    setEditingTicket(ticket);
    setTicketForm({
      name: ticket.name,
      description: ticket.description || '',
      price: ticket.price,
      quantityTotal: ticket.quantityTotal,
      salesStart: toLocalInputValue(ticket.salesStart),
      salesEnd: toLocalInputValue(ticket.salesEnd),
      isActive: ticket.isActive,
    });
  };

  const handleTicketSubmit = async () => {
    if (!selectedEventId) return;
    if (!ticketForm.name.trim()) {
      toast.error('Tên loại vé không được để trống');
      return;
    }
    if (ticketForm.price < 0) {
      toast.error('Giá vé không được âm');
      return;
    }
    if (ticketForm.quantityTotal <= 0) {
      toast.error('Số lượng vé phải lớn hơn 0');
      return;
    }

    try {
      setSaving(true);
      const payload: TicketTypeCreatePayload = {
        ...ticketForm,
        description: ticketForm.description?.trim() || undefined,
        salesStart: ticketForm.salesStart ? new Date(ticketForm.salesStart).toISOString() : undefined,
        salesEnd: ticketForm.salesEnd ? new Date(ticketForm.salesEnd).toISOString() : undefined,
      };

      if (editingTicket) {
        await updateTicketType(selectedEventId, editingTicket.id, payload);
        toast.success('Cập nhật loại vé thành công');
      } else {
        await createTicketType(selectedEventId, payload);
        toast.success('Tạo loại vé mới thành công');
      }

      setEditingTicket(null);
      await loadTicketTypes(selectedEventId);
      setTicketForm({
        name: '',
        description: '',
        price: 0,
        quantityTotal: 0,
        salesStart: '',
        salesEnd: '',
        isActive: true,
      });
    } catch (err) {
      console.error(err);
      toast.error('Không thể lưu loại vé.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTicket = async (ticketId: string) => {
    if (!selectedEventId) return;
    const ticket = ticketTypes.find((t) => t.id === ticketId);
    if (!ticket) return;
    if (!window.confirm(`Xóa loại vé "${ticket.name}"?`)) return;

    try {
      await deleteTicketType(selectedEventId, ticketId);
      toast.success('Đã xóa loại vé');
      await loadTicketTypes(selectedEventId);
    } catch (err) {
      console.error(err);
      toast.error('Không thể xóa loại vé.');
    }
  };

  const loadSeatMap = async () => {
    if (!selectedEventId) return;
    try {
      const data = await fetchSeatMap(selectedEventId);
      setSeatMapData(data.seats);
    } catch (err) {
      console.error('Failed to load seat map:', err);
    }
  };

  useEffect(() => {
    if (selectedEventId) {
      loadSeatMap();
    }
  }, [selectedEventId, seatMapRefreshKey]);

  const handleDeleteSection = async (section: string) => {
    if (!selectedEventId) return;
    if (!confirm(`Bạn có chắc muốn xóa toàn bộ section "${section}"?`)) return;

    try {
      setDeletingSeats(true);
      await deleteSeatsBySection(selectedEventId, section);
      toast.success(`Đã xóa section "${section}" thành công.`);
      setSeatMapRefreshKey((prev) => prev + 1);
      await loadSeatMap();
    } catch (err: any) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Không thể xóa section.');
    } finally {
      setDeletingSeats(false);
    }
  };

  const handleGenerateSeats = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedEventId) return;

    const section = seatForm.section.trim();
    if (!section) {
      toast.error('Vui lòng nhập khu vực/section.');
      return;
    }

    if (seatForm.startRow <= 0 || seatForm.startCol <= 0) {
      toast.error('Hàng và cột bắt đầu phải từ 1 trở lên.');
      return;
    }

    if (seatForm.rowCount <= 0 || seatForm.colCount <= 0) {
      toast.error('Số hàng/cột phải lớn hơn 0.');
      return;
    }

    if (seatForm.price < 0) {
      toast.error('Giá ghế không hợp lệ.');
      return;
    }

    if (seatForm.price <= 0 && !seatForm.ticketTypeId) {
      toast.error('Nhập giá ghế hoặc chọn loại vé để lấy giá.');
      return;
    }

    try {
      setGeneratingSeats(true);
      const result = await generateSeats(selectedEventId, {
        section,
        startRow: seatForm.startRow,
        rowCount: seatForm.rowCount,
        startCol: seatForm.startCol,
        colCount: seatForm.colCount,
        price: seatForm.price,
        ticketTypeId: seatForm.ticketTypeId || undefined,
      });

      if (result.seatsCreated > 0) {
        toast.success(
          `Đã tạo ${result.seatsCreated} ghế mới${
            result.seatsSkipped ? `, bỏ qua ${result.seatsSkipped} ghế trùng` : ''
          }`
        );
      } else {
        toast.info('Không có ghế nào được tạo (trùng vị trí).');
      }

      setSeatMapRefreshKey((prev) => prev + 1);
    } catch (err) {
      console.error(err);
      toast.error('Không thể tạo ghế. Vui lòng thử lại.');
    } finally {
      setGeneratingSeats(false);
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h4 className="fw-semibold mb-1">Sự kiện và Loại vé</h4>
          <p className="text-muted mb-0">Quản lý sự kiện và các loại vé tương ứng.</p>
        </div>
        <Button onClick={openCreateEvent}>+ Thêm sự kiện</Button>
      </div>

      {loading ? (
        <div className="d-flex justify-content-center py-5">
          <Spinner animation="border" />
        </div>
      ) : error ? (
        <Alert variant="danger">{error}</Alert>
      ) : events.length === 0 ? (
        <Alert variant="info">Chưa có sự kiện nào. Hãy tạo mới.</Alert>
      ) : (
        <Table responsive hover className="align-middle">
          <thead>
            <tr>
              <th>Tên sự kiện</th>
              <th>Thời gian</th>
              <th>Địa điểm</th>
              <th>Trạng thái</th>
              <th style={{ width: 200 }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => {
              const statusInfo = eventStatusOptions.find((s) => s.value === event.status);
              return (
                <tr key={event.id}>
                  <td className="fw-semibold">{event.name}</td>
                  <td className="text-muted small">
                    {new Date(event.startTime).toLocaleString('vi-VN')}
                  </td>
                  <td className="text-muted">{event.venueName}</td>
                  <td>
                    <Badge bg={statusInfo?.color || 'secondary'}>
                      {statusInfo?.label || 'Unknown'}
                    </Badge>
                  </td>
                  <td className="d-flex gap-2">
                    <Button size="sm" variant="outline-primary" onClick={() => openManageTickets(event.id)}>
                      Quản lý vé
                    </Button>
                    <Button size="sm" variant="outline-secondary" onClick={() => openEditEvent(event)}>
                      Sửa
                    </Button>
                    <Button
                      size="sm"
                      variant="outline-danger"
                      onClick={() => handleDeleteEvent(event.id)}
                      disabled={deletingId === event.id}
                    >
                      {deletingId === event.id ? 'Đang xóa...' : 'Xóa'}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}

      {/* Event Modal */}
      <Modal show={showEventModal} onHide={closeEventModal} size="lg" centered>
        <Modal.Header closeButton={!saving}>
          <Modal.Title>{editingEvent ? 'Cập nhật sự kiện' : 'Thêm sự kiện mới'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Row className="g-3">
              <Col md={8}>
                <Form.Group controlId="eventName">
                  <Form.Label>Tên sự kiện</Form.Label>
                  <Form.Control
                    value={eventForm.name}
                    onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
                    disabled={saving}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group controlId="eventStatus">
                  <Form.Label>Trạng thái</Form.Label>
                  <Form.Select
                    value={eventForm.status}
                    onChange={(e) => setEventForm({ ...eventForm, status: Number(e.target.value) })}
                    disabled={saving}
                  >
                    {eventStatusOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="eventStart">
                  <Form.Label>Thời gian bắt đầu</Form.Label>
                  <Form.Control
                    type="datetime-local"
                    value={toLocalInputValue(eventForm.startTime)}
                    onChange={(e) => {
                      const nextStart = fromLocalInputValue(e.target.value);
                      setEventForm({
                        ...eventForm,
                        startTime: nextStart,
                        endTime:
                          eventForm.endTime &&
                          new Date(eventForm.endTime) < new Date(nextStart)
                            ? nextStart
                            : eventForm.endTime,
                      });
                    }}
                    disabled={saving}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="eventEnd">
                  <Form.Label>Thời gian kết thúc</Form.Label>
                  <Form.Control
                    type="datetime-local"
                    value={toLocalInputValue(eventForm.endTime)}
                    min={toLocalInputValue(eventForm.startTime) || undefined}
                    onChange={(e) =>
                      setEventForm({
                        ...eventForm,
                        endTime: fromLocalInputValue(e.target.value),
                      })
                    }
                    disabled={saving}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="eventVenue">
                  <Form.Label>Địa điểm</Form.Label>
                  <Form.Select
                    value={eventForm.venueId}
                    onChange={(e) => setEventForm({ ...eventForm, venueId: e.target.value })}
                    disabled={saving}
                    required
                  >
                    <option value="">Chọn địa điểm</option>
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="eventOrganizer">
                  <Form.Label>Nhà tổ chức</Form.Label>
                  <Form.Select
                    value={eventForm.organizerId}
                    onChange={(e) => setEventForm({ ...eventForm, organizerId: e.target.value })}
                    disabled={saving}
                    required
                  >
                    <option value="">Chọn nhà tổ chức</option>
                    {organizers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="eventCategory">
                  <Form.Label>Danh mục</Form.Label>
                  <Form.Select
                    value={eventForm.categoryId}
                    onChange={(e) => setEventForm({ ...eventForm, categoryId: e.target.value })}
                    disabled={saving}
                  >
                    <option value="">Không có</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="eventSlug">
                  <Form.Label>Slug (URL)</Form.Label>
                  <Form.Control
                    value={eventForm.slug}
                    onChange={(e) => setEventForm({ ...eventForm, slug: e.target.value })}
                    placeholder="event-slug"
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={12}>
                <Form.Group controlId="eventCover">
                  <Form.Label>Link ảnh bìa</Form.Label>
                  <Form.Control
                    value={eventForm.coverImageUrl}
                    onChange={(e) => setEventForm({ ...eventForm, coverImageUrl: e.target.value })}
                    placeholder="https://..."
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={12}>
                <Form.Group controlId="eventDescription">
                  <Form.Label>Mô tả</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={4}
                    value={eventForm.description}
                    onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={closeEventModal} disabled={saving}>
            Hủy
          </Button>
          <Button variant="primary" onClick={handleEventSubmit} disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Ticket Types Modal */}
      <Modal show={showTicketModal} onHide={() => setShowTicketModal(false)} size="xl" centered>
        <Modal.Header closeButton>
          <Modal.Title>Quản lý loại vé</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Tabs defaultActiveKey="list" className="mb-3">
            <Tab eventKey="list" title="Danh sách vé">
              {loadingTickets ? (
                <div className="d-flex justify-content-center py-3">
                  <Spinner animation="border" size="sm" />
                </div>
              ) : ticketTypes.length === 0 ? (
                <Alert variant="info">Chưa có loại vé nào. Hãy tạo mới.</Alert>
              ) : (
                <Table responsive hover size="sm" className="align-middle">
                  <thead>
                    <tr>
                      <th>Tên vé</th>
                      <th>Giá</th>
                      <th>Đã bán / Tổng</th>
                      <th>Trạng thái</th>
                      <th style={{ width: 120 }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ticketTypes.map((ticket) => (
                      <tr key={ticket.id}>
                        <td className="fw-semibold">{ticket.name}</td>
                        <td>{ticket.price.toLocaleString('vi-VN')} đ</td>
                        <td>
                          {ticket.quantitySold} / {ticket.quantityTotal}
                        </td>
                        <td>
                          <Badge bg={ticket.isActive ? 'success' : 'secondary'}>
                            {ticket.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="d-flex gap-1">
                          <Button
                            size="sm"
                            variant="outline-primary"
                            onClick={() => openEditTicket(ticket)}
                          >
                            Sửa
                          </Button>
                          <Button
                            size="sm"
                            variant="outline-danger"
                            onClick={() => handleDeleteTicket(ticket.id)}
                          >
                            Xóa
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Tab>
            <Tab eventKey="seats" title="Sơ đồ ghế">
              {!selectedEventId ? (
                <Alert variant="info">Chọn sự kiện để quản lý sơ đồ ghế.</Alert>
              ) : (
                <Row className="g-3">
                  <Col lg={7}>
                    <div className="border rounded p-3 h-100">
                      <div className="d-flex justify-content-between align-items-center mb-3">
                        <h6 className="fw-semibold mb-0">Sơ đồ hiện tại</h6>
                        <Button
                          variant="link"
                          size="sm"
                          onClick={() => setSeatMapRefreshKey((prev) => prev + 1)}
                        >
                          Làm mới
                        </Button>
                      </div>
                      <SeatMap
                        eventId={selectedEventId}
                        showControls={false}
                        refreshKey={seatMapRefreshKey}
                      />
                    </div>
                  </Col>
                  <Col lg={5}>
                    <div className="border rounded p-3 h-100">
                      <h6 className="fw-semibold mb-3">Tạo ghế hàng loạt</h6>
                      <Form onSubmit={handleGenerateSeats} className="d-grid gap-3">
                        <Row className="g-2">
                          <Col md={6}>
                            <Form.Group controlId="seatSection">
                              <Form.Label>Section</Form.Label>
                              <Form.Control
                                value={seatForm.section}
                                onChange={(e) => setSeatForm({ ...seatForm, section: e.target.value })}
                                placeholder="Ví dụ: A"
                                disabled={generatingSeats}
                                required
                              />
                            </Form.Group>
                          </Col>
                          <Col md={3}>
                            <Form.Group controlId="seatStartRow">
                              <Form.Label>Bắt đầu hàng</Form.Label>
                              <Form.Control
                                type="number"
                                min={1}
                                value={seatForm.startRow}
                                onChange={(e) =>
                                  setSeatForm({ ...seatForm, startRow: Number(e.target.value) })
                                }
                                disabled={generatingSeats}
                                required
                              />
                            </Form.Group>
                          </Col>
                          <Col md={3}>
                            <Form.Group controlId="seatRowCount">
                              <Form.Label>Số hàng</Form.Label>
                              <Form.Control
                                type="number"
                                min={1}
                                value={seatForm.rowCount}
                                onChange={(e) =>
                                  setSeatForm({ ...seatForm, rowCount: Number(e.target.value) })
                                }
                                disabled={generatingSeats}
                                required
                              />
                            </Form.Group>
                          </Col>
                        </Row>
                        <Row className="g-2">
                          <Col md={3}>
                            <Form.Group controlId="seatStartCol">
                              <Form.Label>Bắt đầu cột</Form.Label>
                              <Form.Control
                                type="number"
                                min={1}
                                value={seatForm.startCol}
                                onChange={(e) =>
                                  setSeatForm({ ...seatForm, startCol: Number(e.target.value) })
                                }
                                disabled={generatingSeats}
                                required
                              />
                            </Form.Group>
                          </Col>
                          <Col md={3}>
                            <Form.Group controlId="seatColCount">
                              <Form.Label>Số cột</Form.Label>
                              <Form.Control
                                type="number"
                                min={1}
                                value={seatForm.colCount}
                                onChange={(e) =>
                                  setSeatForm({ ...seatForm, colCount: Number(e.target.value) })
                                }
                                disabled={generatingSeats}
                                required
                              />
                            </Form.Group>
                          </Col>
                          <Col md={6}>
                            <Form.Group controlId="seatTicketType">
                              <Form.Label>Loại vé</Form.Label>
                              <Form.Select
                                value={seatForm.ticketTypeId}
                                onChange={(e) =>
                                  setSeatForm({ ...seatForm, ticketTypeId: e.target.value })
                                }
                                disabled={generatingSeats || ticketTypes.length === 0}
                              >
                                <option value="">Không gắn loại vé</option>
                                {ticketTypes.map((ticket) => (
                                  <option key={ticket.id} value={ticket.id}>
                                    {ticket.name} – {ticket.price.toLocaleString('vi-VN')} đ
                                  </option>
                                ))}
                              </Form.Select>
                              <Form.Text className="text-muted">
                                Để trống nếu không cần gắn với loại vé.
                              </Form.Text>
                            </Form.Group>
                          </Col>
                        </Row>
                        <Form.Group controlId="seatPrice">
                          <Form.Label>Giá ghế (đồng)</Form.Label>
                          <Form.Control
                            type="number"
                            min={0}
                            step={1000}
                            value={seatForm.price}
                            onChange={(e) =>
                              setSeatForm({ ...seatForm, price: Number(e.target.value) })
                            }
                            disabled={generatingSeats}
                          />
                          <Form.Text className="text-muted">
                            Để 0 để dùng giá từ loại vé (nếu đã chọn).
                          </Form.Text>
                        </Form.Group>
                        <div className="d-flex gap-2">
                          <Button type="submit" disabled={generatingSeats}>
                            {generatingSeats ? 'Đang tạo...' : 'Tạo ghế'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline-secondary"
                            onClick={() => resetSeatForm()}
                            disabled={generatingSeats}
                          >
                            Đặt lại
                          </Button>
                        </div>
                      </Form>
                      
                      <hr className="my-4" />
                      
                      <div>
                        <h6 className="fw-semibold mb-3">Quản lý sections</h6>
                        {(() => {
                          const sections = Array.from(new Set(seatMapData.map(s => s.section))).sort();
                          if (sections.length === 0) {
                            return <Alert variant="info" className="mb-0">Chưa có section nào.</Alert>;
                          }
                          return (
                            <div className="d-grid gap-2">
                              {sections.map((section) => {
                                const sectionSeats = seatMapData.filter(s => s.section === section);
                                const soldCount = sectionSeats.filter(s => s.status === 2).length;
                                const availableCount = sectionSeats.filter(s => s.status === 0).length;
                                return (
                                  <div key={section} className="border rounded p-2 d-flex justify-content-between align-items-center">
                                    <div>
                                      <strong>{section}</strong>
                                      <div className="small text-muted">
                                        {sectionSeats.length} ghế · {availableCount} trống · {soldCount} đã bán
                                      </div>
                                    </div>
                                    <Button
                                      variant="outline-danger"
                                      size="sm"
                                      onClick={() => handleDeleteSection(section)}
                                      disabled={deletingSeats || soldCount > 0}
                                      title={soldCount > 0 ? 'Không thể xóa section có ghế đã bán' : ''}
                                    >
                                      Xóa
                                    </Button>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </Col>
                </Row>
              )}
            </Tab>
            <Tab eventKey="create" title={editingTicket ? 'Sửa vé' : 'Thêm vé mới'}>
              <Form>
                <Row className="g-3">
                  <Col md={6}>
                    <Form.Group controlId="ticketName">
                      <Form.Label>Tên loại vé</Form.Label>
                      <Form.Control
                        value={ticketForm.name}
                        onChange={(e) => setTicketForm({ ...ticketForm, name: e.target.value })}
                        disabled={saving}
                        required
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group controlId="ticketPrice">
                      <Form.Label>Giá vé (đồng)</Form.Label>
                      <Form.Control
                        type="number"
                        min={0}
                        step={1000}
                        value={ticketForm.price}
                        onChange={(e) => setTicketForm({ ...ticketForm, price: Number(e.target.value) })}
                        disabled={saving}
                        required
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group controlId="ticketQuantity">
                      <Form.Label>Số lượng vé</Form.Label>
                      <Form.Control
                        type="number"
                        min={1}
                        value={ticketForm.quantityTotal}
                        onChange={(e) =>
                          setTicketForm({ ...ticketForm, quantityTotal: Number(e.target.value) })
                        }
                        disabled={saving}
                        required
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group controlId="ticketActive">
                      <Form.Label>Trạng thái</Form.Label>
                      <Form.Check
                        type="switch"
                        checked={ticketForm.isActive}
                        onChange={(e) => setTicketForm({ ...ticketForm, isActive: e.target.checked })}
                        label={ticketForm.isActive ? 'Đang bán' : 'Tạm dừng'}
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group controlId="ticketSalesStart">
                      <Form.Label>Bắt đầu bán</Form.Label>
                      <Form.Control
                        type="datetime-local"
                        value={ticketForm.salesStart}
                        onChange={(e) => setTicketForm({ ...ticketForm, salesStart: e.target.value })}
                        disabled={saving}
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group controlId="ticketSalesEnd">
                      <Form.Label>Kết thúc bán</Form.Label>
                      <Form.Control
                        type="datetime-local"
                        value={ticketForm.salesEnd}
                        onChange={(e) => setTicketForm({ ...ticketForm, salesEnd: e.target.value })}
                        disabled={saving}
                      />
                    </Form.Group>
                  </Col>
                  <Col md={12}>
                    <Form.Group controlId="ticketDescription">
                      <Form.Label>Mô tả</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={2}
                        value={ticketForm.description}
                        onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
                        disabled={saving}
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </Form>
              <div className="mt-3">
                <Button variant="primary" onClick={handleTicketSubmit} disabled={saving}>
                  {saving ? 'Đang lưu...' : editingTicket ? 'Cập nhật' : 'Tạo vé'}
                </Button>
                {editingTicket && (
                  <Button
                    variant="secondary"
                    className="ms-2"
                    onClick={() => {
                      setEditingTicket(null);
                      setTicketForm({
                        name: '',
                        description: '',
                        price: 0,
                        quantityTotal: 0,
                        salesStart: '',
                        salesEnd: '',
                        isActive: true,
                      });
                    }}
                  >
                    Hủy chỉnh sửa
                  </Button>
                )}
              </div>
            </Tab>
          </Tabs>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowTicketModal(false)}>
            Đóng
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default AdminEvents;
