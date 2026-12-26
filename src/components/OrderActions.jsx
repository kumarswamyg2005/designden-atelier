import { useState } from "react";
import { useAction, useForm, useGet, useUser } from "../hooks";
import { count, day, errorText, money, personName, readFile } from "../lib/format";
import { CLOSED, DESIGNING, MAKING, MILESTONES, MOVING, NEW, milestoneText, STATUSES, isCustom, statusText } from "../lib/orders";
import { required } from "../lib/rules";
import { http } from "../services/api";
import { DesignFiles } from "./OrderParts";
import { Confirm, Field, Rate, Result, Tape } from "./ui";

/*
 * The one thing this person can do with this order now. Each block is drawn only when the server would accept it.
 * `act(work, message)` runs a request, reloads the order and says what happened.
 */

const Reason = ({ label, hint, button, busy, onSend, onBack }) => {
  const { errors, submit } = useForm({ reason: required("what should change") }, ({ reason }) => onSend(reason.trim()));
  return (
    <form className="form" onSubmit={submit} noValidate>
      <Field as="textarea" label={label} name="reason" maxLength={1000} hint={hint} error={errors.reason} autoFocus />
      <div className="row"><button className="btn" disabled={busy}>{button}</button><button type="button" className="btn btn--plain" onClick={onBack}>Go back</button></div>
    </form>
  );
};

/** Look at the finished drawings, then accept them or say what should change. */
const Review = ({ order, title, text, approve, reject, busy }) => {
  const [rejecting, setRejecting] = useState(false);
  return (
    <>
      <h2>{title}</h2>
      <p>{text}</p>
      <DesignFiles files={order.designFiles || []} />
      {rejecting ? <Reason label="What should change?" hint="Be specific: size, place, colour, wording" button="Ask for changes" busy={busy} onSend={reject} onBack={() => setRejecting(false)} />
        : <div className="row"><button type="button" className="btn" disabled={busy} onClick={approve}>Approve the design</button><button type="button" className="btn btn--plain" disabled={busy} onClick={() => setRejecting(true)}>Ask for changes</button></div>}
    </>
  );
};

const Waiting = ({ title, children }) => <><h2>{title}</h2><p>{children}</p></>;

// ---- Customer ----

const Feedback = ({ order, act, busy }) => {
  const [rating, setRating] = useState(0);
  const { errors, submit } = useForm({ rating: () => (rating ? "" : "Choose from 1 to 5 stars"), comment: required("a few words") }, ({ comment }) =>
    act(() => http.post("/feedback/submit", { orderId: order._id, rating, comment: comment.trim() }), "Thank you for your feedback"));
  return (
    <form className="form" onSubmit={submit} noValidate>
      <h2>Delivered. How did we do?</h2>
      <div className="stack stack--tight"><Rate value={rating} onChange={setRating} />{errors.rating && <span className="field__error" role="alert">{errors.rating}</span>}</div>
      <Field as="textarea" label="Your comment" name="comment" maxLength={1000} error={errors.comment} />
      <div><button className="btn" disabled={busy}>Send feedback</button></div>
    </form>
  );
};

const NEXT_FOR_CUSTOMER = {
  designer_accepted: "Your designer has taken the order on and is about to start. Write to them below if you want to add anything.",
  design_in_progress: "Your designer is drawing. You will be asked to approve the result before we cut anything.",
  design_rejected_by_customer: "Your designer has your notes and will send you a new version.",
  design_approved_by_customer: "You approved the design. Your designer is passing it to the workroom.",
  design_ready: "You approved the design. The workroom manager is giving it a last check.",
  design_rejected: "The workroom manager asked your designer for a small correction before cutting.",
  design_approved: "Everything is approved. Your piece is next on the cutting table.",
  in_production: "Your piece is being made. Each stage appears below as it is finished.",
  production_completed: "Your piece is finished. We are arranging a courier.",
  ready_for_pickup: "Your parcel is packed and waiting for the courier.",
  picked_up: "The courier has your parcel.",
  in_transit: "Your parcel is on its way to you.",
};

const CustomerActions = ({ order, act, busy }) => {
  const [cancelling, setCancelling] = useState(false);
  const { status } = order;
  const url = `/api/orders/${order._id}/design`;
  if (status === "design_pending_customer_approval") {
    return (
      <Review
        order={order} busy={busy} title="Your design is ready to check" text="Look closely at the artwork, wording and colours. Once you approve, we make exactly this."
        approve={() => act(() => http.put(`${url}/customer-approve`), "Design approved")} reject={(reason) => act(() => http.put(`${url}/customer-reject`, { reason }), "Your notes are with the designer")}
      />
    );
  }
  if (order.deliveryOTPCode) {
    return <><h2>Out for delivery today</h2><p>Read this code out to the courier when they hand you the parcel. Do not share it before then.</p><p className="code" aria-label={`Delivery code ${order.deliveryOTPCode.split("").join(" ")}`}>{order.deliveryOTPCode}</p></>;
  }
  if (status === "delivered") return order.hasFeedback ? <Waiting title="Delivered">Thank you for telling us how it went. Enjoy wearing it.</Waiting> : <Feedback order={order} act={act} busy={busy} />;
  if (status === "cancelled") return <Waiting title="This order was cancelled">{order.paymentStatus === "refunded" ? "The simulated payment was marked as refunded." : "Nothing was charged."}</Waiting>;
  if ([...NEW, "assigned_to_designer"].includes(status)) {
    return (
      <>
        <h2>We have your order</h2>
        <p>{status === "assigned_to_designer" ? `${personName(order.designerId)} will look at it and start soon.` : isCustom(order) ? "Our manager is choosing a designer for it." : "We are packing it and choosing a courier."}</p>
        <div><button type="button" className="btn btn--danger" onClick={() => setCancelling(true)}>Cancel order</button></div>
        {cancelling && (
          <Confirm title="Cancel this order?" action="Cancel order" danger busy={busy} onClose={() => setCancelling(false)} onConfirm={async () => { await act(() => http.post(`/customer/order/${order._id}/cancel`), "Order cancelled"); setCancelling(false); }}>
            <p>This cannot be undone. {order.paymentStatus === "completed" && "The simulated payment is marked as refunded."}</p>
          </Confirm>
        )}
      </>
    );
  }
  return NEXT_FOR_CUSTOMER[status] ? <Waiting title={statusText(status)}>{NEXT_FOR_CUSTOMER[status]}</Waiting> : null;
};

// ---- Designer ----


/** Set a percentage on the tape and save it. */
const SetProgress = ({ label, value, save, busy }) => {
  const [at, setAt] = useState(value);
  return (
    <div className="stack">
      <Tape label={label} value={at} onChange={setAt} />
      <div><button type="button" className="btn btn--plain" disabled={busy || at === value} onClick={() => save(at)}>Save progress</button></div>
    </div>
  );
};

const SubmitDesign = ({ order, act, busy }) => {
  const [files, setFiles] = useState([]);
  const [problem, setProblem] = useState("");
  const add = async (event) => {
    const chosen = [...event.target.files];
    event.target.value = "";
    try {
      const read = await Promise.all(chosen.map(async (file) => ({ url: await readFile(file, { types: /^(image\/(png|jpe?g|webp)|application\/pdf)$/ }), name: file.name, type: file.type })));
      setFiles((current) => [...current, ...read].slice(0, 5));
      setProblem("");
    } catch (error) {
      setProblem(errorText(error));
    }
  };
  const submit = (event) => {
    event.preventDefault();
    if (!files.length) return setProblem("Add at least one file for the customer to look at");
    const notes = new FormData(event.currentTarget).get("notes").trim();
    act(async () => {
      // The server takes a design only once it is marked as finished
      await http.put(`/designer/api/order/${order._id}/design-progress`, { designProgress: 100, note: "Design finished" });
      await http.post(`/designer/api/order/${order._id}/submit-design`, { designFiles: files, notes });
    }, "Design sent to the customer");
  };
  return (
    <form className="form" onSubmit={submit}>
      <h3>Finished? Send it to the customer</h3>
      {files.length > 0 && <DesignFiles files={files} />}
      <div className="stack stack--tight">
        <div className="row"><label className="btn btn--plain btn--small upload">{files.length ? "Add more files" : "Choose files"}<input type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf" aria-label="Design files" onChange={add} /></label>{files.length > 0 && <button type="button" className="link" onClick={() => setFiles([])}>Start again</button>}</div>
        <span className="field__hint">Up to 5 pictures or PDFs, 3 MB each.</span>
        {problem && <span className="field__error" role="alert">{problem}</span>}
      </div>
      <Field as="textarea" label="Note to the customer" name="notes" maxLength={1000} hint="Optional" />
      <div><button className="btn" disabled={busy}>{busy ? "Sending…" : "Send for approval"}</button></div>
    </form>
  );
};

/** Progress, stages and finishing: for the designer or the manager, whoever is making it. */
const Making = ({ order, act, busy, role }) => {
  const url = `/${role}/api/order/${order._id}`;
  const saved = (percent) => act(() => http.put(`${url}/${role === "manager" ? "production-progress" : "progress"}`, { progressPercentage: percent }), "Progress saved");
  const { submit } = useForm({}, ({ milestone, notes }, form) => act(async () => { await http.post(`/api/order/${order._id}/milestones`, { milestone, notes: notes.trim() || undefined }); form.reset(); }, `${milestoneText(milestone)}: added to the order`));
  return (
    <>
      <h2>Being made</h2>
      <SetProgress key={order.progressPercentage} label="How far along is it?" value={order.progressPercentage || 0} busy={busy} save={saved} />
      {role === "designer" && (
        <form className="form" onSubmit={submit}>
          <h3>Tell the customer about a finished stage</h3>
          <div className="two"><Field label="Stage" name="milestone" options={MILESTONES} /><Field label="Note" name="notes" maxLength={300} hint="Optional" /></div>
          <div><button className="btn btn--plain" disabled={busy}>Add stage</button></div>
        </form>
      )}
      <div className="stack stack--tight"><h3>All done?</h3><div><button type="button" className="btn" disabled={busy} onClick={() => act(() => http.post(`${url}/complete${role === "manager" ? "-production" : ""}`), "Production finished")}>Finish production</button></div></div>
    </>
  );
};

const StartMaking = ({ order, act, busy, role }) => (
  <><h2>Approved and ready to cut</h2><p>Start production when the cloth is on the table. The customer is told.</p><div><button type="button" className="btn" disabled={busy} onClick={() => act(() => http.post(`/${role}/api/order/${order._id}/start-production`), "Production started")}>Start production</button></div></>
);

const DesignerActions = ({ order, act, busy }) => {
  const { status, _id: id } = order;
  const { submit } = useForm({}, ({ notes }) => act(() => http.put(`/api/orders/${id}/design/submit-to-manager`, { notes }), "Sent to the manager"));
  if (status === "assigned_to_designer") return <><h2>New order for you</h2><p>Look at what the customer asked for below. Accepting tells them you are starting.</p><div><button type="button" className="btn" disabled={busy} onClick={() => act(() => http.post(`/designer/api/order/${id}/accept`), "Order accepted")}>Accept order</button></div></>;
  if (DESIGNING.includes(status)) {
    const reason = status === "design_rejected_by_customer" ? order.designRejection?.reason : status === "design_rejected" ? order.designApproval?.rejectionReason : "";
    return (
      <>
        <h2>{reason ? "Changes wanted" : "Work on the design"}</h2>
        {reason && <p className="note note--warn"><strong>{status === "design_rejected" ? "The manager" : "The customer"} wrote:</strong> {reason}</p>}
        <SetProgress key={order.designProgress} label="How far along is the design?" value={order.designProgress || 0} busy={busy} save={(percent) => act(() => http.put(`/designer/api/order/${id}/design-progress`, { designProgress: percent }), "Progress saved")} />
        <SubmitDesign order={order} act={act} busy={busy} />
      </>
    );
  }
  if (status === "design_pending_customer_approval") return <Waiting title="With the customer">They are looking at your design. You hear from us when they answer.</Waiting>;
  if (status === "design_approved_by_customer") {
    return (
      <form className="form" onSubmit={submit}>
        <h2>The customer approved your design</h2>
        <Field as="textarea" label="Notes for the workroom" name="notes" maxLength={1000} hint="Optional: thread colours, placement, anything they should know" />
        <div><button className="btn" disabled={busy}>Send to the manager</button></div>
      </form>
    );
  }
  if (status === "design_ready") return <Waiting title="With the manager">The manager checks the design before it is cut.</Waiting>;
  if (status === "design_approved") return <StartMaking order={order} act={act} busy={busy} role="designer" />;
  if (MAKING.includes(status)) return <Making order={order} act={act} busy={busy} role="designer" />;
  if (status === "delivered") return <Waiting title="Delivered">Your fee of {money(order.designerFee)} is in your earnings.</Waiting>;
  return <Waiting title={statusText(status)}>{CLOSED.includes(status) ? "There is nothing left to do." : "Your part is done. Your fee is added to your earnings on delivery."}</Waiting>;
};

// ---- Manager ----

const AssignDesigner = ({ order, act, busy }) => {
  const request = useGet("/manager/api/designers");
  const { errors, submit } = useForm({ designerId: (value) => (value ? "" : "Choose a designer") }, ({ designerId }) =>
    act(() => http.post(`/manager/api/order/${order._id}/assign-designer`, { designerId }), "Designer assigned"));
  return (
    <form className="form" onSubmit={submit} noValidate>
      <h2>{order.designerId ? "Waiting for the designer to accept" : "Choose a designer"}</h2>
      {order.designerId && <p>{personName(order.designerId)} has not accepted yet. You can give the order to someone else.</p>}
      <Result request={request} what="The designers" rows={2}>
        {({ designers }) => (
          <Field
            label="Designer" name="designerId" error={errors.designerId}
            options={[["", "Choose…"], ...designers.filter((person) => person.approved && person._id !== order.designerId?._id).map((person) => [person._id, `${personName(person)}, ${person.rating ? `rated ${person.rating}` : "not rated yet"}, ${count(person.orderCount, "order")}${person.isAvailable ? "" : " (not taking orders)"}`])]}
          />
        )}
      </Result>
      <div><button className="btn" disabled={busy || !request.data}>{order.designerId ? "Give to this designer" : "Assign designer"}</button></div>
    </form>
  );
};

const AssignCourier = ({ order, act, busy }) => {
  const people = useGet("/manager/api/delivery-persons");
  const partners = useGet("/api/delivery-partners");
  const { errors, submit } = useForm({ deliveryPersonId: (value) => (value ? "" : "Choose a courier") }, ({ deliveryPersonId, deliveryPartnerId, date, timeSlot }) =>
    act(() => http.post(`/manager/api/order/${order._id}/assign-delivery`, { deliveryPersonId, deliveryPartnerId: deliveryPartnerId || undefined, ...(date && { deliverySlot: { date, timeSlot } }) }), "Courier assigned"));
  return (
    <form className="form" onSubmit={submit} noValidate>
      <h2>{order.deliveryPersonId ? "Waiting for pickup" : "Choose a courier"}</h2>
      {order.deliveryPersonId && <p>{personName(order.deliveryPersonId)} has not picked it up yet. You can send someone else.</p>}
      <Result request={people} what="The couriers" rows={2}>
        {({ deliveryPersons }) => <Field label="Courier" name="deliveryPersonId" error={errors.deliveryPersonId} options={[["", "Choose…"], ...deliveryPersons.map((person) => [person._id, personName(person)])]} />}
      </Result>
      {partners.data?.partners.length > 0 && <Field label="Delivery company" name="deliveryPartnerId" options={[["", "Best for this pincode"], ...partners.data.partners.map((partner) => [partner._id, partner.name])]} />}
      <div className="two">
        <Field label="Delivery day" name="date" type="date" min={new Date().toISOString().slice(0, 10)} hint="Optional" />
        <Field label="Time" name="timeSlot" options={["9AM-12PM", "12PM-3PM", "3PM-6PM", "6PM-9PM"]} />
      </div>
      <div><button className="btn" disabled={busy || !people.data}>{order.deliveryPersonId ? "Send this courier" : "Assign courier"}</button></div>
    </form>
  );
};

const ManagerActions = ({ order, act, busy }) => {
  const [confirming, setConfirming] = useState(false);
  const { status, _id: id } = order;
  const custom = isCustom(order);
  if (custom && [...NEW, "assigned_to_designer"].includes(status)) return <AssignDesigner key={order.designerId?._id} order={order} act={act} busy={busy} />;
  if (status === "production_completed" || (!custom && NEW.includes(status)) || status === "ready_for_pickup") return <AssignCourier key={order.deliveryPersonId?._id} order={order} act={act} busy={busy} />;
  if (status === "design_ready") {
    return (
      <Review
        order={order} busy={busy} title="Check this design before it is cut" text="The customer has approved it. Check that it can be made as drawn."
        approve={() => act(() => http.post(`/manager/api/order/${id}/approve-design`), "Design approved")} reject={(reason) => act(() => http.post(`/manager/api/order/${id}/reject-design`, { reason }), "Sent back to the designer")}
      />
    );
  }
  if (status === "design_approved") return <StartMaking order={order} act={act} busy={busy} role="manager" />;
  if (MAKING.includes(status)) return <Making order={order} act={act} busy={busy} role="manager" />;
  if (MOVING.includes(status)) {
    return (
      <>
        <h2>{statusText(status)}</h2>
        <p>{personName(order.deliveryPersonId)} confirms the handover with the customer’s code. Only step in if that is not possible.</p>
        <div><button type="button" className="btn btn--plain" onClick={() => setConfirming(true)}>Mark as delivered without the code</button></div>
        {confirming && (
          <Confirm title="Mark as delivered?" action="Mark as delivered" busy={busy} onClose={() => setConfirming(false)} onConfirm={async () => { await act(() => http.post(`/manager/order/${id}/deliver`), "Marked as delivered"); setConfirming(false); }}>
            <p>Do this only when the customer has told you they have the parcel. Your name is kept with it.</p>
          </Confirm>
        )}
      </>
    );
  }
  return <Waiting title={statusText(status)}>{CLOSED.includes(status) ? "There is nothing left to do." : `This step is with ${status === "design_pending_customer_approval" ? "the customer" : personName(order.designerId) || "the designer"}.`}</Waiting>;
};

// ---- Courier ----

const HandOver = ({ order, act, busy }) => {
  const { errors, submit } = useForm({ otp: (value) => (/^\d{4}$/.test(value.trim()) ? "" : "Enter the 4 digits the customer reads out"), receivedBy: required("who took the parcel") }, ({ otp, receivedBy, relationship, notes }) =>
    act(() => http.post(`/delivery/api/order/${order._id}/deliver`, { otp: otp.trim(), receivedBy: receivedBy.trim(), relationship, notes: notes.trim() || undefined }), "Delivered"));
  return (
    <form className="form" onSubmit={submit} noValidate>
      <h2>Hand it over</h2>
      <Field label="Code from the customer" name="otp" inputMode="numeric" maxLength={4} autoComplete="off" error={errors.otp} hint="It is on their order page" />
      <div className="two">
        <Field label="Taken by" name="receivedBy" defaultValue={order.shippingAddress?.name} error={errors.receivedBy} />
        <Field label="Who is that?" name="relationship" options={[["Self", "The customer"], ["Family", "Family"], ["Security", "Security desk"], ["Other", "Someone else"]]} />
      </div>
      <Field label="Note" name="notes" maxLength={300} hint="Optional" />
      <div><button className="btn" disabled={busy}>Confirm delivery</button></div>
    </form>
  );
};

const CourierActions = ({ order, act, busy }) => {
  const { status, _id: id } = order;
  const url = `/delivery/api/order/${id}`;
  const step = (path, message, body) => act(() => http.post(`${url}/${path}`, body), message);
  const { submit } = useForm({}, ({ location }) => step("in-transit", "Location added", { location: location.trim() || undefined }));
  const share = () => act(async () => {
    const { coords } = await new Promise((resolve, reject) => {
      if (!navigator.geolocation) reject(new Error("This device cannot share its location."));
      else navigator.geolocation.getCurrentPosition(resolve, () => reject(new Error("Your location is not available. Allow it in the browser and try again.")), { timeout: 10000 });
    });
    await http.put(`${url}/location`, { lat: coords.latitude, lng: coords.longitude });
  }, "Location shared with the customer");
  if (status === "ready_for_pickup") return <><h2>Ready for pickup</h2><p>Collect the parcel from the workroom, then confirm it here.</p><div><button type="button" className="btn" disabled={busy} onClick={() => step("pickup", "Picked up")}>I have picked it up</button></div></>;
  if (["picked_up", "in_transit"].includes(status)) {
    return (
      <>
        <h2>{statusText(status)}</h2>
        {status === "picked_up" && <form className="chat__write" onSubmit={submit}><Field label="Where is it now?" name="location" maxLength={100} hint="Optional, shown to the customer" /><button className="btn btn--plain" disabled={busy}>Mark as on the way</button></form>}
        <p>Setting off for the customer’s door? They get a code to read out to you.</p>
        <div className="row"><button type="button" className="btn" disabled={busy} onClick={() => step("out-for-delivery", "Out for delivery")}>Start the delivery</button><button type="button" className="btn btn--plain" disabled={busy} onClick={share}>Share my location</button></div>
      </>
    );
  }
  if (status === "out_for_delivery") return <><HandOver order={order} act={act} busy={busy} /><div><button type="button" className="link" disabled={busy} onClick={share}>Share my location with the customer</button></div></>;
  if (status === "delivered") return <Waiting title="Delivered">Handed over on {day(order.deliveredAt)}{order.proofOfDelivery?.receivedBy && ` to ${order.proofOfDelivery.receivedBy}`}.</Waiting>;
  return <Waiting title={statusText(status)}>There is nothing left to do.</Waiting>;
};

// ---- Admin ----

const AdminActions = ({ order, act, busy }) => {
  const [next, setNext] = useState("");
  const { errors, submit } = useForm({ status: (value) => (value && value !== order.status ? "" : "Choose a different status") }, ({ status }) => setNext(status));
  if (CLOSED.includes(order.status)) return <Waiting title={statusText(order.status)}>This order is closed. Its status can no longer change.</Waiting>;
  return (
    <form key={order.status} className="form" onSubmit={submit} noValidate>
      <h2>Correct the status</h2>
      <p>Orders move by themselves as people do their part. Use this only to put right a mistake.</p>
      <Field label="Status" name="status" defaultValue={order.status} error={errors.status} options={STATUSES.map((status) => [status, statusText(status)])} />
      <div><button className="btn btn--plain" disabled={busy}>Change status</button></div>
      {next && (
        <Confirm title={`Change to “${statusText(next)}”?`} action="Change status" danger={next === "cancelled"} busy={busy} onClose={() => setNext("")} onConfirm={async () => { await act(() => http.put(`/admin/order/${order._id}/status`, { status: next }), "Status changed"); setNext(""); }}>
          <p>{CLOSED.includes(next) ? "This closes the order for good." : "The customer sees the new status at once."}</p>
        </Confirm>
      )}
    </form>
  );
};

const BY_ROLE = { customer: CustomerActions, designer: DesignerActions, manager: ManagerActions, delivery: CourierActions, admin: AdminActions };

export const OrderActions = ({ order, reload }) => {
  const { role } = useUser();
  const [run, busy] = useAction();
  // Reload after a refusal too: it usually means someone else moved the order on
  const act = (work, done) => run(async () => { try { return await work(); } finally { await reload(); } }, done);
  const Actions = BY_ROLE[role];
  return <section className="sheet stack order__do" aria-label="What to do now"><Actions order={order} act={act} busy={busy} /></section>;
};
