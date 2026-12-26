// Remembers, in this browser, how far a customer has come in the tutorial, so that a closed tab or a lost
// connection does not end it. Nothing is kept once they finish or close it.
const KEY = "designden_tutorial";

/** Keep the customer's place. A new customer starts at 0: offered, not begun. */
export const keepPlace = (id, at) => { try { localStorage.setItem(KEY, JSON.stringify({ id, at })); } catch { /* then it is only in the menu and Help */ } };
/** The stop this customer had reached, or null if there is nothing to go on with. */
export const placeOf = (id) => {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY));
    return kept?.id === id && Number.isInteger(kept.at) ? kept.at : null;
  } catch { return null; }
};
export const forgetPlace = () => { try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } };
