import React from 'react';
import { Button, Card, Col, Row } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Home: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.roles?.includes('Admin');

  return (
    <>
      <Card className="mb-4 border-0 card-shadow">
        <Card.Body className="p-5 text-center text-md-start">
          <Row className="align-items-center g-4">
            <Col md={7}>
              <h1 className="display-5 fw-bold text-primary">Sự kiện hấp dẫn, vé trong tầm tay</h1>
              <p className="lead text-muted">
                Khám phá và đặt vé cho những sự kiện âm nhạc, hội thảo và lễ hội yêu thích. Quản lý đơn hàng,
                vé điện tử và check-in nhanh chóng chỉ trong một nền tảng.
              </p>
              <div className="d-flex gap-3 flex-wrap">
                <Button variant="primary" size="lg" onClick={() => navigate('/events')}>
                  Khám phá sự kiện
                </Button>
                <Button variant="outline-primary" size="lg" onClick={() => navigate('/orders')}>
                  Xem đơn hàng của tôi
                </Button>
              </div>
            </Col>
            <Col md={5}>
              <Card className="border-0 bg-light h-100">
                <Card.Body className="d-flex flex-column justify-content-center text-center p-4">
                  <h5 className="fw-semibold mb-3">Dành cho nhà tổ chức</h5>
                  <p className="text-muted mb-4">
                    {isAdmin
                      ? 'Truy cập dashboard để quản lý sự kiện, loại vé, mã giảm giá và check-in.'
                      : 'Nếu bạn là nhà tổ chức, hãy liên hệ quản trị viên để được cấp quyền quản lý sự kiện.'}
                  </p>
                  {isAdmin && (
                    <Button variant="outline-secondary" onClick={() => navigate('/admin')}>
                      Đi đến Admin
                    </Button>
                  )}
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      <Row className="g-3">
        <Col md={4}>
          <Card className="h-100 border-0 card-shadow">
            <Card.Body>
              <Card.Title>Đặt vé nhanh chóng</Card.Title>
              <Card.Text className="text-muted">
                Lựa chọn loại vé, nhập thông tin người tham dự và thanh toán chỉ trong vài bước đơn giản.
              </Card.Text>
            </Card.Body>
          </Card>
        </Col>
        <Col md={4}>
          <Card className="h-100 border-0 card-shadow">
            <Card.Body>
              <Card.Title>Quản lý đơn hàng</Card.Title>
              <Card.Text className="text-muted">
                Theo dõi tình trạng thanh toán, tải vé điện tử và kiểm tra lịch sử đặt vé dễ dàng.
              </Card.Text>
            </Card.Body>
          </Card>
        </Col>
        <Col md={4}>
          <Card className="h-100 border-0 card-shadow">
            <Card.Body>
              <Card.Title>Check-in thông minh</Card.Title>
              <Card.Text className="text-muted">
                Hỗ trợ check-in bằng QR code, ghi log cho từng lượt vào cổng để quản lý hiệu quả.
              </Card.Text>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </>
  );
};

export default Home;


