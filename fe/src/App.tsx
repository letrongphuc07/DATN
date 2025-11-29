import './App.css'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import Register from './pages/Register'
import Home from './pages/Home'
import AdminDashboard from './pages/AdminDashboard'
import MainLayout from './layout/MainLayout'
import AdminLayout from './layout/AdminLayout'
import EventsList from './pages/EventsList'
import EventDetail from './pages/EventDetail'
import MyOrders from './pages/MyOrders'
import AdminCategories from './pages/admin/AdminCategories'
import AdminVenues from './pages/admin/AdminVenues'
import AdminOrganizers from './pages/admin/AdminOrganizers'
import AdminEvents from './pages/admin/AdminEvents'
import AdminOrders from './pages/admin/AdminOrders'
import AdminRevenue from './pages/admin/AdminRevenue'

function HomeRedirect() {
  const { user } = useAuth()
  const isAdmin = user?.roles?.includes('Admin')
  return isAdmin ? <Navigate to="/admin" replace /> : <Home />
}

function App() {
  return (
    <AuthProvider>
      <MainLayout>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/events" element={<EventsList />} />
          <Route path="/events/:id" element={<EventDetail />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/orders"
            element={
              <ProtectedRoute>
                <MyOrders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/*"
            element={
              <ProtectedRoute roles={["Admin"]}>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="categories" element={<AdminCategories />} />
            <Route path="venues" element={<AdminVenues />} />
            <Route path="organizers" element={<AdminOrganizers />} />
            <Route path="events" element={<AdminEvents />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="revenue" element={<AdminRevenue />} />
          </Route>
          <Route path="*" element={<div>Not Found</div>} />
        </Routes>
      </MainLayout>
    </AuthProvider>
  )
}

export default App
