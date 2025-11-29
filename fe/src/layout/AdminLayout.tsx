import React from 'react';
import { Col, Row } from 'react-bootstrap';
import { Outlet } from 'react-router-dom';
import AdminSidebar from '../components/AdminSidebar';

const AdminLayout: React.FC = () => {
  return (
    <Row className="g-4">
      <Col lg={3}>
        <AdminSidebar />
      </Col>
      <Col lg={9}>
        <div className="card-shadow bg-white rounded-4 p-4 border">
          <Outlet />
        </div>
      </Col>
    </Row>
  );
};

export default AdminLayout;


