import { configureStore, createAsyncThunk, createSlice, nanoid } from "@reduxjs/toolkit";
import { http } from "../services/api";
import { errorText } from "../lib/format";

// ---- Who is logged in ----

export const checkSession = createAsyncThunk("session/check", () => http.get("/api/auth/session"));

const session = createSlice({
  name: "session",
  initialState: { user: null, ready: false },
  reducers: {
    setUser: (state, { payload }) => { state.user = payload; },
    updateUser: (state, { payload }) => { Object.assign(state.user, payload); },
  },
  extraReducers: (builder) => {
    builder.addCase(checkSession.fulfilled, (state, { payload }) => { state.user = payload.user || null; state.ready = true; });
    builder.addCase(checkSession.rejected, (state) => { state.ready = true; });
  },
});
export const { setUser, updateUser } = session.actions;

// ---- The cart. The server owns it; this is the last copy we received. ----

const CART = "/api/customer/cart";
export const loadCart = createAsyncThunk("cart/load", () => http.get(CART));

/** A cart change, followed by a fresh copy (with product details filled in). */
const cartChange = (name, change) =>
  createAsyncThunk(`cart/${name}`, async (input, { rejectWithValue }) => {
    try {
      await change(input);
      return await http.get(CART);
    } catch (error) {
      return rejectWithValue(errorText(error));
    }
  });
export const addToCart = cartChange("add", (item) => http.post(CART, item));
export const setQuantity = cartChange("quantity", ({ id, quantity }) => http.put(`${CART}/${id}`, { quantity }));
export const removeItem = cartChange("remove", (id) => http.delete(`${CART}/${id}`));

const cart = createSlice({
  name: "cart",
  initialState: { items: null, error: null },
  reducers: { emptyCart: (state) => { state.items = []; } },
  extraReducers: (builder) => {
    builder.addCase(loadCart.rejected, (state, { error }) => { state.error = error.message; });
    builder.addCase(setUser, (state) => { state.items = null; });
    builder.addMatcher(
      ({ type }) => /^cart\/\w+\/fulfilled$/.test(type),
      (state, { payload }) => { state.items = payload.cart?.items || []; state.error = null; },
    );
  },
});
export const { emptyCart } = cart.actions;
export const selectCartCount = (state) => (state.cart.items || []).reduce((sum, item) => sum + item.quantity, 0);

// ---- Notifications ----

export const loadNotes = createAsyncThunk("notes/load", () => http.get("/api/notifications"));
export const readNotes = createAsyncThunk("notes/read", () => http.patch("/api/notifications/read-all"));

const notes = createSlice({
  name: "notes",
  initialState: { list: [], unread: 0 },
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(loadNotes.fulfilled, (state, { payload }) => { state.list = payload.notifications; state.unread = payload.unreadCount; });
    builder.addCase(readNotes.fulfilled, (state) => { state.unread = 0; });
    builder.addCase(setUser, (state) => { state.list = []; state.unread = 0; });
  },
});

// ---- Short messages at the corner of the screen ----

const toasts = createSlice({
  name: "toasts",
  initialState: [],
  reducers: {
    showToast: { reducer: (state, { payload }) => [...state, payload].slice(-3), prepare: (text, tone = "ok") => ({ payload: { id: nanoid(), text, tone } }) },
    hideToast: (state, { payload }) => state.filter((toast) => toast.id !== payload),
  },
});
export const { showToast, hideToast } = toasts.actions;

// ---- The tour for new customers: null when it is not running, else the stop it is at ----

const tour = createSlice({
  name: "tour",
  initialState: null,
  reducers: { startTour: () => 0, goToStop: (_state, { payload }) => payload },
  extraReducers: (builder) => { builder.addCase(setUser, () => null); },
});
export const { startTour, goToStop } = tour.actions;

export const store = configureStore({
  reducer: { session: session.reducer, cart: cart.reducer, notes: notes.reducer, toasts: toasts.reducer, tour: tour.reducer },
});
