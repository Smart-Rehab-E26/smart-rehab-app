type Listener = () => void;

const listeners = new Set<Listener>();

/** Screens subscribe to this to re-query after the app writes to the database. */
export function onDataChanged(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyDataChanged() {
  listeners.forEach((listener) => listener());
}
