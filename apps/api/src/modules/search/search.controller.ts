import { searchQuerySchema } from "@lume/shared";
import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { MaybeUser, OptionalAuthGuard } from "../../common/auth.guard";
import { parseBody } from "../../common/zod";
import type { AccessClaims } from "../auth/tokens.service";
import { SearchService } from "./search.service";

@Controller("v1")
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get("search")
  @UseGuards(OptionalAuthGuard)
  run(@Query() query: unknown, @MaybeUser() user: AccessClaims | null) {
    return this.search.search(parseBody(searchQuerySchema, query), user?.sub ?? null);
  }
}
