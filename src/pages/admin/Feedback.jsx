import { Link } from "react-router-dom";
import { Empty, Figures, Page, Result, Stars } from "../../components/ui";
import { useGet } from "../../hooks";
import { day, personName } from "../../lib/format";

const Feedback = () => {
  const request = useGet("/admin/feedbacks");
  return (
    <Page title="Feedback" lead="What customers wrote after their orders arrived.">
      <Result request={request} what="The feedback">
        {({ feedbacks }) => {
          if (!feedbacks.length) return <Empty title="No feedback yet">Customers are asked for it on the order page after delivery.</Empty>;
          const average = feedbacks.reduce((sum, { rating }) => sum + rating, 0) / feedbacks.length;
          return (
            <>
              <Figures items={[["Average rating", average.toFixed(1)], ["Comments", feedbacks.length], ["3 stars or fewer", feedbacks.filter(({ rating }) => rating <= 3).length]]} />
              <ul className="reviews">
                {feedbacks.map((entry) => <li key={entry._id}><Stars value={entry.rating} /><p>{entry.comment}</p><p className="small muted">{personName(entry.userId) || "Deleted account"}, {day(entry.createdAt)}{entry.orderId && <>, <Link to={`/admin/order/${entry.orderId}`}>see the order</Link></>}</p></li>)}
              </ul>
            </>
          );
        }}
      </Result>
    </Page>
  );
};

export default Feedback;
