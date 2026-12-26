// How an order's status is shown. The server decides which steps are possible.

const STATUS = {
  pending: ["Order received", "idle"],
  assigned_to_manager: ["With our manager", "idle"],
  confirmed: ["Confirmed", "idle"],
  processing: ["Being prepared", "idle"],
  assigned_to_designer: ["Waiting for the designer", "idle"],
  designer_accepted: ["Designer has accepted", "now"],
  design_in_progress: ["Being designed", "now"],
  design_pending_customer_approval: ["Waiting for approval", "warn"],
  design_approved_by_customer: ["Approved by the customer", "now"],
  design_rejected_by_customer: ["Customer asked for changes", "warn"],
  design_ready: ["Manager is checking the design", "now"],
  design_approved: ["Design approved, ready to make", "now"],
  design_rejected: ["Manager asked for changes", "warn"],
  in_production: ["Being made", "now"],
  production_milestone: ["Being made", "now"],
  production_completed: ["Made, waiting for a courier", "now"],
  ready_for_pickup: ["Waiting for pickup", "now"],
  picked_up: ["Picked up", "now"],
  in_transit: ["On the way", "now"],
  out_for_delivery: ["Out for delivery", "now"],
  delivered: ["Delivered", "ok"],
  cancelled: ["Cancelled", "bad"],
  return_requested: ["Return requested", "warn"],
  returned: ["Returned", "idle"],
};
export const STATUSES = Object.keys(STATUS);
export const statusText = (status) => STATUS[status]?.[0] || status || "";
export const statusTone = (status) => STATUS[status]?.[1] || "idle";

export const NEW = ["pending", "assigned_to_manager", "confirmed", "processing"];
export const DESIGNING = ["designer_accepted", "design_in_progress", "design_rejected", "design_rejected_by_customer"];
export const MAKING = ["in_production", "production_milestone"];
export const MOVING = ["ready_for_pickup", "picked_up", "in_transit", "out_for_delivery"];
export const CLOSED = ["delivered", "cancelled", "returned"];

export const isCustom = (order) => order.orderType === "custom" || Boolean(order.items?.some((item) => item.designId && !item.productId));

const CUSTOM_STAGES = [
  ["Ordered", [...NEW, "assigned_to_designer"]],
  ["Design", DESIGNING],
  ["Approval", ["design_pending_customer_approval", "design_approved_by_customer", "design_ready"]],
  ["Making", ["design_approved", ...MAKING, "production_completed"]],
  ["On the way", MOVING],
  ["Delivered", ["delivered"]],
];
const SHOP_STAGES = [["Ordered", NEW], ["On the way", MOVING], ["Delivered", ["delivered"]]];

/** How far through its stage the order is, from 0 to 100. */
const within = (order) => {
  const { status } = order;
  if (DESIGNING.includes(status)) return status === "design_in_progress" ? order.designProgress || 0 : 0;
  if (MAKING.includes(status)) return order.progressPercentage || 0;
  if (MOVING.includes(status)) return MOVING.indexOf(status) * 30;
  return { design_approved_by_customer: 35, design_ready: 65, production_completed: 100, assigned_to_designer: 50 }[status] || 0;
};

/** The stages of an order, each done, current or still to come. */
export const stagesOf = (order) => {
  const stages = isCustom(order) ? CUSTOM_STAGES : SHOP_STAGES;
  const at = stages.findIndex(([, statuses]) => statuses.includes(order.status));
  // Cancelled orders have no stage of their own: show how far they got
  const reached = at >= 0 ? at : 0;
  const stopped = at < 0 && ["cancelled", "returned"].includes(order.status);
  return stages.map(([label], i) => {
    const isLast = i === stages.length - 1;
    const state = stopped && i === reached ? "stopped" : i < reached || (i === reached && isLast) ? "done" : i === reached ? "now" : "todo";
    return { label, state, sewn: state === "done" ? 100 : state === "now" ? within(order) : 0 };
  });
};

export const itemName = (item) => item.productId?.name || item.designId?.name || (item.designId ? "Custom design" : "Item no longer in the shop");
export const itemImage = (item) => item.productId?.images?.[0] || item.designId?.previewImage || "";

/** Statuses in which an order waits for this role to do something. */
export const TURN = {
  designer: ["assigned_to_designer", ...DESIGNING, "design_approved_by_customer", "design_approved", ...MAKING],
  manager: [...NEW, "design_ready", "design_approved", "production_completed"],
  delivery: MOVING,
};

/** Stages a designer can report while a piece is being made. */
export const MILESTONES = [
  ["design_review", "Design reviewed"], ["fabric_selection", "Cloth selected"], ["cutting", "Cut"], ["stitching", "Stitched"], ["embroidery", "Embroidered or printed"],
  ["finishing", "Finished"], ["quality_check", "Checked"], ["packaging", "Packed"], ["ready_for_pickup", "Ready for pickup"],
];
export const milestoneText = (key) => MILESTONES.find(([known]) => known === key)?.[1] || key;
