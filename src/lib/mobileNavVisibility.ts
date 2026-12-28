const listeners = new Set<() => void>();
let mobileNavHidden = false;

export function setMobileNavHidden(hidden: boolean): void {
  if (mobileNavHidden === hidden) return;
  mobileNavHidden = hidden;
  for (const listener of listeners) {
    listener();
  }
}

export function getMobileNavHidden(): boolean {
  return mobileNavHidden;
}

export function subscribeMobileNavHidden(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
