import * as React from "react";

import { allParts, type CareerParts, type GamePart } from "@feat/careerStats/utils/gameChoices";
import { useLocation, useSearchParams } from "react-router";

const PARAM = "games";

/**
 * Which games the page shows numbers of. It stands in the address, so that Back and a reload keep
 * it. Something that isn't there, such as a season of another team, counts as the default.
 */
export function useGameChoice(parts: CareerParts, defaultKey: string) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const key = params.get(PARAM) ?? defaultKey;
  const all = React.useMemo(() => allParts(parts), [parts]);
  const chosen: GamePart =
    all.find((part) => part.key === key) ??
    all.find((part) => part.key === defaultKey) ??
    parts.all;

  const choose = (newKey: string) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (newKey === defaultKey) next.delete(PARAM);
        else next.set(PARAM, newKey);
        return next;
      },
      { replace: true, state },
    );
  return { chosen, choose };
}
