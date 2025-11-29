import React from 'react';
import { Container } from 'react-bootstrap';
import { ToastContainer } from 'react-toastify';
import Navbar from '../components/Navbar';

const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <>
      <Navbar />
      <main>
        <Container className="py-4">{children}</Container>
      </main>
      <ToastContainer position="top-right" autoClose={3000} newestOnTop pauseOnFocusLoss={false} closeOnClick draggable={false} />
    </>
  );
};

export default MainLayout;


