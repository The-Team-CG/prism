export const PRISM_UNAVAILABLE_MESSAGE = "P.R.I.S.M couldn't finish that. Try again in a moment.";
export const PRISM_UNREACHABLE_MESSAGE = "Can't reach P.R.I.S.M right now. Check your connection and try again.";
export const SESSION_ENDED_MESSAGE = "Your session has ended. Sign in again to continue.";

const RUNTIME_ERRORS = new Set(["TypeError", "RangeError", "ReferenceError", "SyntaxError", "EvalError", "URIError", "AggregateError", "ZodError", "AbortError", "TimeoutError"]);
const NETWORK_FAILURE = /failed to fetch|networkerror|load failed|network request failed/i;
const GENERIC_API_FAILURE = /^(?:P\.R\.I\.S\.M API request failed.*|Unauthorized|Forbidden|Not Found|Bad Request|Conflict|Too Many Requests|Internal Server Error)\.?$/i;

type ContractIssue = { path?: unknown; message?: unknown };

function fieldLabel(path: string) {
  const name = path.split(".").filter((part) => !/^\d+$/.test(part)).pop() ?? path;
  const words = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function contractText(error: Error & { route?: unknown; issues?: unknown }, fallback: string) {
  if (typeof error.route === "string") return PRISM_UNAVAILABLE_MESSAGE;
  const first = Array.isArray(error.issues) ? (error.issues[0] as ContractIssue | undefined) : undefined;
  if (!first || typeof first.message !== "string" || !first.message.trim()) return fallback;
  const path = typeof first.path === "string" ? first.path : "";
  return path && path !== "(root)" ? `${fieldLabel(path)}: ${first.message}` : first.message;
}

function statusText(status: number, message: string, fallback: string) {
  if (status >= 500) return PRISM_UNAVAILABLE_MESSAGE;
  const specific = message.trim() && !GENERIC_API_FAILURE.test(message.trim()) ? message.trim() : "";
  if (specific) return specific;
  if (status === 401) return SESSION_ENDED_MESSAGE;
  if (status === 403) return "You don't have access to this.";
  if (status === 404) return "This item no longer exists. Refresh the page to see the latest.";
  if (status === 429) return "Too many tries. Wait a minute, then try again.";
  return fallback;
}

function isCodeFault(error: Error) {
  return RUNTIME_ERRORS.has(error.name) || (typeof DOMException !== "undefined" && error instanceof DOMException);
}

export function errorText(error: unknown, fallback: string): string {
  if (typeof error === "string") return error.trim() || fallback;
  if (!(error instanceof Error)) return fallback;
  if (NETWORK_FAILURE.test(error.message)) return PRISM_UNREACHABLE_MESSAGE;
  if (isCodeFault(error)) return fallback;
  if (error.name === "PrismContractError") return contractText(error, fallback);
  const status = (error as { status?: unknown }).status;
  if (typeof status === "number") return statusText(status, error.message, fallback);
  return error.message.trim() || fallback;
}
