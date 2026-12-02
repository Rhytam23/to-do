import type { ErrorCode } from "@/lib/errors";

/** Every error response from the API has this shape. */
export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    fields?: Record<string, string>;
  };
}
