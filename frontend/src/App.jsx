import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { CustomerLayout, StaffLayout, Splash } from './components/Layouts.jsx';
import Alert from './components/Alert.jsx';

import MenuPage from './pages/MenuPage.jsx';
import CustomerLogin from './pages/CustomerLogin.jsx';
import Register from './pages/Register.jsx';
import MyOrders from './pages/MyOrders.jsx';
import StaffLogin from './pages/StaffLogin.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Orders from './pages/Orders.jsx';
import Billing from './pages/Billing.jsx';
import MenuAdmin from './pages/MenuAdmin.jsx';
import Sales from './pages/Sales.jsx';
import Users from './pages/Users.jsx';

/** Only logged-in customers get through. */
function RequireCustomer({ children }) {
  const { loading, type } = useAuth();
  if (loading) return <Splash />;
  return type === 'customer' ? children : <Navigate to="/login" replace />;
}

/** Only logged-in staff get through (and only the listed roles, if any). */
function RequireStaff({ roles, children }) {
  const { loading, type, user } = useAuth();
  if (loading) return <Splash />;
  if (type !== 'staff') return <Navigate to="/staff/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Alert kind="err">Access denied for your role.</Alert>;
  }
  return children;
}

const staff = (roles, element) => <RequireStaff roles={roles}>{element}</RequireStaff>;

export default function App() {
  return (
    <Routes>
      {/* Customers */}
      <Route element={<CustomerLayout />}>
        <Route path="/" element={<Navigate to="/menu" replace />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/login" element={<CustomerLogin />} />
        <Route path="/register" element={<Register />} />
        <Route path="/orders" element={<RequireCustomer><MyOrders /></RequireCustomer>} />
      </Route>

      {/* Staff */}
      <Route path="/staff/login" element={<StaffLogin />} />
      <Route path="/staff" element={<RequireStaff><StaffLayout /></RequireStaff>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="orders" element={staff(['Admin', 'Cashier'], <Orders />)} />
        <Route path="billing" element={staff(['Admin', 'Cashier'], <Billing />)} />
        <Route path="billing/:id" element={staff(['Admin', 'Cashier'], <Billing />)} />
        <Route path="menu" element={staff(['Admin', 'Manager'], <MenuAdmin />)} />
        <Route path="sales" element={staff(['Admin', 'Manager'], <Sales />)} />
        <Route path="users" element={staff(['Admin'], <Users />)} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
