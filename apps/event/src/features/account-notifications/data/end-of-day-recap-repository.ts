import { pmcmApi } from "@/lib/prism-api";

export const endOfDayRecapRepository = {
  sendNow: () => pmcmApi.endOfDayRecap.sendNow(),
};
