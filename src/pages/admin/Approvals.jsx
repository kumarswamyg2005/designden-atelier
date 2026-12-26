import { useState } from "react";
import { Confirm, Empty, Page, Result, Table } from "../../components/ui";
import { useAction, useGet } from "../../hooks";
import { day, personName } from "../../lib/format";
import { http } from "../../services/api";

const Approvals = () => {
  const request = useGet("/admin/pending-managers");
  const [refusing, setRefusing] = useState(null);
  const [run, busy] = useAction();
  const answer = (person, verb, done) => run(async () => { await http.post(`/admin/${verb}-manager/${person._id}`); await request.reload(); setRefusing(null); }, done);
  return (
    <Page title="Approvals" lead="Managers and couriers who signed up. They see customers’ names and addresses, so check who they are first.">
      <Result request={request} what="The applications">
        {({ managers }) => (managers.length ? (
          <Table caption="People waiting for approval" rows={managers} columns={[
            ["Name", (person) => <><span className="strong">{personName(person)}</span><div className="muted small">{person.email}</div></>],
            ["Wants to be", (person) => (person.role === "delivery" ? "A courier" : "A manager")],
            ["Mobile", (person) => person.contactNumber || <span className="muted">Not given</span>],
            ["Signed up", (person) => day(person.createdAt)],
            ["", (person) => <div className="row"><button type="button" className="btn btn--small" disabled={busy} onClick={() => answer(person, "approve", `${personName(person)} can now log in`)}>Approve</button><button type="button" className="link link--bad" disabled={busy} onClick={() => setRefusing(person)}>Turn down</button></div>, "r"],
          ]} />
        ) : <Empty title="Nobody is waiting" action={["/admin/designers", "Go to designers"]}>New managers and couriers appear here. Designers have their own page.</Empty>)}
      </Result>
      {refusing && <Confirm title={`Turn ${personName(refusing)} down?`} action="Turn down" danger busy={busy} onClose={() => setRefusing(null)} onConfirm={() => answer(refusing, "reject", "Application turned down")}><p>Their account is deleted. They can sign up again.</p></Confirm>}
    </Page>
  );
};

export default Approvals;
