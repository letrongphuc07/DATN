import React from 'react';
import { Nav } from 'react-bootstrap';
import { LinkContainer } from 'react-router-bootstrap';

const AdminSidebar: React.FC = () => {
  return (
    <div className="bg-white border rounded-4 py-4 px-3 card-shadow">
      <h5 className="mb-4">Quản lý</h5>
      <Nav className="flex-column gap-2">
        <LinkContainer to="/admin">
          <Nav.Link className="py-2">Tổng quan</Nav.Link>
        </LinkContainer>
        <LinkContainer to="/admin/categories">
          <Nav.Link className="py-2">Danh mục sự kiện</Nav.Link>
        </LinkContainer>
        <LinkContainer to="/admin/venues">
          <Nav.Link className="py-2">Địa điểm tổ chức</Nav.Link>
        </LinkContainer>
        <LinkContainer to="/admin/organizers">
          <Nav.Link className="py-2">Nhà tổ chức</Nav.Link>
        </LinkContainer>
        <LinkContainer to="/admin/events">
          <Nav.Link className="py-2">Sự kiện và loại vé</Nav.Link>
        </LinkContainer>
        <LinkContainer to="/admin/orders">
          <Nav.Link className="py-2">Đơn hàng và Thanh toán</Nav.Link>
        </LinkContainer>
        <LinkContainer to="/admin/revenue">
          <Nav.Link className="py-2">Báo cáo doanh thu</Nav.Link>
        </LinkContainer>
      </Nav>
    </div>
  );
};

export default AdminSidebar;


