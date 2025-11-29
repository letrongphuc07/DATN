import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Alert, Button, Card, Form } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { register } from '../api/auth';
import { useAuth } from '../context/AuthContext';

const Register: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { loginSuccess } = useAuth();

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await register(email, password);
      loginSuccess(res);
      toast.success('Đăng ký thành công!');
      navigate('/');
    } catch (err) {
      const message =
        err && typeof err === 'object' && 'response' in err && err.response && typeof err.response === 'object' && 'data' in err.response
          ? (err.response as { data?: { message?: string } }).data?.message
          : null;
      const text = message || 'Đăng ký thất bại';
      setError(text);
      toast.error(text);
    }
  };

  return (
    <div className="auth-page">
      <Card className="border-0 card-shadow" style={{ minWidth: 360 }}>
        <Card.Body className="p-4 p-md-5">
          <Card.Title className="mb-1 text-center">Tạo tài khoản mới</Card.Title>
          <Card.Subtitle className="mb-4 text-center text-muted">
            
          </Card.Subtitle>
          <Form onSubmit={onSubmit}>
            <Form.Group className="mb-3" controlId="registerEmail">
              <Form.Label>Email</Form.Label>
              <Form.Control
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="registerPassword">
              <Form.Label>Mật khẩu</Form.Label>
              <Form.Control
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Form.Group>
            {error && <Alert variant="danger">{error}</Alert>}
            <Button type="submit" className="w-100" size="lg">
              Đăng ký
            </Button>
          </Form>
          <div className="mt-3 text-center small text-muted">
            Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
          </div>
        </Card.Body>
      </Card>
    </div>
  );
};

export default Register;


