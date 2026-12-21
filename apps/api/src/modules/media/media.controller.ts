import { type MediaAsset as MediaDto, mediaInitSchema } from "@lume/shared";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { AuthGuard, CurrentUser } from "../../common/auth.guard";
import { RateLimit, RateLimitGuard } from "../../common/rate-limit.guard";
import { parseBody } from "../../common/zod";
import type { AccessClaims } from "../auth/tokens.service";
import type { UploadSession } from "./media.service";
import { MediaService } from "./media.service";

@Controller("v1/media")
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post("uploads")
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ scope: "upload:init", limit: 60, windowSeconds: 3600 })
  init(@Body() body: unknown, @CurrentUser() user: AccessClaims): Promise<UploadSession> {
    return this.media.init(user.sub, parseBody(mediaInitSchema, body));
  }

  @Get("uploads/:id")
  @UseGuards(AuthGuard)
  status(@Param("id") id: string, @CurrentUser() user: AccessClaims) {
    return this.media.uploadStatus(user.sub, id);
  }

  @Put("uploads/:id/parts/:part")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  putPart(
    @Param("id") id: string,
    @Param("part", ParseIntPipe) part: number,
    @Body() body: Buffer,
    @CurrentUser() user: AccessClaims,
  ) {
    if (!Buffer.isBuffer(body)) throw new Error("expected a binary body");
    return this.media.putPart(user.sub, id, part, body);
  }

  @Post("uploads/:id/complete")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  complete(
    @Param("id") id: string,
    @Body() body: { parts?: Array<{ partNumber: number; etag: string }> },
    @CurrentUser() user: AccessClaims,
  ): Promise<MediaDto> {
    return this.media.complete(user.sub, id, body?.parts);
  }

  @Delete("uploads/:id")
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async abort(@Param("id") id: string, @CurrentUser() user: AccessClaims): Promise<void> {
    await this.media.abort(user.sub, id);
  }

  @Get(":id")
  get(@Param("id") id: string): Promise<MediaDto> {
    return this.media.get(id);
  }

  @Get(":id/poster")
  async poster(@Param("id") id: string, @Res() reply: FastifyReply): Promise<void> {
    const url = await this.media.posterUrl(id);
    await reply.redirect(url, 302);
  }

  @Get(":id/master.m3u8")
  async master(@Param("id") id: string, @Res() reply: FastifyReply): Promise<void> {
    const url = await this.media.masterUrl(id);
    await reply.redirect(url, 302);
  }
}
