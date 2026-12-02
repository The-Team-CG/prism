import { clearEventSession } from "@/app/lib/session";
import { eventApi } from "@/lib/prism-api";

export const confirmEventEmailChange = (token: string) => eventApi.auth.confirmEmailChange(token);

export const forgetEventSession = () => clearEventSession();
