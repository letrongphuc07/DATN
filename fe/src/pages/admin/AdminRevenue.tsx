import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, ButtonGroup, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import { fetchRevenueSeries, fetchTopEvents } from '../../api/stats';
import { RevenueSeriesResponse, TopEventStats } from '../../types';

const RANGE_OPTIONS = [
  { label: '7 ngày', value: 7 },
  { label: '30 ngày', value: 30 },
  { label: '90 ngày', value: 90 },
];

const formatCurrency = (value: number) =>
  value.toLocaleString('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });

const formatNumber = (value: number) => value.toLocaleString('vi-VN');

const getDateString = (date: Date) => date.toISOString().split('T')[0];

const AdminRevenue: React.FC = () => {
  const today = useMemo(() => getDateString(new Date()), []);
  const [quickRange, setQuickRange] = useState<number>(RANGE_OPTIONS[1].value);
  const [from, setFrom] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - (RANGE_OPTIONS[1].value - 1));
    return getDateString(date);
  });
  const [to, setTo] = useState(today);

  const [series, setSeries] = useState<RevenueSeriesResponse | null>(null);
  const [topEvents, setTopEvents] = useState<TopEventStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [seriesData, topEventsData] = await Promise.all([
        fetchRevenueSeries({ from, to }),
        fetchTopEvents({ limit: 10, days: quickRange }),
      ]);
      setSeries(seriesData);
      setTopEvents(topEventsData);
    } catch (err) {
      console.error(err);
      setError('Không thể tải dữ liệu doanh thu. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  }, [from, to, quickRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleQuickRangeChange = (value: number) => {
    setQuickRange(value);
    const newTo = new Date();
    const newFrom = new Date();
    newFrom.setDate(newTo.getDate() - (value - 1));
    setFrom(getDateString(newFrom));
    setTo(getDateString(newTo));
  };

  const totalRevenue = useMemo(
    () => series?.points.reduce((sum, point) => sum + point.revenue, 0) ?? 0,
    [series]
  );

  const totalOrders = useMemo(
    () => series?.points.reduce((sum, point) => sum + point.orders, 0) ?? 0,
    [series]
  );

  const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  return (
    <div>
      <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3 mb-4">
        <div>
          <h4 className="fw-semibold mb-1">Báo cáo doanh thu</h4>
          <p className="text-muted mb-0">
            Theo dõi doanh thu theo thời gian và top sự kiện bán chạy.
          </p>
        </div>
        <ButtonGroup>
          {RANGE_OPTIONS.map((option) => (
            <Button
              key={option.value}
              variant={option.value === quickRange ? 'primary' : 'outline-primary'}
              onClick={() => handleQuickRangeChange(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </ButtonGroup>
      </div>

      <Card className="border-0 card-shadow mb-4">
        <Card.Header className="bg-white fw-semibold">Bộ lọc thời gian</Card.Header>
        <Card.Body>
          <Row className="g-3 align-items-end">
            <Col md={4}>
              <Form.Group>
                <Form.Label>Từ ngày</Form.Label>
                <Form.Control
                  type="date"
                  value={from}
                  max={to}
                  onChange={(e) => setFrom(e.currentTarget.value)}
                />
              </Form.Group>
            </Col>
            <Col md={4}>
              <Form.Group>
                <Form.Label>Đến ngày</Form.Label>
                <Form.Control
                  type="date"
                  value={to}
                  min={from}
                  max={today}
                  onChange={(e) => setTo(e.currentTarget.value)}
                />
              </Form.Group>
            </Col>
            <Col md={4}>
              <Button className="w-100 py-2" onClick={loadData}>
                Áp dụng bộ lọc
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {error && <Alert variant="danger">{error}</Alert>}

      {loading ? (
        <div className="d-flex justify-content-center py-5">
          <Spinner animation="border" />
        </div>
      ) : (
        <>
          <Row className="g-3 mb-4">
            <Col md={6}>
              <Card className="border-0 card-shadow h-100">
                <Card.Body>
                  <Card.Title className="text-muted small mb-2">Tổng đơn hàng</Card.Title>
                  <div className="display-6 fw-bold text-success">{formatNumber(totalOrders)}</div>
                  <small className="text-muted">Đơn đã thanh toán</small>
                </Card.Body>
              </Card>
            </Col>
            <Col md={6}>
              <Card className="border-0 card-shadow h-100">
                <Card.Body>
                  <Card.Title className="text-muted small mb-2">Giá trị trung bình / đơn</Card.Title>
                  <div className="display-6 fw-bold text-warning">{formatCurrency(averageOrderValue)}</div>
                  <small className="text-muted">Chỉ tính đơn đã thanh toán</small>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          <Row className="g-3 mb-4">
            <Col xs={12}>
              <Card className="border-0 card-shadow h-100">
                <Card.Body>
                  <Card.Title className="text-muted small mb-2">Tổng doanh thu</Card.Title>
                  <div className="display-5 fw-bold text-primary">{formatCurrency(totalRevenue)}</div>
                  <small className="text-muted">
                    Từ {new Date(from).toLocaleDateString('vi-VN')} đến {new Date(to).toLocaleDateString('vi-VN')}
                  </small>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          <Row className="g-3 mb-4">
            <Col lg={7}>
              <Card className="border-0 card-shadow h-100">
                <Card.Header className="bg-white fw-semibold">Chi tiết doanh thu theo ngày</Card.Header>
                <Card.Body className="p-0">
                  {series?.points.length ? (
                    <div className="px-3 py-3" style={{ maxHeight: '400px', overflowY: 'auto' }}>
                      {[...series.points]
                        .slice()
                        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                        .map((point, index) => (
                        <div
                          key={point.date}
                          className="d-flex align-items-center gap-3 py-3 border-bottom"
                          style={{ minHeight: 72 }}
                        >
                          <div className="text-center" style={{ minWidth: 72 }}>
                            <div className="fw-semibold">
                              {new Date(point.date).toLocaleDateString('vi-VN', {
                                day: '2-digit',
                                month: '2-digit',
                              })}
                            </div>
                            <small className="text-muted">
                              {new Date(point.date).toLocaleDateString('vi-VN', { weekday: 'short' })}
                            </small>
                          </div>
                          <div
                            className="flex-grow-1 position-relative"
                            style={{ paddingLeft: 24 }}
                          >
                            <span
                              className="position-absolute translate-middle"
                              style={{
                                left: 0,
                                top: '50%',
                                width: 12,
                                height: 12,
                                borderRadius: '50%',
                                backgroundColor: index === 0 ? '#0d6efd' : '#dee2e6',
                                boxShadow: '0 0 0 4px rgba(13,110,253,0.1)',
                              }}
                            />
                            <div className="fw-semibold">{formatCurrency(point.revenue)}</div>
                            <small className="text-muted">{formatNumber(point.orders)} đơn hàng</small>
                          </div>
                          <div className="text-end">
                            <span className="badge bg-light text-dark">
                              +{formatCurrency(point.revenue)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center text-muted py-4">Không có dữ liệu trong khoảng thời gian này.</div>
                  )}
                </Card.Body>
              </Card>
            </Col>
            <Col lg={5}>
              <Card className="border-0 card-shadow h-100">
                <Card.Header className="bg-white fw-semibold">Top sự kiện bán chạy</Card.Header>
                <Card.Body className="p-0">
                  {topEvents.length ? (
                    <div className="table-responsive">
                      <Table hover className="mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>#</th>
                            <th>Sự kiện</th>
                            <th className="text-end">Doanh thu</th>
                            <th className="text-end">Vé</th>
                          </tr>
                        </thead>
                        <tbody>
                          {topEvents.map((event, index) => (
                            <tr key={event.eventId}>
                              <td>{index + 1}</td>
                              <td>
                                <div className="fw-semibold">{event.eventName}</div>
                                <small className="text-muted">
                                  {new Date(event.startTime).toLocaleDateString('vi-VN')}
                                </small>
                              </td>
                              <td className="text-end">{formatCurrency(event.revenue)}</td>
                              <td className="text-end">{formatNumber(event.ticketsSold)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    </div>
                  ) : (
                    <div className="text-center text-muted py-4">Chưa có dữ liệu.</div>
                  )}
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </>
      )}
    </div>
  );
};

export default AdminRevenue;