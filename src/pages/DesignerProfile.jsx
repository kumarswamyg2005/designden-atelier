import { Link, useParams } from "react-router-dom";
import { Page, Result, Stars } from "../components/ui";
import { useGet, useUser } from "../hooks";
import { AVAILABILITY, availabilityTone } from "../lib/designers";
import { count, day, money } from "../lib/format";

const Profile = ({ person }) => {
  const user = useUser();
  const { designFee, turnaroundDays, experience, completedOrders, joinedAt, availabilityStatus, isAvailable } = person;
  const work = [
    ...person.portfolio.map(({ _id, title, image, description }) => ({ _id, title, image, description })),
    ...person.portfolioItems.map(({ _id, name, graphic, images, description }) => ({ _id, title: name, image: graphic || images?.[0], description })),
  ].filter(({ image }) => image);
  const status = isAvailable ? availabilityStatus : "not_accepting";
  return (
    <Page
      title={person.name} back={["/marketplace", "All designers"]}
      lead={person.specializations.join(", ")}
    >
      <div className="split">
        <div>
          <p className="bio">{person.bio}</p>
          <section className="section">
            <h2 style={{ marginBottom: 24 }}>Work</h2>
            {work.length ? (
              <div className="rack">
                {work.map(({ _id, title, image, description }) => (
                  <figure className="piece" key={_id || image}>
                    <div className="garment"><img src={image} alt={title} loading="lazy" /></div>
                    <figcaption className="piece__text"><h3>{title}</h3>{description && <p className="muted small">{description}</p>}</figcaption>
                  </figure>
                ))}
              </div>
            ) : <p className="muted">{person.name} has not added any work yet.</p>}
          </section>
          {person.reviews.length > 0 && (
            <section className="section">
              <h2>Reviews</h2>
              <ul className="reviews">
                {person.reviews.map((review) => (
                  <li key={review._id}><Stars value={review.rating} /><p>{review.comment}</p><p className="small muted">{review.userId?.name || "A customer"}, {day(review.createdAt)}</p></li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside className="split__side sheet stack">
          <Stars value={person.rating} total={person.totalRatings} />
          <dl className="facts">
            <dt>Design fee</dt><dd className="strong num">{money(designFee)} per order</dd>
            <dt>Takes about</dt><dd>{count(turnaroundDays, "day")}</dd>
            <dt>Experience</dt><dd>{count(experience, "year")}</dd>
            <dt>Finished</dt><dd>{count(completedOrders, "order")}</dd>
            <dt>Joined</dt><dd>{day(joinedAt)}</dd>
            <dt>Now</dt><dd><span className={`status status--${availabilityTone[status]}`}>{AVAILABILITY[status]}</span></dd>
          </dl>
          {(!user || user.role === "customer") && (isAvailable
            ? <><Link className="btn btn--wide" to={`/customer/design-studio?designerId=${person._id}`}>Start a design</Link><p className="small muted">You draw it up first. {person.name} gets it once you order.</p></>
            : <p className="note note--warn">Not taking orders at the moment. <Link to="/marketplace?available=true">See who is</Link>.</p>)}
        </aside>
      </div>
    </Page>
  );
};

const DesignerProfile = () => {
  const { id } = useParams();
  const request = useGet(`/api/marketplace/designers/${id}`);
  if (request.data) return <Profile person={request.data.designer} />;
  return <div className="page wrap"><Result request={request} what="This designer" rows={6} /></div>;
};

export default DesignerProfile;
