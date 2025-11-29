import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Row, Spinner, Table } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { fetchAdminOverviewStats, fetchRevenueSeries, fetchTopEvents } from '../api/stats';
import { AdminOverviewStats, RevenueSeriesPoint, TopEventStats } from '../types';
import { useSignalR } from '../hooks/useSignalR';

const QUICK_RANGES = [7, 30];

const formatCurrency = (value: number) =>
  value
    .toLocaleString('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
    .replace(' ', '\u00a0');

const formatMillionsFragment = (value: number) => {
  const millions = Math.floor(value / 1_000_000);
  const hundredThousands = Math.round((value % 1_000_000) / 100_000);
  if (hundredThousands >= 10) {
    return `${millions + 1}tr`;
  }
  return hundredThousands > 0 ? `${millions}tr${hundredThousands}` : `${millions}tr`;
};

const formatCompactUnits = (value: number) => {
  if (value >= 1_000_000_000) {
    const billions = Math.floor(value / 1_000_000_000);
    const remainder = value % 1_000_000_000;
    const remainderLabel =
      remainder >= 1_000_000
        ? formatMillionsFragment(remainder)
        : remainder >= 1_000
        ? `${Math.round(remainder / 1_000)}k`
        : remainder > 0
        ? remainder.toString()
        : '';
    return `${billions}tỷ${remainderLabel}`;
  }
  if (value >= 1_000_000) {
    return formatMillionsFragment(value);
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return value.toString();
};

const formatCompactCurrency = (value: number) => `${formatCompactUnits(value)}`;

const formatNumber = (value: number) => value.toLocaleString('vi-VN');

const formatDateLabel = (dateStr: string) => {
  const date = new Date(dateStr);
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
};

function getDateRangeStrings(days: number) {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - (days - 1));
  const toStr = to.toISOString().split('T')[0];
  const fromStr = from.toISOString().split('T')[0];
  return { fromStr, toStr };
}

const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { connection } = useSignalR();

  const [range, setRange] = useState(30);
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [revenueSeries, setRevenueSeries] = useState<RevenueSeriesPoint[]>([]);
  const [topEvents, setTopEvents] = useState<TopEventStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(
    async (showSpinner = true) => {
      const { fromStr, toStr } = getDateRangeStrings(range);
      try {
        if (showSpinner) {
          setLoading(true);
          setError(null);
        }
        const [overviewData, revenueData, topEventData] = await Promise.all([
          fetchAdminOverviewStats({ days: range }),
          fetchRevenueSeries({ from: fromStr, to: toStr }),
          fetchTopEvents({ limit: 5, days: range }),
        ]);
        setOverview(overviewData);
        setRevenueSeries(revenueData.points);
        setTopEvents(topEventData);
      } catch (err) {
        console.error(err);
        setError('Không thể tải dữ liệu thống kê. Vui lòng thử lại sau.');
      } finally {
        setLoading(false);
      }
    },
    [range]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!connection) return;
    const handler = () => loadData(false);
    connection.on('AdminStatsUpdated', handler);
    return () => {
      connection.off('AdminStatsUpdated', handler);
    };
  }, [connection, loadData]);

  const totalRevenueInRange = useMemo(
    () => revenueSeries.reduce((sum, point) => sum + point.revenue, 0),
    [revenueSeries]
  );

  const totalOrdersInRange = useMemo(
    () => revenueSeries.reduce((sum, point) => sum + point.orders, 0),
    [revenueSeries]
  );

  return (
    <>
      <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3 mb-4">
        <div>
          <h4 className="fw-semibold mb-1">Tổng quan hệ thống</h4>
          <p className="text-muted mb-0">
            Theo dõi số liệu trong {range} ngày gần nhất và hoạt động của các sự kiện.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          {QUICK_RANGES.map((value) => (
            <Button
              key={value}
              variant={value === range ? 'primary' : 'outline-primary'}
              onClick={() => setRange(value)}
              size="sm"
            >
              {value} ngày
            </Button>
          ))}
          <Button variant="success" size="sm" onClick={() => navigate('/admin/events')}>
            + Tạo sự kiện
          </Button>
          <div className="w-100" style={{ flexBasis: '100%' }} />
          <Button variant="outline-secondary" size="sm" onClick={() => navigate('/admin/revenue')}>
            Doanh thu
          </Button>
          <Button variant="outline-dark" size="sm" onClick={() => navigate('/admin/orders')}>
            Đơn hàng
          </Button>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {loading ? (
        <div className="d-flex justify-content-center py-5">
          <Spinner animation="border" />
        </div>
      ) : (
        <>
          <Row className="g-3 mb-4">
            <Col lg={3} md={6}>
              <Card className="border-0 card-shadow h-100">
                <Card.Body>
                  <Card.Title className="text-muted small mb-2">Tổng doanh thu</Card.Title>
                  <div
                    className="display-6 fw-bold text-primary"
                    style={{ fontSize: '2.25rem', whiteSpace: 'nowrap' }}
                  >
                    {formatCompactCurrency(overview?.totalRevenue ?? 0)}
                  </div>
                  <small className="text-muted">Trong {range} ngày</small>
                </Card.Body>
              </Card>
            </Col>
            <Col lg={3} md={6}>
              <Card className="border-0 card-shadow h-100">
                <Card.Body>
                  <Card.Title className="text-muted small mb-2">Đơn đã thanh toán</Card.Title>
                  <div className="display-6 fw-bold text-success">
                    {formatNumber(overview?.ordersPaid ?? 0)}
                  </div>
                  <small className="text-muted">
                    {formatNumber(overview?.ordersPending ?? 0)} chờ xử lý
                  </small>
                </Card.Body>
              </Card>
            </Col>
            <Col lg={3} md={6}>
              <Card className="border-0 card-shadow h-100">
                <Card.Body>
                  <Card.Title className="text-muted small mb-2">Vé đã bán</Card.Title>
                  <div className="display-6 fw-bold text-danger">
                    {formatNumber(overview?.ticketsSold ?? 0)}
                  </div>
                  <small className="text-muted">
                    {formatNumber(overview?.seatsAvailable ?? 0)} ghế còn trống
                  </small>
                </Card.Body>
              </Card>
            </Col>
            <Col lg={3} md={6}>
              <Card className="border-0 card-shadow h-100">
                <Card.Body>
                  <Card.Title className="text-muted small mb-2">Sự kiện đang hoạt động</Card.Title>
                  <div className="display-6 fw-bold text-warning">
                    {formatNumber(overview?.activeEvents ?? 0)}
                  </div>
                  <small className="text-muted">
                    {formatNumber(overview?.completedEvents ?? 0)} sự kiện đã kết thúc
                  </small>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          <Row className="g-3 mb-4">
            <Col lg={7}>
              <Card className="border-0 card-shadow h-100">
                <Card.Header className="bg-white d-flex justify-content-between align-items-center">
                  <div>
                    <div className="fw-semibold">Doanh thu theo ngày</div>
                    <small className="text-muted">
                      Tổng {formatCurrency(totalRevenueInRange)} • {formatNumber(totalOrdersInRange)} đơn
                    </small>
                  </div>
                </Card.Header>
                <Card.Body className="p-0">
                  {revenueSeries.length === 0 ? (
                    <div className="text-muted text-center py-5">Chưa có dữ liệu doanh thu.</div>
                  ) : (
                    <div className="px-3 py-3" style={{ maxHeight: 360, overflowY: 'auto' }}>
                      {revenueSeries.map((point, index) => (
                        <div
                          key={point.date}
                          className="d-flex align-items-center gap-3 py-3 border-bottom"
                          style={{ minHeight: 64 }}
                        >
                          <div className="text-center" style={{ minWidth: 64 }}>
                            <div className="fw-semibold">{formatDateLabel(point.date)}</div>
                            <small className="text-muted">
                              {new Date(point.date).toLocaleDateString('vi-VN', { weekday: 'short' })}
                            </small>
                          </div>
                          <div className="flex-grow-1 position-relative" style={{ paddingLeft: 24 }}>
                            <span
                              className="position-absolute translate-middle"
                              style={{
                                left: 0,
                                top: '50%',
                                width: 10,
                                height: 10,
                                borderRadius: '50%',
                                backgroundColor: index === 0 ? '#0d6efd' : '#dee2e6',
                                boxShadow: '0 0 0 4px rgba(13,110,253,0.1)',
                              }}
                            />
                            <div className="fw-semibold">{formatCurrency(point.revenue)}</div>
                            <small className="text-muted">{formatNumber(point.orders)} đơn hàng</small>
                          </div>
                          <div className="text-end">
                            <span className="badge bg-light text-dark">+{formatCurrency(point.revenue)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card.Body>
              </Card>
            </Col>
            <Col lg={5}>
              <Card className="border-0 card-shadow h-100">
                <Card.Header className="bg-white d-flex justify-content-between align-items-center">
                  <div className="fw-semibold">Sự kiện bán chạy</div>
                  <Badge bg="light" text="dark">
                    Top 5
                  </Badge>
                </Card.Header>
                <Card.Body>
                  {topEvents.length === 0 ? (
                    <div className="text-muted text-center py-4">Chưa có dữ liệu.</div>
                  ) : (
                    <Table borderless responsive className="align-middle mb-0">
                      <tbody>
                        {topEvents.map((event, idx) => (
                          <tr key={event.eventId}>
                            <td width={50}>
                              <Badge bg={idx === 0 ? 'primary' : idx === 1 ? 'info' : 'secondary'}>
                                #{idx + 1}
                              </Badge>
                            </td>
                            <td>
                              <div className="fw-semibold">{event.eventName}</div>
                              <small className="text-muted">
                                {new Date(event.startTime).toLocaleDateString('vi-VN')}
                              </small>
                            </td>
                            <td className="text-end">
                              <div className="fw-semibold">{formatCurrency(event.revenue)}</div>
                              <small className="text-muted">{formatNumber(event.ticketsSold)} vé</small>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </>
      )}
    </>
  );
};

export default AdminDashboard;
