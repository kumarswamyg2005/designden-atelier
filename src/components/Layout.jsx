import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { hideToast, loadCart, loadNotes, readNotes, selectCartCount, startTour } from "../store";
import { useLogout, useUser } from "../hooks";
import { personName, time } from "../lib/format";
import { HOME_OF, orderPath } from "../lib/roles";
import { Tour } from "./Tour";
import { Icon } from "./ui";

const LINKS = {
  guest: [["/shop", "Shop"], ["/marketplace", "Designers"], ["/customer/design-studio", "Design studio"]],
  customer: [["/shop", "Shop"], ["/marketplace", "Designers"], ["/customer/design-studio", "Design studio"], ["/customer/dashboard", "My orders"]],
  designer: [["/designer/dashboard", "Orders"], ["/designer/products", "Portfolio"], ["/designer/earnings", "Earnings"], ["/shop", "Shop"]],
  manager: [["/manager/dashboard", "Orders"], ["/manager/pending", "New orders"], ["/manager/stock", "Stock"], ["/manager/designers", "Designers"], ["/shop", "Shop"]],
  delivery: [["/delivery/dashboard", "Deliveries"]],
  admin: [["/admin/dashboard", "Overview"], ["/admin/orders", "Orders"], ["/admin/products", "Products"], ["/admin/designers", "Designers"], ["/admin/pending-managers", "Approvals"], ["/admin/feedbacks", "Feedback"], ["/admin/analytics", "Figures"]],
};

/** A button with a panel that closes on Escape, on an outside click, and when a link in it is used. */
const Menu = ({ className = "", label, button, onOpen, children }) => {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event) => !box.current?.contains(event.target) && setOpen(false);
    const escape = (event) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const toggle = () => {
    if (!open) onOpen?.();
    setOpen(!open);
  };
  return (
    <div className={`menu ${className}`} ref={box}>
      <button type="button" className="icon-btn" aria-label={label} aria-expanded={open} onClick={toggle}>{button}</button>
      {open && <div className="menu__panel" onClick={(event) => event.target.closest("a, button") && setOpen(false)}>{children}</div>}
    </div>
  );
};

const Notes = ({ role }) => {
  const dispatch = useDispatch();
  const { list, unread } = useSelector((state) => state.notes);
  useEffect(() => {
    dispatch(loadNotes());
    const timer = setInterval(() => document.visibilityState === "visible" && dispatch(loadNotes()), 60000);
    return () => clearInterval(timer);
  }, [dispatch]);
  return (
    <Menu
      className="menu--notes" label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      button={<><Icon name="bell" />{unread > 0 && <span className="count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}</>}
      onOpen={() => dispatch(loadNotes()).then(() => dispatch(readNotes()))}
    >
      <div className="menu__head strong">Notifications</div>
      {list.length ? (
        <ul className="notes">
          {list.map((note) => (
            <li key={note._id} data-unread={!note.read}>
              {note.orderId ? <Link to={orderPath(role, note.orderId)}>{note.message}</Link> : note.message}
              <div className="muted small">{time(note.createdAt)}</div>
            </li>
          ))}
        </ul>
      ) : <p className="muted" style={{ padding: "8px 16px 16px" }}>Nothing yet. News about your orders appears here.</p>}
    </Menu>
  );
};

const Header = () => {
  const dispatch = useDispatch();
  const user = useUser();
  const role = user?.role || "guest";
  const cartCount = useSelector(selectCartCount);
  const logout = useLogout();
  const [openAt, setOpenAt] = useState(null);
  const { pathname } = useLocation();
  const open = openAt === pathname; // moving to another page closes the menu
  return (
    <header className="top">
      <div className="wrap top__in">
        <button type="button" className="icon-btn nav-toggle" aria-label="Menu" aria-expanded={open} aria-controls="nav" onClick={() => setOpenAt(open ? null : pathname)}>
          <Icon name={open ? "close" : "menu"} />
        </button>
        <Link className="brand" to="/">
          <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" aria-hidden="true">
            <path d="M4 24 22 6" /><path d="M20 4.500a2.600 2.600 0 1 1 3.500 3.500" /><path d="M5 9c4-5 8 3 12 .500M11 21c4 3 7-3 12 0" strokeDasharray="3 3.500" strokeWidth="1.700" />
          </svg>
          DesignDen
        </Link>
        <nav className="nav" id="nav" aria-label="Main" data-open={open}>
          {LINKS[role].map(([to, text]) => <NavLink key={to} to={to}>{text}</NavLink>)}
          {!user && <NavLink className="nav__signup" to="/signup">Create an account</NavLink>}
        </nav>
        <div className="top__tools">
          {user ? (
            <>
              <Notes key={user.id} role={role} />
              {role === "customer" && (
                <Link className="icon-btn" to="/customer/cart" aria-label={`Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}>
                  <Icon name="bag" />{cartCount > 0 && <span className="count" aria-hidden="true">{cartCount}</span>}
                </Link>
              )}
              <Menu label="Your account" button={<Icon name="user" />}>
                <div className="menu__head"><div className="strong">{personName(user)}</div><div className="muted small">{user.email}</div></div>
                <Link to={HOME_OF[role]}>{LINKS[role].find(([to]) => to === HOME_OF[role])[1]}</Link>
                {role === "customer" && <Link to="/customer/wishlist">Wishlist</Link>}
                <Link to="/security">Account and security</Link>
                {role === "customer" && <button type="button" onClick={() => dispatch(startTour())}>Tutorial</button>}
                <Link to="/help">Help</Link>
                <button type="button" onClick={logout}>Log out</button>
              </Menu>
            </>
          ) : (
            <>
              <Link className="btn btn--plain btn--small" to="/login">Log in</Link>
              <Link className="btn btn--small guest-signup" to="/signup">Sign up</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
};

const Footer = () => (
  <footer className="foot">
    <div className="wrap">
      <div className="foot__in">
        <div className="stack stack--tight">
          <span className="brand">DesignDen</span>
          <p className="muted">Clothes made to your design. You draw it up, a designer refines it, and our workroom makes one, for you.</p>
        </div>
        <div>
          <h2>Clothes</h2>
          <ul><li><Link to="/shop">Shop</Link></li><li><Link to="/customer/design-studio">Design studio</Link></li><li><Link to="/shop/3d-showcase">Garments in 3D</Link></li></ul>
        </div>
        <div>
          <h2>People</h2>
          <ul><li><Link to="/marketplace">Our designers</Link></li><li><Link to="/signup?role=designer">Work with us as a designer</Link></li><li><Link to="/help">Help</Link></li></ul>
        </div>
      </div>
      <p className="foot__end">DesignDen is a student project. Payments are simulated: nothing is charged.</p>
    </div>
  </footer>
);

const Toast = ({ toast }) => {
  const dispatch = useDispatch();
  useEffect(() => {
    // Errors stay longer: they usually need to be read twice
    const timer = setTimeout(() => dispatch(hideToast(toast.id)), toast.tone === "error" ? 9000 : 4500);
    return () => clearTimeout(timer);
  }, [dispatch, toast]);
  return (
    <div className={`toast toast--${toast.tone}`}>
      <span>{toast.text}</span>
      <button type="button" aria-label="Dismiss" onClick={() => dispatch(hideToast(toast.id))}>×</button>
    </div>
  );
};

export const Layout = () => {
  const dispatch = useDispatch();
  const user = useUser();
  const toasts = useSelector((state) => state.toasts);
  const { pathname } = useLocation();
  const main = useRef(null);
  const first = useRef(true);

  useEffect(() => { if (user?.role === "customer") dispatch(loadCart()); }, [dispatch, user?.id, user?.role]);
  useEffect(() => {
    // A new page starts at its top, for eyes and for screen readers
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <>
      <a className="skip" href="#main">Skip to the page</a>
      <Header />
      <main id="main" ref={main} tabIndex={-1}><Outlet /></main>
      <Footer />
      <Tour />
      <div className="toasts" role="status" aria-live="polite">{toasts.map((toast) => <Toast key={toast.id} toast={toast} />)}</div>
    </>
  );
};
