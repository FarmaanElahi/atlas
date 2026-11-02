export const BACKGROUND_REQUEST = "atlas:background:request";
export const BACKGROUND_RESPONSE = "atlas:background:response";

export interface BackgroundRequest {
  type: typeof BACKGROUND_REQUEST;
  action: string;
  payload?: unknown;
}

export type BackgroundResponse =
  | {
      type: typeof BACKGROUND_RESPONSE;
      ok: true;
      value: unknown;
    }
  | {
      type: typeof BACKGROUND_RESPONSE;
      ok: false;
      error: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isBackgroundRequest(value: unknown): value is BackgroundRequest {
  return isRecord(value) && value.type === BACKGROUND_REQUEST && typeof value.action === "string";
}

export function isBackgroundResponse(value: unknown): value is BackgroundResponse {
  if (!isRecord(value) || value.type !== BACKGROUND_RESPONSE || typeof value.ok !== "boolean") {
    return false;
  }

  return value.ok === true || typeof value.error === "string";
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
