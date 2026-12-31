const KEY = "sage-arrive";
/** Left by the login for Home, and read once. The first page of a visit counts as coming in too. */
export const arrive = {
  say: () => { try { sessionStorage.setItem(KEY, "1"); } catch { /* it just starts where it ends */ } },
  take: () => { try { const y = sessionStorage.getItem(KEY) !== "0"; sessionStorage.setItem(KEY, "0"); return y; } catch { return false; } },
};
