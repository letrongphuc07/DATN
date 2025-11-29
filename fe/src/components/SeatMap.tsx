import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchSeatMap, holdSeats, releaseSeats, SeatMapResponse, SeatResponse } from '../api/seats';
import { useSignalR } from '../hooks/useSignalR';
import { TicketType } from '../types';

type Props = {
  eventId: string;
  showControls?: boolean;
  refreshKey?: number;
  onSelectionChange?: (seats: SeatResponse[]) => void;
  ticketTypes?: TicketType[];
};

function groupBySection(seats: SeatResponse[]) {
  const sections = new Map<string, SeatResponse[]>();
  for (const s of seats) {
    const section = s.section || 'Default';
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section)!.push(s);
  }
  return Array.from(sections.entries()).sort((a, b) => a[0].localeCompare(b[0]));
}

function groupByRow(seats: SeatResponse[]) {
  const rows = new Map<number, SeatResponse[]>();
  for (const s of seats) {
    if (!rows.has(s.row)) rows.set(s.row, []);
    rows.get(s.row)!.push(s);
  }
  for (const [, arr] of rows) {
    arr.sort((a, b) => a.col - b.col);
  }
  return Array.from(rows.entries()).sort((a, b) => a[0] - b[0]);
}

const SeatMap: React.FC<Props> = ({ eventId, showControls = true, refreshKey, onSelectionChange, ticketTypes = [] }) => {
  const { connection } = useSignalR();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<SeatMapResponse | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const sections = useMemo(() => (data ? groupBySection(data.seats) : []), [data]);

  // Load initial map
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const res = await fetchSeatMap(eventId);
        if (mounted) setData(res);
      } catch (e) {
        if (mounted) setError('Không thể tải sơ đồ ghế.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [eventId, refreshKey]);

  // SignalR join group and subscribe
  useEffect(() => {
    if (!connection || connection.state !== 'Connected') return;
    let unsub = false;
    const groupName = `event_${eventId}_seats`;

    const joinGroup = async () => {
      try {
        await connection.invoke('JoinOrderGroup', groupName);
      } catch (err) {
        console.error('[SeatMap] Không thể join group seats:', err);
      }
    };

    joinGroup();

    const handler = (payload: any) => {
      if (unsub || !payload) return;

      const payloadEventId = String(payload.eventId || '').toLowerCase();
      const currentEventId = String(eventId).toLowerCase();

      if (payloadEventId !== currentEventId) {
        return;
      }

      setData((prev) => {
        if (!prev) return prev;
        const seatSet = new Set<number>(payload.seatIds as number[]);
        const status = payload.status as number;
        const holdExpiresAt: string | undefined = payload.holdExpiresAt;
        const seats = prev.seats.map((s) => {
          if (seatSet.has(s.id)) {
            return { ...s, status, holdExpiresAt: status === 1 ? holdExpiresAt : undefined };
          }
          return s;
        });
        return { ...prev, seats };
      });
    };

    connection.on('SeatsUpdated', handler);

    const handleReconnected = async () => {
      if (unsub) return;
      await joinGroup();
    };

    connection.onreconnected(handleReconnected);

    return () => {
      unsub = true;
      connection.off('SeatsUpdated', handler);
      connection.invoke('LeaveOrderGroup', groupName).catch(() => {});
    };
  }, [connection, eventId]);

  const toggleSelect = (seat: SeatResponse) => {
    // Không cho chọn ghế đã bán hoặc đang được giữ
    if (!showControls || seat.status === 2 || seat.status === 1) return;
    const next = new Set(selected);
    if (next.has(seat.id)) {
      next.delete(seat.id);
    } else {
      next.add(seat.id);
    }
    setSelected(next);
  };

  useEffect(() => {
    if (!onSelectionChange || !data) return;
    const selectedSeats = data.seats.filter((s) => selected.has(s.id));
    onSelectionChange(selectedSeats);
  }, [selected, data, onSelectionChange]);

  const handleHold = async () => {
    if (!showControls || selected.size === 0) return;
    const seatsToHold = data?.seats.filter((s) => selected.has(s.id)) ?? [];
    if (seatsToHold.length === 0) return;
    if (seatsToHold.some((s) => s.status !== 0)) {
      toast.error('Chỉ có thể giữ những ghế đang trống.');
      return;
    }
    try {
      await holdSeats({ eventId, seatIds: Array.from(selected), ttlSeconds: 300 });
      const res = await fetchSeatMap(eventId);
      setData(res);
    } catch (err) {
      console.error(err);
      toast.error('Không thể giữ ghế. Vui lòng thử lại.');
    }
  };

  const handleRelease = async () => {
    if (!showControls || selected.size === 0) return;
    const seatsToRelease = data?.seats.filter((s) => selected.has(s.id)) ?? [];
    if (seatsToRelease.length === 0) return;
    if (seatsToRelease.every((s) => s.status !== 1)) {
      toast.info('Không có ghế nào đang được giữ để hủy.');
      return;
    }
    try {
      await releaseSeats(eventId, { seatIds: Array.from(selected) });
      const res = await fetchSeatMap(eventId);
      setData(res);
    } catch (err) {
      console.error(err);
      toast.error('Không thể huỷ giữ ghế. Vui lòng thử lại.');
    }
  };

  const handleClearSelection = () => {
    setSelected(new Set());
  };

  if (loading) return <Spinner animation="border" />;
  if (error) return <Alert variant="danger">{error}</Alert>;
  if (!data || sections.length === 0) return <Alert variant="info">Chưa có sơ đồ ghế cho sự kiện này.</Alert>;

  return (
    <div>
      <div className="d-flex align-items-center gap-2 mb-3">
        <div className="d-flex align-items-center gap-1"><div style={{ width: 16, height: 16, background: '#e9ecef', borderRadius: 4 }} /> <small>Trống</small></div>
        <div className="d-flex align-items-center gap-1"><div style={{ width: 16, height: 16, background: '#ffc107', borderRadius: 4 }} /> <small>Đang giữ</small></div>
        <div className="d-flex align-items-center gap-1"><div style={{ width: 16, height: 16, background: '#dc3545', borderRadius: 4 }} /> <small>Đã bán</small></div>
        {showControls && (
          <div className="ms-auto d-flex gap-2">
            <Button size="sm" variant="primary" onClick={handleHold} disabled={selected.size === 0}>Giữ ghế</Button>
            <Button size="sm" variant="outline-danger" onClick={handleRelease} disabled={selected.size === 0}>Hủy giữ</Button>
            <Button size="sm" variant="outline-secondary" onClick={handleClearSelection} disabled={selected.size === 0}>Bỏ chọn</Button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {sections.map(([section, sectionSeats]) => {
          const rows = groupByRow(sectionSeats);
          const firstSeat = sectionSeats[0];
          const ticketTypeId = firstSeat?.ticketTypeId;
          const sectionPrice = firstSeat?.price ?? 0;
          const ticketType = ticketTypeId ? ticketTypes.find((t) => t.id === ticketTypeId) : null;
          
          return (
            <div key={section}>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <h6 className="fw-semibold mb-0">Section {section}</h6>
                <div className="text-end">
                  {ticketType ? (
                    <small className="text-muted d-block">
                      <strong>{ticketType.name}</strong>
                    </small>
                  ) : null}
                  {sectionPrice > 0 && (
                    <small className="text-muted">
                      Giá: {sectionPrice.toLocaleString('vi-VN')} đ
                    </small>
                  )}
                </div>
              </div>
              <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
                <div style={{ display: 'inline-grid', gap: 8 }}>
                  {rows.map(([row, seats]) => (
                    <div key={row} style={{ display: 'grid', gridTemplateColumns: `repeat(${seats.length}, 36px)`, gap: 6 }}>
                      {seats.map((s) => {
                        const isSelected = selected.has(s.id);
                        const bg =
                          s.status === 2 ? '#dc3545' :
                          s.status === 1 ? '#ffc107' :
                          isSelected ? '#0d6efd' : '#e9ecef';
                        const color = s.status === 2 || s.status === 1 || isSelected ? '#fff' : '#212529';
                        const isDisabled = !showControls || s.status === 2 || s.status === 1;
                        return (
                          <button
                            key={s.id}
                            onClick={() => toggleSelect(s)}
                            disabled={isDisabled}
                            title={
                              s.status === 2 ? `Đã bán - Section ${section} - Hàng ${row} - Cột ${s.col}` :
                              s.status === 1 ? `Đang được giữ - Section ${section} - Hàng ${row} - Cột ${s.col}` :
                              `Section ${section} - Hàng ${row} - Cột ${s.col} - ${s.price.toLocaleString('vi-VN')}đ`
                            }
                            style={{
                              width: 36,
                              height: 36,
                              border: 'none',
                              borderRadius: 6,
                              background: bg,
                              color,
                              cursor: isDisabled ? 'not-allowed' : (showControls ? 'pointer' : 'default'),
                              fontWeight: 600,
                              opacity: isDisabled ? 0.7 : 1,
                            }}
                          >
                            {s.col}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SeatMap;
