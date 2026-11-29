const KEY = 'fc:sound';

/** The device's storage, or null where the webview blocks it. Reaching for it can itself throw. */
export function deviceStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Sound is off until the player has turned it on, on this device. */
export function readSound(storage: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return storage?.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

/** Remembers the choice where it can. Where it cannot, the choice lasts for the session. */
export function writeSound(storage: Pick<Storage, 'setItem'> | null, on: boolean): void {
  try {
    storage?.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Nothing to do: the toggle still works until the page is closed.
  }
}
