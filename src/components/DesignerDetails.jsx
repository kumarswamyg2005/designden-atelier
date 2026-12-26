import { useGet } from "../hooks";
import { day, money, personName } from "../lib/format";
import { statusText } from "../lib/orders";
import { Modal, Result, Table } from "./ui";

/** One designer up close, for a manager or an admin. */
export const DesignerDetails = ({ designer, url, onClose, children }) => {
  const request = useGet(url);
  return (
    <Modal title={personName(designer)} wide onClose={onClose}>
      <Result request={request} what="This designer" rows={6}>
        {(data) => {
          const profile = data.designer.designerProfile || {};
          return (
            <div className="stack stack--loose">
              <dl className="facts">
                <dt>Email</dt><dd>{data.designer.email}</dd>
                {data.designer.contactNumber && <><dt>Mobile</dt><dd>{data.designer.contactNumber}</dd></>}
                <dt>Works on</dt><dd>{profile.specializations?.join(", ") || "Not stated"}</dd>
                <dt>Design fee</dt><dd className="num">{money(profile.designFee)}</dd>
                <dt>Experience</dt><dd>{profile.experience || 0} years</dd>
                <dt>About</dt><dd>{profile.bio || "Nothing written yet"}</dd>
              </dl>
              {profile.portfolio?.length > 0 && <div className="row">{profile.portfolio.map((work) => <img key={work._id || work.image} className="thumb" src={work.image} alt={work.title} />)}</div>}
              {children?.(data, request.reload)}
              <div>
                <h4 style={{ marginBottom: 12 }}>Latest orders</h4>
                {data.orders.length ? <Table caption="Latest orders" rows={data.orders.slice(0, 8)} columns={[["Order", (order) => order.orderNumber], ["Placed", (order) => day(order.createdAt)], ["Progress", (order) => statusText(order.status)], ["Total", (order) => <span className="num">{money(order.totalAmount)}</span>, "r"]]} /> : <p className="muted">None yet.</p>}
              </div>
            </div>
          );
        }}
      </Result>
    </Modal>
  );
};
