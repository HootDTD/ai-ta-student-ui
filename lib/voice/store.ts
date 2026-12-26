export type Store<T> = { read: () => T; subscribe: (listener: () => void) => () => void };

export const createStore = <T extends object>(initial: T): Store<T> & { write: (next: T) => void } => {
  const listeners = new Set<() => void>();
  let value = initial;
  return {
    read: () => value,
    write: (next) => {
      if (Object.entries(next).every(([key, field]) => Reflect.get(value, key) === field)) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};
