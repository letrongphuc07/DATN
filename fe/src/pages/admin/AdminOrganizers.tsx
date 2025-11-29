import React, { useEffect, useState } from 'react';
import { Alert, Button, Form, Modal, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { Organizer } from '../../types';
import { createOrganizer, deleteOrganizer, fetchOrganizers, updateOrganizer, OrganizerPayload } from '../../api/organizers';

const emptyOrganizer: OrganizerPayload = {
  name: '',
  contactEmail: '',
  contactPhone: '',
  website: '',
  description: '',
  ownerUserId: '',
};

const AdminOrganizers: React.FC = () => {
  const [organizers, setOrganizers] = useState<Organizer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [form, setForm] = useState<OrganizerPayload>(emptyOrganizer);
  const [editingOrganizer, setEditingOrganizer] = useState<Organizer | null>(null);

  const loadOrganizers = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchOrganizers();
      setOrganizers(data);
    } catch (err) {
      console.error(err);
      setError('Không thể tải danh sách nhà tổ chức.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrganizers();
  }, []);

  const openCreate = () => {
    setEditingOrganizer(null);
    setForm(emptyOrganizer);
    setShowModal(true);
  };

  const openEdit = (organizer: Organizer) => {
    setEditingOrganizer(organizer);
    setForm({
      name: organizer.name,
      contactEmail: organizer.contactEmail || '',
      contactPhone: organizer.contactPhone || '',
      website: organizer.website || '',
      description: organizer.description || '',
      ownerUserId: organizer.ownerUserId || '',
    });
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;
    setShowModal(false);
    setForm(emptyOrganizer);
    setEditingOrganizer(null);
  };

  const handleChange = (field: keyof OrganizerPayload, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('Tên nhà tổ chức không được để trống');
      return;
    }

    try {
      setSaving(true);
      const payload: OrganizerPayload = {
        name: form.name.trim(),
        contactEmail: form.contactEmail?.trim() || undefined,
        contactPhone: form.contactPhone?.trim() || undefined,
        website: form.website?.trim() || undefined,
        description: form.description?.trim() || undefined,
        ownerUserId: form.ownerUserId?.trim() || undefined,
      };

      if (editingOrganizer) {
        await updateOrganizer(editingOrganizer.id, payload);
        toast.success('Cập nhật nhà tổ chức thành công');
      } else {
        await createOrganizer(payload);
        toast.success('Tạo nhà tổ chức mới thành công');
      }

      closeModal();
      loadOrganizers();
    } catch (err) {
      console.error(err);
      toast.error('Không thể lưu nhà tổ chức.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const organizer = organizers.find((o) => o.id === id);
    if (!organizer) return;
    if (!window.confirm(`Xóa nhà tổ chức "${organizer.name}"?`)) return;

    try {
      setDeletingId(id);
      await deleteOrganizer(id);
      toast.success('Đã xóa nhà tổ chức');
      loadOrganizers();
    } catch (err) {
      console.error(err);
      toast.error('Không thể xóa nhà tổ chức.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h4 className="fw-semibold mb-1">Nhà tổ chức</h4>
          <p className="text-muted mb-0">Quản lý danh sách đơn vị tổ chức sự kiện.</p>
        </div>
        <Button onClick={openCreate}>+ Thêm nhà tổ chức</Button>
      </div>

      {loading ? (
        <div className="d-flex justify-content-center py-5">
          <Spinner animation="border" />
        </div>
      ) : error ? (
        <Alert variant="danger">{error}</Alert>
      ) : organizers.length === 0 ? (
        <Alert variant="info">Chưa có nhà tổ chức nào. Hãy tạo mới.</Alert>
      ) : (
        <Table responsive hover className="align-middle">
          <thead>
            <tr>
              <th>Tên</th>
              <th>Liên hệ</th>
              <th>Owner</th>
              <th style={{ width: 140 }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {organizers.map((organizer) => (
              <tr key={organizer.id}>
                <td className="fw-semibold">{organizer.name}</td>
                <td className="text-muted">
                  {organizer.contactEmail || '-'}
                  {organizer.contactPhone ? <div className="small">{organizer.contactPhone}</div> : null}
                  {organizer.website ? (
                    <div className="small">
                      <a href={organizer.website} target="_blank" rel="noreferrer">
                        {organizer.website}
                      </a>
                    </div>
                  ) : null}
                </td>
                <td className="text-muted small">
                  {organizer.ownerUserEmail || organizer.ownerUserId || '-'}
                </td>
                <td className="d-flex gap-2">
                  <Button size="sm" variant="outline-primary" onClick={() => openEdit(organizer)}>
                    Sửa
                  </Button>
                  <Button
                    size="sm"
                    variant="outline-danger"
                    onClick={() => handleDelete(organizer.id)}
                    disabled={deletingId === organizer.id}
                  >
                    {deletingId === organizer.id ? 'Đang xóa...' : 'Xóa'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Modal show={showModal} onHide={closeModal} centered>
        <Modal.Header closeButton={!saving}>
          <Modal.Title>{editingOrganizer ? 'Cập nhật nhà tổ chức' : 'Thêm nhà tổ chức mới'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Form.Group className="mb-3" controlId="organizerName">
              <Form.Label>Tên nhà tổ chức</Form.Label>
              <Form.Control
                value={form.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder="VD: Alpha Events Co."
                disabled={saving}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="organizerEmail">
              <Form.Label>Email liên hệ</Form.Label>
              <Form.Control
                type="email"
                value={form.contactEmail}
                onChange={(e) => handleChange('contactEmail', e.target.value)}
                placeholder="contact@example.com"
                disabled={saving}
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="organizerPhone">
              <Form.Label>Số điện thoại</Form.Label>
              <Form.Control
                value={form.contactPhone}
                onChange={(e) => handleChange('contactPhone', e.target.value)}
                placeholder="0901 234 567"
                disabled={saving}
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="organizerWebsite">
              <Form.Label>Website</Form.Label>
              <Form.Control
                value={form.website}
                onChange={(e) => handleChange('website', e.target.value)}
                placeholder="https://"
                disabled={saving}
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="organizerOwner">
              <Form.Label>Owner UserId (tuỳ chọn)</Form.Label>
              <Form.Control
                value={form.ownerUserId}
                onChange={(e) => handleChange('ownerUserId', e.target.value)}
                placeholder="Nhập ID người dùng được giao quản lý"
                disabled={saving}
              />
              <Form.Text className="text-muted">
                Dùng khi bạn đã có tài khoản user và muốn gắn quyền quản lý cho họ.
              </Form.Text>
            </Form.Group>
            <Form.Group className="mb-3" controlId="organizerDescription">
              <Form.Label>Mô tả</Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                value={form.description}
                onChange={(e) => handleChange('description', e.target.value)}
                placeholder="Thông tin chi tiết về nhà tổ chức"
                disabled={saving}
              />
            </Form.Group>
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

export default AdminOrganizers;


