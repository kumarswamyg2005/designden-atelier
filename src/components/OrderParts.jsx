import { useEffect, useRef } from "react";
import { useAction, useForm, useGet, useRefresh, useUser } from "../hooks";
import { money, personName, time } from "../lib/format";
import { GARMENTS, colorName } from "../lib/garments";
import { itemImage, itemName } from "../lib/orders";
import { http } from "../services/api";
import { Garment } from "./Garment";
import { Field, Result, Thumb } from "./ui";

/** Finished drawings: pictures are shown, other files are links. */
export const DesignFiles = ({ files }) => (
  <ul className="drawings">
    {files.map((file) => (
      <li key={file._id || file.url}>
        <a href={file.url} download={file.name} target="_blank" rel="noreferrer">
          {file.type?.startsWith("image") && <img src={file.url} alt={`Design: ${file.name}`} />}
          {file.name}
        </a>
      </li>
    ))}
  </ul>
);

/** What was ordered. For a custom piece, everything a designer needs to draw it, with the first one shown in 3D. */
export const OrderItems = ({ order }) => {
  const shown = order.items.find(({ designId: design }) => GARMENTS[design?.category]);
  return (
  <ul>
    {order.items.map((item, i) => {
      const { designId: design } = item;
      const artwork = design?.customImage || (design?.graphic && design.graphic !== "None" ? `/images/graphics/${design.graphic.split("/").pop()}` : "");
      return (
        <li className={`line ${item === shown ? "line--stand" : ""}`} key={item._id || i}>
          {item === shown
            ? <div className="line__stand"><Garment spec={GARMENTS[design.category]} color={design.color} fabric={design.fabric} print={design.pattern} graphic={artwork} placement={design.placement} text={design.customText} label={itemName(item)} /></div>
            : <Thumb src={itemImage(item)} color={design?.color} />}
          <div className="stack stack--tight">
            <h3>{itemName(item)}</h3>
            {design ? (
              <dl className="facts small">
                <dt>Garment</dt><dd>{[design.category, design.gender].filter(Boolean).join(", cut for ").toLowerCase()}</dd>
                <dt>Cloth</dt><dd>{design.fabric}</dd>
                <dt>Colour</dt><dd className="row" style={{ gap: 8 }}><span className="chip" style={{ backgroundColor: design.color }} />{colorName(design.color)}{colorName(design.color) !== design.color && <span className="muted">{design.color}</span>}</dd>
                <dt>Print</dt><dd>{design.pattern || "Solid"}</dd>
                {design.customText && <><dt>Lettering</dt><dd>“{design.customText}”</dd></>}
                {artwork && <><dt>Artwork</dt><dd><a href={artwork} download={design.customImage ? "customer-artwork" : undefined} target="_blank" rel="noreferrer">{design.customImage ? "Customer’s own picture" : "From the library"}</a>, {(design.placement || "Front").toLowerCase()}</dd></>}
                <dt>Size</dt><dd>{item.size || design.size}</dd>
                {item.quantity > 1 && <><dt>Pieces</dt><dd>{item.quantity}</dd></>}
              </dl>
            ) : <p className="muted small">{[item.size && `Size ${item.size}`, item.color, `${item.quantity} ${item.quantity === 1 ? "piece" : "pieces"}`].filter(Boolean).join(", ")}</p>}
          </div>
          <span className="num strong">{money(item.price * item.quantity)}</span>
        </li>
      );
    })}
  </ul>
  );
};

/** Messages between the customer and the designer. A manager can read along. */
export const Chat = ({ order }) => {
  const user = useUser();
  const request = useGet(`/api/order/${order._id}/messages`);
  useRefresh(request.reload, 15);
  const [run, busy] = useAction();
  const list = useRef(null);
  const total = request.data?.messages.length;
  useEffect(() => { list.current?.scrollTo(0, list.current.scrollHeight); }, [total]);
  const { errors, submit } = useForm({ message: (value) => (value.trim() ? "" : "Write a message first") }, ({ message }, form) =>
    run(async () => { await http.post(`/api/order/${order._id}/messages`, { message: message.trim() }); form.reset(); await request.reload(); }));
  const other = user.role === "customer" ? personName(order.designerId) || "your designer" : personName(order.userId) || "the customer";
  const writes = user.role !== "manager";
  return (
    <section className="section">
      <h2 style={{ marginBottom: 16 }}>{writes ? `Messages with ${other}` : "Messages between customer and designer"}</h2>
      <Result request={request} what="The messages" rows={3}>
        {({ messages }) => (messages.length ? (
          <ol className="chat" ref={list} tabIndex={0} aria-label="Messages">
            {messages.map((message) => {
              const own = String(message.senderId?._id) === String(user.id);
              return (
                <li key={message._id} data-own={own}>
                  <p>{message.message}</p>
                  <span className="small muted">{own ? "You" : personName(message.senderId) || message.senderRole}, {time(message.createdAt)}</span>
                </li>
              );
            })}
          </ol>
        ) : <p className="muted">{writes ? "No messages yet. Ask about fit, colour or artwork here." : "They have not written to each other yet."}</p>)}
      </Result>
      {writes && (
        <form className="chat__write" onSubmit={submit} noValidate>
          <Field label="Your message" name="message" maxLength={2000} autoComplete="off" error={errors.message} />
          <button className="btn btn--plain" disabled={busy}>Send</button>
        </form>
      )}
    </section>
  );
};
