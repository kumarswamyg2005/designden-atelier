import { useForm } from "../hooks";
import { pincode, required } from "../lib/rules";
import { Field, Modal } from "./ui";

export const AddressForm = ({ address, busy, onSave, onClose }) => {
  const { errors, submit } = useForm(
    { street: required("the street and house number"), city: required("the city"), state: required("the state"), pincode },
    ({ isDefault, ...details }) => onSave({ ...details, pincode: details.pincode.trim(), isDefault: isDefault === "on" }),
  );
  return (
    <Modal title={address._id ? "Edit address" : "Add an address"} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <Field label="Street and house number" name="street" defaultValue={address.street} autoComplete="street-address" error={errors.street} />
        <div className="two">
          <Field label="City" name="city" defaultValue={address.city} autoComplete="address-level2" error={errors.city} />
          <Field label="State" name="state" defaultValue={address.state} autoComplete="address-level1" error={errors.state} />
          <Field label="Pincode" name="pincode" defaultValue={address.pincode} inputMode="numeric" maxLength={6} autoComplete="postal-code" error={errors.pincode} />
        </div>
        <label className="check"><input type="checkbox" name="isDefault" defaultChecked={address.isDefault} /> Use this one first at checkout</label>
        <div className="modal__foot"><button type="button" className="btn btn--plain" onClick={onClose}>Go back</button><button className="btn" disabled={busy}>Save address</button></div>
      </form>
    </Modal>
  );
};
