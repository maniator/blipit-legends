/** Validate untrusted portable player data without defaulting the throwing hand. */
export function validateThrowingHand(player: Record<string, unknown>, context: string): void {
  const hand = player["throwingHand"];
  if (hand !== undefined && (player["role"] !== "batter" || (hand !== "L" && hand !== "R"))) {
    throw new Error(`${context}: throwingHand must be "L" or "R" for a batter`);
  }
}
