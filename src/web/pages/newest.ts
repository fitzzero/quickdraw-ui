/** Keeps what was said about each name last. Of more than fifty, the oldest ones go. */
export function newNewest<T>(): (name: string, said?: T) => T | undefined {
  const all = new Map<string, T>();
  return (name, said) => {
    if (said !== undefined) {
      all.delete(name);
      all.set(name, said);
      const [oldest = ""] = all.size > 50 ? all.keys() : [];
      all.delete(oldest);
    }
    return all.get(name);
  };
}
