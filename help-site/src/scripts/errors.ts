/** Tells us about errors on the help pages, the way the game does (`docs/analytics.md`). */
import { setOpenRoute } from "@shared/utils/analytics";
import { reportErrors } from "@shared/utils/reportErrors";

// Help pages have fixed addresses, so there is no id in them.
setOpenRoute(window.location.pathname);
reportErrors();
