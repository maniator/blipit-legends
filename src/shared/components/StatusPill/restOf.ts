const SPENT_BELOW = 0.25;

/** How a pitcher's rest reads on screen, from 1 (fully rested) down to 0. */
export const restOf = (rest: number, freshFrom = 0.7): "fresh" | "tired" | "spent" => {
  if (rest >= freshFrom) return "fresh";
  return rest >= SPENT_BELOW ? "tired" : "spent";
};
