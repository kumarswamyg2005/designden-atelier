import { useState } from "react";
import { DesignerDetails } from "../../components/DesignerDetails";
import { Payouts } from "../../components/Payouts";
import { Empty, Field, Page, Result, Stars, Table } from "../../components/ui";
import { useAction, useForm, useGet } from "../../hooks";
import { day, personName } from "../../lib/format";
import { http } from "../../services/api";

const Edit = ({ designer, onSaved }) => {
  const profile = designer.designerProfile || {};
  const [run, busy] = useAction();
  const { errors, submit } = useForm(
    { name: (value) => (value.trim() ? "" : "Enter a name"), designFee: (value) => (Number(value) >= 100 && Number(value) <= 10000 ? "" : "Enter a fee from ₹100 to ₹10,000") },
    ({ name, bio, experience, specializations, designFee }) => run(async () => {
      await http.put(`/api/admin/designers/${designer._id}`, { name: name.trim(), designerProfile: { bio: bio.trim(), experience: Number(experience), designFee: Number(designFee), specializations: specializations.split(",").map((part) => part.trim()).filter(Boolean) } });
      await onSaved();
    }, "Designer saved"),
  );
  return (
    <details>
      <summary className="strong">Edit these details</summary>
      <form className="form" onSubmit={submit} noValidate style={{ marginTop: 16 }}>
        <div className="two">
          <Field label="Name" name="name" defaultValue={designer.name} error={errors.name} />
          <Field label="Works on" name="specializations" defaultValue={profile.specializations?.join(", ")} hint="Separated by commas" />
          <Field label="Years of experience" name="experience" type="number" min="0" defaultValue={profile.experience || 0} />
          <Field label="Design fee, in rupees" name="designFee" type="number" defaultValue={profile.designFee || 500} error={errors.designFee} />
        </div>
        <Field as="textarea" label="About" name="bio" defaultValue={profile.bio} maxLength={600} />
        <div><button className="btn btn--plain" disabled={busy}>Save details</button></div>
      </form>
    </details>
  );
};

const Designers = () => {
  const request = useGet("/api/admin/designers");
  const [open, setOpen] = useState(null);
  const [run, busy] = useAction();
  const approve = (person) => run(async () => { await http.put(`/api/admin/designers/${person._id}/approve`, { approved: !person.approved }); await request.reload(); }, `${personName(person)} ${person.approved ? "is on hold" : "can now take orders"}`);
  return (
    <Page title="Designers" lead="Approve new designers, or put one on hold. Someone on hold cannot log in or get orders.">
      <Result request={request} what="The designers" rows={6}>
        {({ designers }) => (designers.length ? (
          <Table caption="Designers" rows={[...designers].sort((a, b) => a.approved - b.approved)} columns={[
            ["Designer", (person) => <><button type="button" className="link strong" onClick={() => setOpen(person)}>{personName(person)}</button><div className="muted small">{person.email}</div></>],
            ["Works on", (person) => person.designerProfile?.specializations?.slice(0, 3).join(", ") || <span className="muted">Not stated</span>],
            ["Rating", (person) => <Stars value={person.designerProfile?.rating} />],
            ["Joined", (person) => <span className="nowrap">{day(person.createdAt)}</span>],
            ["State", (person) => <span className={`status status--${person.approved ? "ok" : "warn"}`}>{person.approved ? "Approved" : "Not approved"}</span>],
            ["", (person) => <button type="button" className={person.approved ? "link link--bad" : "btn btn--small"} disabled={busy} onClick={() => approve(person)}>{person.approved ? "Put on hold" : "Approve"}</button>, "r"],
          ]} />
        ) : <Empty title="No designers yet">They appear here once they sign up.</Empty>)}
      </Result>
      <div id="payouts"><Payouts base="/api/admin" /></div>
      {open && <DesignerDetails designer={open} url={`/api/admin/designers/${open._id}`} onClose={() => setOpen(null)}>{({ designer }, reload) => <Edit designer={designer} onSaved={() => Promise.all([reload(), request.reload()])} />}</DesignerDetails>}
    </Page>
  );
};

export default Designers;
