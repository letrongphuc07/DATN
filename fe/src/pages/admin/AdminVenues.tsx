import React, { useEffect, useState } from 'react';
import { Alert, Button, Col, Form, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { Venue } from '../../types';
import { createVenue, deleteVenue, fetchVenues, updateVenue, VenuePayload } from '../../api/venues';

const emptyVenue: VenuePayload = {
  name: '',
  addressLine1: '',
  addressLine2: '',
  ward: '',
  district: '',
  city: '',
  province: '',
  country: '',
  postalCode: '',
  capacity: undefined,
  mapUrl: '',
};

const AdminVenues: React.FC = () => {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [form, setForm] = useState<VenuePayload>(emptyVenue);
  const [editingVenue, setEditingVenue] = useState<Venue | null>(null);

  const loadVenues = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchVenues();
      setVenues(data);
    } catch (err) {
      console.error(err);
      setError('Không thể tải danh sách địa điểm.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVenues();
  }, []);

  const openCreate = () => {
    setEditingVenue(null);
    setForm(emptyVenue);
    setShowModal(true);
  };

  const openEdit = (venue: Venue) => {
    setEditingVenue(venue);
    setForm({
      name: venue.name,
      addressLine1: venue.addressLine1 || '',
      addressLine2: venue.addressLine2 || '',
      ward: venue.ward || '',
      district: venue.district || '',
      city: venue.city || '',
      province: venue.province || '',
      country: venue.country || '',
      postalCode: venue.postalCode || '',
      capacity: venue.capacity,
      mapUrl: venue.mapUrl || '',
    });
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;
    setShowModal(false);
    setForm(emptyVenue);
    setEditingVenue(null);
  };

  const handleChange = (field: keyof VenuePayload, value: string) => {
    setForm((prev) => ({
      ...prev,
      [field]: field === 'capacity' ? (value ? Number(value) : undefined) : value,
    }));
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('Tên địa điểm không được để trống');
      return;
    }

    try {
      setSaving(true);
      const payload: VenuePayload = {
        ...form,
        name: form.name.trim(),
        addressLine1: form.addressLine1?.trim() || undefined,
        addressLine2: form.addressLine2?.trim() || undefined,
        ward: form.ward?.trim() || undefined,
        district: form.district?.trim() || undefined,
        city: form.city?.trim() || undefined,
        province: form.province?.trim() || undefined,
        country: form.country?.trim() || undefined,
        postalCode: form.postalCode?.trim() || undefined,
        capacity: form.capacity || undefined,
        mapUrl: form.mapUrl?.trim() || undefined,
      };

      if (editingVenue) {
        await updateVenue(editingVenue.id, payload);
        toast.success('Cập nhật địa điểm thành công');
      } else {
        await createVenue(payload);
        toast.success('Tạo địa điểm mới thành công');
      }

      closeModal();
      loadVenues();
    } catch (err) {
      console.error(err);
      toast.error('Không thể lưu địa điểm.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const venue = venues.find((v) => v.id === id);
    if (!venue) return;
    if (!window.confirm(`Xóa địa điểm "${venue.name}"?`)) return;

    try {
      setDeletingId(id);
      await deleteVenue(id);
      toast.success('Đã xóa địa điểm');
      loadVenues();
    } catch (err) {
      console.error(err);
      toast.error('Không thể xóa địa điểm.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h4 className="fw-semibold mb-1">Địa điểm tổ chức</h4>
          <p className="text-muted mb-0">Quản lý thông tin các địa điểm để gán cho sự kiện.</p>
        </div>
        <Button onClick={openCreate}>+ Thêm địa điểm</Button>
      </div>

      {loading ? (
        <div className="d-flex justify-content-center py-5">
          <Spinner animation="border" />
        </div>
      ) : error ? (
        <Alert variant="danger">{error}</Alert>
      ) : venues.length === 0 ? (
        <Alert variant="info">Chưa có địa điểm nào. Hãy tạo mới.</Alert>
      ) : (
        <Table responsive hover className="align-middle">
          <thead>
            <tr>
              <th>Tên địa điểm</th>
              <th>Địa chỉ</th>
              <th>Thành phố</th>
              <th>Sức chứa</th>
              <th style={{ width: 140 }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {venues.map((venue) => (
              <tr key={venue.id}>
                <td className="fw-semibold">{venue.name}</td>
                <td className="text-muted">{venue.addressLine1 || '-'}</td>
                <td className="text-muted">{venue.city || venue.province || '-'}</td>
                <td>{venue.capacity ? venue.capacity.toLocaleString('vi-VN') : '-'}</td>
                <td className="d-flex gap-2">
                  <Button size="sm" variant="outline-primary" onClick={() => openEdit(venue)}>
                    Sửa
                  </Button>
                  <Button
                    size="sm"
                    variant="outline-danger"
                    onClick={() => handleDelete(venue.id)}
                    disabled={deletingId === venue.id}
                  >
                    {deletingId === venue.id ? 'Đang xóa...' : 'Xóa'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Modal show={showModal} onHide={closeModal} size="lg" centered>
        <Modal.Header closeButton={!saving}>
          <Modal.Title>{editingVenue ? 'Cập nhật địa điểm' : 'Thêm địa điểm mới'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="venueName">
                  <Form.Label>Tên địa điểm</Form.Label>
                  <Form.Control
                    value={form.name}
                    onChange={(e) => handleChange('name', e.target.value)}
                    placeholder="VD: Saigon Exhibition Center"
                    disabled={saving}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="venueCapacity">
                  <Form.Label>Sức chứa (người)</Form.Label>
                  <Form.Control
                    type="number"
                    min={0}
                    value={form.capacity ?? ''}
                    onChange={(e) => handleChange('capacity', e.target.value)}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="venueAddress1">
                  <Form.Label>Địa chỉ</Form.Label>
                  <Form.Control
                    value={form.addressLine1}
                    onChange={(e) => handleChange('addressLine1', e.target.value)}
                    placeholder="Số nhà, đường"
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="venueAddress2">
                  <Form.Label>Địa chỉ bổ sung</Form.Label>
                  <Form.Control
                    value={form.addressLine2}
                    onChange={(e) => handleChange('addressLine2', e.target.value)}
                    placeholder="Tòa nhà, khu vực"
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group controlId="venueWard">
                  <Form.Label>Phường/Xã</Form.Label>
                  <Form.Control
                    value={form.ward}
                    onChange={(e) => handleChange('ward', e.target.value)}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group controlId="venueDistrict">
                  <Form.Label>Quận/Huyện</Form.Label>
                  <Form.Control
                    value={form.district}
                    onChange={(e) => handleChange('district', e.target.value)}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group controlId="venueCity">
                  <Form.Label>Thành phố</Form.Label>
                  <Form.Control
                    value={form.city}
                    onChange={(e) => handleChange('city', e.target.value)}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="venueProvince">
                  <Form.Label>Tỉnh/Bang</Form.Label>
                  <Form.Control
                    value={form.province}
                    onChange={(e) => handleChange('province', e.target.value)}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="venueCountry">
                  <Form.Label>Quốc gia</Form.Label>
                  <Form.Control
                    value={form.country}
                    onChange={(e) => handleChange('country', e.target.value)}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="venuePostal">
                  <Form.Label>Mã bưu chính</Form.Label>
                  <Form.Control
                    value={form.postalCode}
                    onChange={(e) => handleChange('postalCode', e.target.value)}
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="venueMap">
                  <Form.Label>Liên kết bản đồ</Form.Label>
                  <Form.Control
                    value={form.mapUrl}
                    onChange={(e) => handleChange('mapUrl', e.target.value)}
                    placeholder="https://maps.google.com/..."
                    disabled={saving}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={closeModal} disabled={saving}>
            Hủy
          </Button>
          <Button variant="primary" onClick={handleSubmit} disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default AdminVenues;


