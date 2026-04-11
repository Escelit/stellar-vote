import {
  Injectable,
  NotFoundException,
  ConflictException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { UsersService } from "../users/users.service";
import { StellarService } from "../stellar/stellar.service";
import { CreateElectionDto } from "./dto/create-election.dto";
import { CastVoteDto } from "./dto/cast-vote.dto";
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { StellarSimulationError } from "../stellar/stellar.errors";

@Injectable()
export class VotingService {
  constructor(
    private readonly usersService: UsersService,
    private readonly stellarService: StellarService,
  ) {}

  async createElection(userId: string, dto: CreateElectionDto) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException("User not found");

    const secretKey = this.stellarService.decryptPrivateKey(
      user.encryptedPrivateKey,
    );

    const args: xdr.ScVal[] = [
      nativeToScVal(user.publicKey, { type: "address" }),
      nativeToScVal(dto.title, { type: "string" }),
      nativeToScVal(
        dto.candidates.map((c) => nativeToScVal(c, { type: "string" })),
        { type: "vec" },
      ),
    ];

    const { txHash, returnValue } = await this.stellarService.buildAndSubmit(
      secretKey,
      "create_election",
      args,
    );

    return { electionId: returnValue as number, txHash };
  }

  async castVote(userId: string, dto: CastVoteDto) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException("User not found");

    const secretKey = this.stellarService.decryptPrivateKey(
      user.encryptedPrivateKey,
    );

    const args: xdr.ScVal[] = [
      nativeToScVal(user.publicKey, { type: "address" }),
      nativeToScVal(dto.electionId, { type: "u32" }),
      nativeToScVal(dto.candidateIndex, { type: "u32" }),
    ];

    try {
      const { txHash } = await this.stellarService.buildAndSubmit(
        secretKey,
        "cast_vote",
        args,
      );
      return { txHash };
    } catch (err) {
      // Map contract errors to HTTP status codes
      const msg: string = err?.message ?? "";
      if (msg.includes("DuplicateVote")) {
        throw new ConflictException("You have already voted in this election");
      }
      if (msg.includes("ElectionClosed")) {
        throw new UnprocessableEntityException("Election is closed");
      }
      throw err;
    }
  }
}
