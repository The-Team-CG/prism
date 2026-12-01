import { pmcmApi } from "@/lib/prism-api";

/** UAT 7.5: emails the signed-in PMCM admin today's recap so far. */
export const endOfDayRecapRepository = {
  sendNow: () => pmcmApi.endOfDayRecap.sendNow(),
};
