export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

/** An error that is safe to show to the client. Anything else becomes INTERNAL_ERROR. */
export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly fields?: Record<string, string>;

  constructor(status: number, code: ErrorCode, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const errors = {
  badRequest: (message: string) => new AppError(400, "BAD_REQUEST", message),
  validation: (message: string, fields?: Record<string, string>) =>
    new AppError(422, "VALIDATION_ERROR", message, fields),
  unauthorized: (message = "Please sign in to continue.") =>
    new AppError(401, "UNAUTHORIZED", message),
  notFound: (what = "Item") => new AppError(404, "NOT_FOUND", `${what} was not found.`),
  conflict: (message: string) => new AppError(409, "CONFLICT", message),
  tooMany: (message: string) => new AppError(429, "RATE_LIMITED", message),
};
