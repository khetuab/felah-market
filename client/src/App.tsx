import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { CustomerLayout } from './components/Layout';
import { Skeleton } from './components/ui';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductPage from './pages/ProductPage';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import Account from './pages/Account';
import { Login, Register, ResetPassword } from './pages/Auth';
import { OrderDetail, Orders } from './pages/Orders';
import { Info, NotFound, Notifications } from './pages/Misc';

// Admin code is split out so customers never download it.
const AdminLayout = lazy(() => import('./admin/AdminLayout'));
const Dashboard = lazy(() => import('./admin/Dashboard'));
const AdminProducts = lazy(() => import('./admin/Products'));
const SettingsPage = lazy(() => import('./admin/Settings'));
const AdminOrders = lazy(() => import('./admin/Orders').then((m) => ({ default: m.AdminOrders })));
const AdminOrderDetail = lazy(() => import('./admin/Orders').then((m) => ({ default: m.AdminOrderDetail })));
const Categories = lazy(() => import('./admin/Manage').then((m) => ({ default: m.Categories })));
const Delivery = lazy(() => import('./admin/Manage').then((m) => ({ default: m.Delivery })));
const Promotions = lazy(() => import('./admin/Manage').then((m) => ({ default: m.Promotions })));
const Customers = lazy(() => import('./admin/Manage').then((m) => ({ default: m.Customers })));
const Audit = lazy(() => import('./admin/Manage').then((m) => ({ default: m.Audit })));

export default function App() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-40" /></div>}>
      <Routes>
        <Route element={<CustomerLayout />}>
          <Route index element={<Home />} />
          <Route path="shop" element={<Shop />} />
          <Route path="product/:id" element={<ProductPage />} />
          <Route path="cart" element={<Cart />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="account" element={<Account />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="info/:doc" element={<Info />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="orders/:id" element={<AdminOrderDetail />} />
          <Route path="products" element={<AdminProducts />} />
          <Route path="customers" element={<Customers />} />
          <Route path="categories" element={<Categories />} />
          <Route path="delivery" element={<Delivery />} />
          <Route path="promotions" element={<Promotions />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="audit" element={<Audit />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
