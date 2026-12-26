import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { Bones, Empty, Field, Page, Problem, Result, Stars, Thumb } from "../../components/ui";
import { useForm, useGet, useUser } from "../../hooks";
import { count, errorText, money, personName } from "../../lib/format";
import { itemImage, itemName } from "../../lib/orders";
import { email, phone, pincode, required } from "../../lib/rules";
import { http } from "../../services/api";
import { emptyCart, loadCart } from "../../store";
import { Quote } from "./Cart";

const PAYMENTS = [["card", "Card"], ["upi", "UPI"], ["netbanking", "Net banking"], ["wallet", "Wallet"], ["cod", "Cash on delivery"]];

const CheckoutForm = ({ items, addresses }) => {
  const user = useUser();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const isCustom = items.some((item) => item.designId && !item.productId);
  const preset = items.find((item) => item.designId?.designerId)?.designId.designerId;
  const [wantedId, setDesignerId] = useState(preset?._id || "");
  const [address, setAddress] = useState(addresses.find((a) => a.isDefault) || addresses[0] || {});
  const [place, setPlace] = useState({ city: address.city || "", state: address.state || "" });
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const designers = useGet(isCustom ? "/api/designers?sortBy=rating" : null);
  // The designer named on the design may have stopped taking orders since
  const isAway = Boolean(wantedId && designers.data && !designers.data.designers.some((person) => person._id === wantedId));
  const designerId = isAway ? "" : wantedId;
  const quote = useGet(`/customer/api/quote?designerId=${designerId}`);

  const pick = (next) => {
    setAddress(next);
    setPlace({ city: next.city || "", state: next.state || "" });
  };
  const findPlace = async ({ target }) => {
    if (pincode(target.value)) return;
    const found = await http.get(`/api/pincode/${target.value.trim()}`).catch(() => null);
    if (found?.data) setPlace((current) => ({ city: current.city || found.data.city, state: current.state || found.data.state }));
  };

  const { errors, submit } = useForm(
    {
      name: required("the name on the parcel"), phone, email: (value) => (value.trim() ? email(value) : ""), alternativePhone: (value) => (value.trim() ? phone(value) : ""),
      deliveryAddress: required("the street and house number"), pincode, city: required("the city"), state: required("the state"),
    },
    async ({ saveAddress, ...values }) => {
      setBusy(true);
      setProblem("");
      try {
        const { orderId } = await http.post("/customer/api/process-checkout", { ...values, saveAddress: saveAddress === "on", selectedDesignerId: designerId });
        dispatch(emptyCart());
        navigate(`/customer/order/${orderId}`, { replace: true, state: { placed: true } });
      } catch (error) {
        setProblem(errorText(error));
        dispatch(loadCart());
        setBusy(false);
      }
    },
  );

  return (
    <form onSubmit={submit} noValidate className="split">
      <div className="stack checkout">
        {isCustom && (
          <fieldset className="stack">
            <legend><h2>Your designer</h2></legend>
            {isAway && <p className="note note--warn">{personName(preset) || "The designer you chose"} is not taking orders at the moment. Choose someone else, or let us match you.</p>}
            <Result request={designers} what="The designers" rows={3}>
              {({ designers: list }) => (
                <div className="checkout__designers">
                  <label className="choice">
                    <input type="radio" name="designer" checked={!designerId} onChange={() => setDesignerId("")} />
                    <span><strong>Match me with someone</strong><br /><span className="muted small">Our manager picks a designer who suits the piece. Fee {money(500)}.</span></span>
                  </label>
                  {list.map((person) => (
                    <label className="choice" key={person._id}>
                      <input type="radio" name="designer" checked={designerId === person._id} onChange={() => setDesignerId(person._id)} />
                      <span className="checkout__designer">
                        <span><strong>{person.name}</strong><br /><span className="muted small">{person.specializations.slice(0, 3).join(", ")}, about {count(person.turnaroundDays, "day")}</span></span>
                        <span className="small"><Stars value={person.rating} /> <span className="num">{money(person.designFee)}</span></span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </Result>
          </fieldset>
        )}

        <fieldset className="stack">
          <legend><h2>Where it goes</h2></legend>
          {addresses.length > 0 && (
            <div>
              {addresses.map((saved) => (
                <label className="choice" key={saved._id}><input type="radio" name="savedAddress" checked={address._id === saved._id} onChange={() => pick(saved)} /><span>{saved.street}, {saved.city}, {saved.state} {saved.pincode}</span></label>
              ))}
              <label className="choice"><input type="radio" name="savedAddress" checked={!address._id} onChange={() => pick({})} /><span>Another address</span></label>
            </div>
          )}
          <div className="two">
            <Field label="Name on the parcel" name="name" autoComplete="name" defaultValue={personName(user)} error={errors.name} />
            <Field label="Mobile number" name="phone" type="tel" autoComplete="tel-national" defaultValue={user.contactNumber} error={errors.phone} hint="The courier calls this number" />
            <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={user.email} error={errors.email} />
            <Field label="Second number" name="alternativePhone" type="tel" error={errors.alternativePhone} hint="Optional" />
          </div>
          <Field key={`street-${address._id}`} label="Street and house number" name="deliveryAddress" autoComplete="street-address" defaultValue={address.street} error={errors.deliveryAddress} />
          <div className="three">
            <Field key={`pin-${address._id}`} label="Pincode" name="pincode" inputMode="numeric" maxLength={6} autoComplete="postal-code" defaultValue={address.pincode} error={errors.pincode} onBlur={findPlace} />
            <Field label="City" name="city" autoComplete="address-level2" value={place.city} onChange={(event) => setPlace({ ...place, city: event.target.value })} error={errors.city} />
            <Field label="State" name="state" autoComplete="address-level1" value={place.state} onChange={(event) => setPlace({ ...place, state: event.target.value })} error={errors.state} />
          </div>
          {!address._id && <label className="check"><input type="checkbox" name="saveAddress" defaultChecked /> Save this address for next time</label>}
        </fieldset>

        <fieldset className="stack">
          <legend><h2>Payment</h2></legend>
          <p className="note note--warn"><strong>Payment is simulated.</strong> No money moves and you will not be asked for card or bank details.</p>
          <div>
            {PAYMENTS.map(([value, text]) => (
              <label className="choice" key={value}><input type="radio" name="paymentMethod" value={value} defaultChecked={value === "card"} /><span>{text}{value === "cod" && <span className="muted small"> (marked as unpaid until it is delivered)</span>}</span></label>
            ))}
          </div>
        </fieldset>
      </div>

      <aside className="split__side sheet stack">
        <h2>Your order</h2>
        <ul>
          {items.map((item) => (
            <li className="line" key={item._id}>
              <Thumb small src={itemImage(item)} color={item.designId?.color} />
              <div>{itemName(item)}<div className="muted small">{[item.size && `Size ${item.size}`, item.quantity > 1 && `${item.quantity} pieces`].filter(Boolean).join(", ")}</div></div>
            </li>
          ))}
        </ul>
        <Result request={quote} what="The total" rows={4}>{({ quote: sums }) => <Quote quote={sums} />}</Result>
        {problem && <p className="note note--bad" role="alert">{problem} Your cart is unchanged.</p>}
        <button className="btn btn--wide" disabled={busy || !quote.data}>{busy ? "Placing your order…" : "Place order"}</button>
        <p className="small muted"><Link to="/customer/cart">Change what is in the cart</Link></p>
      </aside>
    </form>
  );
};

const Checkout = () => {
  const dispatch = useDispatch();
  const { items, error } = useSelector((state) => state.cart);
  const addresses = useGet("/api/customer/addresses");
  // Prices and stock may have moved since the cart was last read
  useEffect(() => { dispatch(loadCart()); }, [dispatch]);
  return (
    <Page title="Checkout" back={["/customer/cart", "Back to cart"]}>
      {items && !items.length ? <Empty title="There is nothing to check out" action={["/shop", "Go to the shop"]}>Your cart is empty.</Empty>
        : error && !items ? <Problem error={new Error(error)} retry={() => dispatch(loadCart())} what="Your cart" />
        : items ? <Result request={addresses} what="Your addresses">{({ addresses: saved }) => <CheckoutForm items={items} addresses={saved} />}</Result>
        : <Bones />}
    </Page>
  );
};

export default Checkout;
