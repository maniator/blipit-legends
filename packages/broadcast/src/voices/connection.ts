/** What the browser says about the connection. Safari, Firefox and desktop Chrome say nothing. */
export type ConnectionKind = "wifi" | "metered" | "unknown";

interface NetworkInformation extends EventTarget {
  type?: string;
  saveData?: boolean;
}

const connection = (): NetworkInformation | undefined =>
  (navigator as Navigator & { connection?: NetworkInformation }).connection;

export const connectionKind = (): ConnectionKind => {
  const now = connection();
  if (now?.type === "cellular" || now?.saveData) return "metered";
  return now?.type === "wifi" || now?.type === "ethernet" ? "wifi" : "unknown";
};

/** Whether "wait for Wi-Fi" is a promise this browser lets us keep. */
export const canTellWifi = (): boolean => {
  const type = connection()?.type;
  return type !== undefined && type !== "unknown";
};

export const watchConnection = (listener: () => void): (() => void) => {
  const source = connection();
  source?.addEventListener?.("change", listener);
  return () => source?.removeEventListener?.("change", listener);
};
