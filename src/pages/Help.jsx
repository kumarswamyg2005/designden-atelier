import { useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import { Page } from "../components/ui";
import { useUser } from "../hooks";
import { startTour } from "../store";

const ANSWERS = [
  ["Designing and ordering", [
    ["How do I have something made?", <>Open the <Link to="/customer/design-studio">design studio</Link>, choose the garment, cloth, colour and artwork, and add it to your cart. At checkout you can pick a designer or let our manager choose one.</>],
    ["Can I use my own picture?", "Yes. In the studio, choose “Use your own picture”. PNG, JPG and WebP files up to 3 MB work."],
    ["Can I change the design after ordering?", "Yes, until you approve it. Message your designer on the order page, or ask for changes when the finished design comes to you. Nothing is cut before you approve."],
    ["Which sizes are there?", "XS to XXL for made-to-order pieces. Ready-made pieces list their own sizes."],
  ]],
  ["Paying", [
    ["How do I pay?", "You can choose card, UPI, net banking, wallet or cash on delivery. This is a demonstration shop, so payment is simulated: no money moves and we never ask for card details."],
    ["What does the total include?", "The garment, the designer’s fee for a custom order, 18% tax and ₹100 delivery. You see each line before you order."],
    ["Can I cancel?", "Yes, from the order page, until the designer has accepted the order or a ready-made piece has been handed to a courier."],
  ]],
  ["Delivery", [
    ["Where is my order?", <>Every order has its own page with a stitched line that fills in as it moves along. Find it under <Link to="/customer/dashboard">My orders</Link>.</>],
    ["What is the delivery code?", "Four digits that appear on your order page once the courier is on the way. Read them out at the door. Do not share them before you have the parcel."],
  ]],
  ["Your account", [
    ["How do I make logging in safer?", <>Turn on login codes under <Link to="/security">Account and security</Link>.</>],
    ["I signed up as a designer, manager or courier and cannot log in", "An admin approves those accounts first. Try again later."],
  ]],
];

const Help = () => {
  const user = useUser();
  const dispatch = useDispatch();
  return (
    <Page title="Help" actions={user?.role === "customer" && <button type="button" className="btn btn--plain" onClick={() => dispatch(startTour())}>Tutorial</button>}>
      <div className="help">
        {ANSWERS.map(([topic, questions]) => (
          <section key={topic}>
            <h2>{topic}</h2>
            <div>{questions.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
          </section>
        ))}
        {user?.role === "customer" && <p className="note">Something about an order in progress? <Link to="/customer/dashboard">Open the order</Link> and message your designer there.</p>}
      </div>
    </Page>
  );
};

export default Help;
