import React from 'react';
import { Container, Nav, Navbar as BsNavbar, Button } from 'react-bootstrap';
import { LinkContainer } from 'react-router-bootstrap';
import { useAuth } from '../context/AuthContext';

const Navbar: React.FC = () => {
  const { isAuthenticated, user, logout } = useAuth();
  const isUser = user?.roles?.includes('User');

  return (
    <BsNavbar bg="white" expand="lg" className="border-bottom shadow-sm">
      <Container>
        <LinkContainer to="/">
          <BsNavbar.Brand className="fw-bold text-primary">TicketSales</BsNavbar.Brand>
        </LinkContainer>
        <BsNavbar.Toggle aria-controls="main-navbar" />
        <BsNavbar.Collapse id="main-navbar" className="justify-content-between">
          <Nav className="me-auto">
            <LinkContainer to="/">
              <Nav.Link>Trang chủ</Nav.Link>
            </LinkContainer>
            <LinkContainer to="/events">
              <Nav.Link>Sự kiện</Nav.Link>
            </LinkContainer>
            {isUser && (
              <LinkContainer to="/orders">
                <Nav.Link>Giỏ hàng</Nav.Link>
              </LinkContainer>
            )}
          </Nav>
          <Nav className="align-items-center">
            {isAuthenticated ? (
              <>
                <span className="me-3 text-muted small">{user?.email}</span>
                <Button variant="outline-primary" size="sm" onClick={logout}>
                  Logout
                </Button>
              </>
            ) : (
              <>
                <LinkContainer to="/login">
                  <Nav.Link>Login</Nav.Link>
                </LinkContainer>
                <LinkContainer to="/register">
                  <Nav.Link>Register</Nav.Link>
                </LinkContainer>
              </>
            )}
          </Nav>
        </BsNavbar.Collapse>
      </Container>
    </BsNavbar>
  );
};

export default Navbar;


