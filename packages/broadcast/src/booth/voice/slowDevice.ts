/** Remembers that this device could not keep up, so every game does not begin by finding out. */
// The first key was also set on devices that were only slow while the stadium loaded.
const KEY = "broadcastStudioVoicesTooSlow2";

export const rememberSlowDevice = (): void => {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // Without storage the next game simply tries again.
  }
};

export const isSlowDevice = (): boolean => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

/** Removing the voices and downloading them again is how a viewer asks for another try. */
export const forgetSlowDevice = (): void => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
};
