// Values kept on this device. Without storage (private mode, no room left) they last for the visit.
export const storage = {
  read(key) {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      return null; // private mode or a damaged copy: start again
    }
  },
  write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private mode or no room left.
    }
  },
};
