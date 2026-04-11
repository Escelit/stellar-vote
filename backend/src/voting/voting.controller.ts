import {
  Controller,
  Post,
  Body,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { VotingService } from "./voting.service";
import { CreateElectionDto } from "./dto/create-election.dto";
import { CastVoteDto } from "./dto/cast-vote.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

@ApiTags("voting")
@Controller("voting")
export class VotingController {
  constructor(private readonly votingService: VotingService) {}

  @ApiBearerAuth()
  @ApiOperation({
    summary: "Create election",
    description:
      "⚠️ CUSTODIAL: The backend signs this transaction using your encrypted private key stored server-side. Non-custodial signing is a planned roadmap item.",
  })
  @UseGuards(JwtAuthGuard)
  @Post("elections")
  createElection(@Body() dto: CreateElectionDto, @Request() req: any) {
    return this.votingService.createElection(req.user.userId, dto);
  }

  @ApiBearerAuth()
  @ApiOperation({
    summary: "Cast vote",
    description:
      "⚠️ CUSTODIAL: The backend signs this transaction using your encrypted private key stored server-side. Non-custodial signing is a planned roadmap item.",
  })
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("cast")
  castVote(@Body() dto: CastVoteDto, @Request() req: any) {
    return this.votingService.castVote(req.user.userId, dto);
  }
}
