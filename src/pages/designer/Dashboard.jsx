import { OrderBook } from "../../components/OrderTable";
import { Field, Page, Result } from "../../components/ui";
import { useAction, useGet } from "../../hooks";
import { AVAILABILITY } from "../../lib/designers";
import { http } from "../../services/api";

const Availability = () => {
  const request = useGet("/api/designer/profile");
  const [run, busy] = useAction();
  const profile = request.data?.designer.designerProfile;
  if (!profile) return null;
  const save = (status) => run(async () => { await http.put("/api/designer/availability", { status }); await request.reload(); }, `Customers now see: ${AVAILABILITY[status].toLowerCase()}`);
  return <Field label="Customers see you as" options={Object.entries(AVAILABILITY)} value={profile.availabilityStatus || "available"} disabled={busy} onChange={(event) => save(event.target.value)} />;
};

const Dashboard = () => {
  const request = useGet("/designer/api/orders");
  return (
    <Page title="Your orders" lead="Designs to draw, and pieces to make." actions={<Availability />}>
      <Result request={request} what="Your orders" rows={7}>{({ orders }) => <OrderBook orders={orders} caption="Orders given to you" />}</Result>
    </Page>
  );
};

export default Dashboard;
