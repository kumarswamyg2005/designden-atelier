import { Component, Suspense, lazy, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Bones, Page, Problem } from "./components/ui";
import { HOME_OF } from "./lib/roles";
import { checkSession } from "./store";
import Home from "./pages/Home";

const Shop = lazy(() => import("./pages/Shop"));
const Product = lazy(() => import("./pages/Product"));
const Showcase = lazy(() => import("./pages/Showcase"));
const Designers = lazy(() => import("./pages/Designers"));
const DesignerProfile = lazy(() => import("./pages/DesignerProfile"));
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const Account = lazy(() => import("./pages/Account"));
const Help = lazy(() => import("./pages/Help"));
const NotFound = lazy(() => import("./pages/NotFound"));
const OrderPage = lazy(() => import("./pages/OrderPage"));

const CustomerDashboard = lazy(() => import("./pages/customer/Dashboard"));
const Studio = lazy(() => import("./pages/customer/Studio"));
const Cart = lazy(() => import("./pages/customer/Cart"));
const Checkout = lazy(() => import("./pages/customer/Checkout"));
const Wishlist = lazy(() => import("./pages/customer/Wishlist"));

const DesignerDashboard = lazy(() => import("./pages/designer/Dashboard"));
const Portfolio = lazy(() => import("./pages/designer/Portfolio"));
const Earnings = lazy(() => import("./pages/designer/Earnings"));

const ManagerDashboard = lazy(() => import("./pages/manager/Dashboard"));
const NewOrders = lazy(() => import("./pages/manager/NewOrders"));
const Stock = lazy(() => import("./pages/manager/Stock"));
const ManagerDesigners = lazy(() => import("./pages/manager/Designers"));

const DeliveryDashboard = lazy(() => import("./pages/delivery/Dashboard"));

const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const AdminOrders = lazy(() => import("./pages/admin/Orders"));
const AdminProducts = lazy(() => import("./pages/admin/Products"));
const AdminDesigners = lazy(() => import("./pages/admin/Designers"));
const Approvals = lazy(() => import("./pages/admin/Approvals"));
const Feedback = lazy(() => import("./pages/admin/Feedback"));
const Figures = lazy(() => import("./pages/admin/Figures"));

const Waiting = () => <div className="page wrap"><Bones rows={5} /></div>;

/** Lets the named roles in. Guests go to log in first and then come back. */
const Only = ({ roles, not }) => {
  const { user, ready } = useSelector((state) => state.session);
  const location = useLocation();
  if (!ready) return <Waiting />;
  if (roles && !user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user && ((roles && !roles.includes(user.role)) || not?.includes(user.role))) return <Navigate to={HOME_OF[user.role]} replace />;
  return <Outlet />;
};

/** A page that crashes shows a way on instead of a blank screen. */
class Safety extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return <Page title="Something came undone"><Problem error={this.state.error} retry={() => window.location.reload()} /></Page>;
  }
}

const Content = () => {
  const { pathname } = useLocation();
  return <Safety key={pathname}><Suspense fallback={<Waiting />}><Outlet /></Suspense></Safety>;
};

const App = () => {
  const dispatch = useDispatch();
  useEffect(() => { dispatch(checkSession()); }, [dispatch]);
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route element={<Content />}>
            <Route index element={<Home />} />
            <Route path="shop" element={<Shop />} />
            <Route path="shop/product/:id" element={<Product />} />
            <Route path="shop/3d-showcase" element={<Showcase />} />
            <Route path="login" element={<Login />} />
            <Route path="signup" element={<Signup />} />
            <Route path="help" element={<Help />} />
            <Route element={<Only not={["designer"]} />}>
              <Route path="marketplace" element={<Designers />} />
              <Route path="marketplace/designer/:id" element={<DesignerProfile />} />
            </Route>
            {/* Guests may design too; they log in when they save */}
            <Route element={<Only not={["designer", "manager", "delivery", "admin"]} />}>
              <Route path="customer/design-studio" element={<Studio />} />
            </Route>
            <Route element={<Only roles={Object.keys(HOME_OF)} />}>
              <Route path="security" element={<Account />} />
            </Route>
            <Route path="customer" element={<Only roles={["customer"]} />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<CustomerDashboard />} />
              <Route path="cart" element={<Cart />} />
              <Route path="checkout" element={<Checkout />} />
              <Route path="wishlist" element={<Wishlist />} />
              {/* Older links to an order's details and tracking all lead to its one page */}
              {["order", "track", "tracking"].map((name) => <Route key={name} path={`${name}/:id`} element={<OrderPage />} />)}
            </Route>
            <Route path="designer" element={<Only roles={["designer"]} />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<DesignerDashboard />} />
              <Route path="products" element={<Portfolio />} />
              <Route path="earnings" element={<Earnings />} />
              {["order", "orders"].map((name) => <Route key={name} path={`${name}/:id`} element={<OrderPage />} />)}
            </Route>
            <Route path="manager" element={<Only roles={["manager"]} />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<ManagerDashboard />} />
              <Route path="pending" element={<NewOrders />} />
              <Route path="stock" element={<Stock />} />
              {["designers", "payouts"].map((name) => <Route key={name} path={name} element={<ManagerDesigners />} />)}
              {["order", "orders"].map((name) => <Route key={name} path={`${name}/:id`} element={<OrderPage />} />)}
            </Route>
            <Route path="delivery" element={<Only roles={["delivery"]} />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<DeliveryDashboard />} />
              <Route path="order/:id" element={<OrderPage />} />
            </Route>
            <Route path="admin" element={<Only roles={["admin"]} />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="orders" element={<AdminOrders />} />
              <Route path="order/:id" element={<OrderPage />} />
              <Route path="products" element={<AdminProducts />} />
              <Route path="designers" element={<AdminDesigners />} />
              <Route path="pending-managers" element={<Approvals />} />
              <Route path="feedbacks" element={<Feedback />} />
              <Route path="analytics" element={<Figures />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
