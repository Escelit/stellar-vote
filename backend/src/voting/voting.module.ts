import { Module } from "@nestjs/common";
import { VotingService } from "./voting.service";
import { VotingController } from "./voting.controller";
import { UsersModule } from "../users/users.module";
import { StellarModule } from "../stellar/stellar.module";

@Module({
  imports: [UsersModule, StellarModule],
  providers: [VotingService],
  controllers: [VotingController],
})
export class VotingModule {}
