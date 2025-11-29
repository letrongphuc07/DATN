import React, { useEffect, useState } from 'react';
import { Alert, Button, Modal, Form, Table, Spinner, Badge } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { Category } from '../../types';
import { createCategory, deleteCategory, fetchCategories, updateCategory } from '../../api/categories';

const initialForm = {
  name: '',
  description: '',
};

const AdminCategories: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [form, setForm] = useState(initialForm);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const loadCategories = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchCategories();
      setCategories(data);
    } catch (err) {
      console.error(err);
      setError('Không thể tải danh mục. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const handleOpenCreate = () => {
    setEditingCategory(null);
    setForm(initialForm);
    setShowModal(true);
  };

  const handleOpenEdit = (category: Category) => {
    setEditingCategory(category);
    setForm({ name: category.name, description: category.description || '' });
    setShowModal(true);
  };

  const handleModalClose = () => {
    if (saving) return;
    setShowModal(false);
    setForm(initialForm);
    setEditingCategory(null);
  };

  const handleFormChange = (field: 'name' | 'description', value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('Tên danh mục không được để trống');
      return;
    }
    try {
      setSaving(true);
      if (editingCategory) {
        await updateCategory(editingCategory.id, {
          name: form.name.trim(),
          description: form.description.trim() || undefined,
        });
        toast.success('Cập nhật danh mục thành công');
      } else {
        await createCategory({
          name: form.name.trim(),
          description: form.description.trim() || undefined,
        });
        toast.success('Tạo danh mục mới thành công');
      }
      handleModalClose();
      loadCategories();
    } catch (err) {
      console.error(err);
      toast.error('Không thể lưu danh mục, vui lòng thử lại');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const target = categories.find((c) => c.id === id);
    if (!target) return;
    const confirm = window.confirm(`Xác nhận xóa danh mục "${target.name}"?`);
    if (!confirm) return;
    try {
      setDeletingId(id);
      await deleteCategory(id);
      toast.success('Xóa danh mục thành công');
      loadCategories();
    } catch (err) {
      console.error(err);
      toast.error('Không thể xóa danh mục, vui lòng thử lại');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h4 className="fw-semibold mb-1">Danh mục sự kiện</h4>
          <p className="text-muted mb-0">Quản lý các nhóm sự kiện để dễ dàng phân loại và tìm kiếm.</p>
        </div>
        <Button onClick={handleOpenCreate}>+ Thêm danh mục</Button>
      </div>

      {loading ? (
        <div className="d-flex justify-content-center py-5">
          <Spinner animation="border" />
        </div>
      ) : error ? (
        <Alert variant="danger">{error}</Alert>
      ) : categories.length === 0 ? (
        <Alert variant="info">Chưa có danh mục nào. Hãy tạo mới.</Alert>
      ) : (
        <Table responsive hover className="align-middle">
          <thead>
            <tr>
              <th>Tên danh mục</th>
              <th>Mô tả</th>
              <th style={{ width: 120 }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((category) => (
              <tr key={category.id}>
                <td className="fw-semibold">
                  {category.name}
                  {editingCategory?.id === category.id && showModal && (
                    <Badge bg="info" className="ms-2">Đang chỉnh sửa</Badge>
                  )}
                </td>
                <td className="text-muted">{category.description || '-'}</td>
                <td className="d-flex gap-2">
                  <Button size="sm" variant="outline-primary" onClick={() => handleOpenEdit(category)}>
                    Sửa
                  </Button>
                  <Button
                    size="sm"
                    variant="outline-danger"
                    onClick={() => handleDelete(category.id)}
                    disabled={deletingId === category.id}
                  >
                    {deletingId === category.id ? 'Đang xóa...' : 'Xóa'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Modal show={showModal} onHide={handleModalClose} centered>
        <Modal.Header closeButton={!saving}>
          <Modal.Title>{editingCategory ? 'Cập nhật danh mục' : 'Thêm danh mục mới'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Form.Group className="mb-3" controlId="categoryName">
              <Form.Label>Tên danh mục</Form.Label>
              <Form.Control
                value={form.name}
                onChange={(e) => handleFormChange('name', e.target.value)}
                placeholder="Ví dụ: Âm nhạc, Hội thảo..."
                disabled={saving}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="categoryDescription">
              <Form.Label>Mô tả</Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                value={form.description}
                onChange={(e) => handleFormChange('description', e.target.value)}
                placeholder="Mô tả ngắn gọn về danh mục"
                disabled={saving}
              />
            </Form.Group>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={handleModalClose} disabled={saving}>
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

export default AdminCategories;


