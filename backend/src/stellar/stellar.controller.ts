import { Controller, Get, Post, Param, Body } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { StellarService } from "./stellar.service";

@ApiTags("stellar")
@Controller("stellar")
export class StellarController {
  constructor(private readonly stellarService: StellarService) {}

  @Get("account/:publicKey")
  getAccount(@Param("publicKey") publicKey: string) {
    return this.stellarService.getAccount(publicKey);
  }

  @Get("transaction/:txHash")
  getTransaction(@Param("txHash") txHash: string) {
    return this.stellarService.getTransaction(txHash);
  }

  @Get("network-status")
  getNetworkStatus() {
    return this.stellarService.getNetworkStatus();
  }

  @Post("fund-testnet")
  fundTestnet(@Body("publicKey") publicKey: string) {
    return this.stellarService.fundTestnet(publicKey);
  }
}
