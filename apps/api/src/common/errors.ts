import { type ArgumentsHost, Catch, type ExceptionFilter, HttpStatus } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { ZodError } from "zod";

/** Every failure carries a stable code so clients can branch without parsing prose. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = HttpStatus.BAD_REQUEST,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }

  static notFound(what: string): ApiError {
    return new ApiError("not_found", `${what} not found`, HttpStatus.NOT_FOUND);
  }

  static unauthorized(message = "Sign in to continue"): ApiError {
    return new ApiError("unauthorized", message, HttpStatus.UNAUTHORIZED);
  }

  static forbidden(message = "You cannot do that"): ApiError {
    return new ApiError("forbidden", message, HttpStatus.FORBIDDEN);
  }

  static conflict(code: string, message: string): ApiError {
    return new ApiError(code, message, HttpStatus.CONFLICT);
  }

  static validation(details: Record<string, unknown>, message = "Check the fields"): ApiError {
    return new ApiError("validation_error", message, HttpStatus.BAD_REQUEST, details);
  }

  static rateLimited(retryAfter: number): ApiError {
    return new ApiError(
      "rate_limited",
      "Too many requests. Try again shortly.",
      HttpStatus.TOO_MANY_REQUESTS,
      {
        retryAfter,
      },
    );
  }

  static fromZod(error: ZodError): ApiError {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path.join(".") || "_"] = issue.message;
    return ApiError.validation(fields);
  }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();

    if (exception instanceof ApiError) {
      const retryAfter = exception.details?.retryAfter;
      reply.status(exception.status).header("content-type", "application/json; charset=utf-8");
      if (typeof retryAfter === "number") reply.header("retry-after", String(retryAfter));
      reply.send({
        code: exception.code,
        message: exception.message,
        details: exception.details,
      });
      return;
    }

    if (exception instanceof ZodError) {
      const error = ApiError.fromZod(exception);
      reply
        .status(error.status)
        .send({ code: error.code, message: error.message, details: error.details });
      return;
    }

    const prismaCode =
      typeof exception === "object" && exception !== null && "code" in exception
        ? String((exception as { code: unknown }).code)
        : "";
    if (prismaCode === "P2023" || prismaCode === "P2025") {
      const error = ApiError.notFound("Resource");
      reply.status(error.status).send({ code: error.code, message: error.message });
      return;
    }

    const status =
      typeof exception === "object" && exception !== null && "status" in exception
        ? Number((exception as { status: unknown }).status)
        : 500;
    const message =
      status >= 500
        ? "Something broke on our side. We are on it."
        : ((exception as Error)?.message ?? "Request failed");

    reply
      .status(Number.isFinite(status) && status >= 400 ? status : 500)
      .send({ code: status >= 500 ? "internal_error" : "request_error", message });
  }
}
