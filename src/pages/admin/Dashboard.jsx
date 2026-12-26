import { Link } from "react-router-dom";
import { OrderTable } from "../../components/OrderTable";
import { Empty, Figures, Page, Result } from "../../components/ui";
import { useGet } from "../../hooks";
import { count, money } from "../../lib/format";

/** What is waiting for the admin, in words, and only when there is something. */
const Waiting = () => {
  const people = useGet("/admin/pending-managers");
  const designers = useGet("/api/admin/designers");
  const payouts = useGet("/api/admin/payout/requests");
  const tasks = [
    [people.data?.managers.length, (n) => count(n, "manager or courier waits", "managers and couriers wait"), "for approval", "/admin/pending-managers"],
    [designers.data?.designers.filter((person) => !person.approved).length, (n) => count(n, "designer waits", "designers wait"), "for approval", "/admin/designers"],
    [payouts.data?.requests.filter((row) => row.status === "pending").length, (n) => count(n, "payout waits", "payouts wait"), "for an answer", "/admin/designers#payouts"],
  ].filter(([n]) => n);
  if (!tasks.length) return null;
  return <div className="note" style={{ marginBottom: 32 }}>{tasks.map(([n, text, rest, to]) => <p key={to}><Link to={to}>{text(n)}</Link> {rest}.</p>)}</div>;
};

const Dashboard = () => {
  const request = useGet("/admin/dashboard");
  const users = useGet("/admin/api/user-stats");
  return (
    <Page title="Overview">
      <Waiting />
      <Result request={request} what="The overview" rows={7}>
        {({ stats, recentOrders }) => (
          <>
            <Figures items={[["Orders", stats.totalOrders], ["New", stats.pendingOrders], ["Delivered", stats.completedOrders], ["Taken on delivered orders", money(stats.totalRevenue)], ...(users.data ? [["Customers", users.data.stats.customers]] : [])]} />
            <div className="section__head"><h2>Latest orders</h2><Link to="/admin/orders">See all orders</Link></div>
            {recentOrders.length ? <OrderTable orders={recentOrders} caption="Latest orders" /> : <Empty title="No orders yet">They appear here as soon as a customer checks out.</Empty>}
          </>
        )}
      </Result>
    </Page>
  );
};

export default Dashboard;
