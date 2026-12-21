import { loginSchema, refreshSchema, registerSchema } from "@lume/shared";
import { Body, Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { FastifyRequest } from "fastify";
import { RateLimit, RateLimitGuard } from "../../common/rate-limit.guard";
import { parseBody } from "../../common/zod";
import { AuthResult, AuthService } from "./auth.service";

@Controller("v1/auth")
@UseGuards(RateLimitGuard)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("register")
  @RateLimit({ scope: "register", limit: 20, windowSeconds: 3600 })
  register(@Body() body: unknown, @Req() request: FastifyRequest): Promise<AuthResult> {
    return this.auth.register(parseBody(registerSchema, body), request.ip, request.headers["user-agent"]);
  }

  @Post("login")
  @HttpCode(200)
  @RateLimit({ scope: "login", limit: 10, windowSeconds: 60 })
  login(@Body() body: unknown, @Req() request: FastifyRequest): Promise<AuthResult> {
    return this.auth.login(parseBody(loginSchema, body), request.ip, request.headers["user-agent"]);
  }

  @Post("refresh")
  @HttpCode(200)
  @RateLimit({ scope: "refresh", limit: 60, windowSeconds: 60 })
  refresh(@Body() body: unknown, @Req() request: FastifyRequest): Promise<AuthResult> {
    const { refreshToken } = parseBody(refreshSchema, body);
    return this.auth.refresh(refreshToken, request.ip, request.headers["user-agent"]);
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Body() body: unknown): Promise<void> {
    const { refreshToken } = parseBody(refreshSchema, body);
    await this.auth.logout(refreshToken);
  }
}
