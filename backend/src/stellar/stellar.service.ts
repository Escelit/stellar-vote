import { Injectable, OnModuleInit, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  Keypair,
  Contract,
  Networks,
  TransactionBuilder,
  BASE_FEE,
  xdr,
  SorobanRpc,
  scValToNative,
  Keypair as StellarKeypair,
  Horizon,
} from "@stellar/stellar-sdk";
import * as crypto from "crypto";
import {
  StellarSimulationError,
  StellarSubmissionError,
} from "./stellar.errors";

@Injectable()
export class StellarService implements OnModuleInit {
  private encryptionKey: Buffer;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const keyHex = this.configService.get<string>("ENCRYPTION_KEY");
    if (!keyHex || !/^[0-9a-fA-F]{64}$/.test(keyHex)) {
      throw new Error("ENCRYPTION_KEY must be a 64-character hex string");
    }
    this.encryptionKey = Buffer.from(keyHex, "hex");
  }

  generateKeypair(): { publicKey: string; secretKey: string } {
    const keypair = Keypair.random();
    return {
      publicKey: keypair.publicKey(),
      secretKey: keypair.secret(),
    };
  }

  encryptPrivateKey(secretKey: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv("aes-256-gcm", this.encryptionKey, iv);
    const encrypted = Buffer.concat([
      cipher.update(secretKey, "utf8"),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString("hex")}:${encrypted.toString("hex")}:${authTag.toString("hex")}`;
  }

  decryptPrivateKey(stored: string): string {
    const [ivHex, encHex, tagHex] = stored.split(":");
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      this.encryptionKey,
      Buffer.from(ivHex, "hex"),
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    return (
      decipher.update(Buffer.from(encHex, "hex")).toString("utf8") +
      decipher.final("utf8")
    );
  }

  async buildAndSubmit(
    secretKey: string,
    contractFn: string,
    args: xdr.ScVal[],
  ): Promise<{ txHash: string; returnValue?: unknown }> {
    const contractId = this.configService.get<string>("SOROBAN_CONTRACT_ID");
    const rpcUrl = this.configService.get<string>("STELLAR_RPC_URL");
    const network = this.configService.get<string>(
      "STELLAR_NETWORK",
      "testnet",
    );

    const networkPassphrase =
      network === "public" ? Networks.PUBLIC : Networks.TESTNET;

    const keypair = StellarKeypair.fromSecret(secretKey);
    const server = new SorobanRpc.Server(rpcUrl);

    const account = await server.getAccount(keypair.publicKey());
    const contract = new Contract(contractId);

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase,
    })
      .addOperation(contract.call(contractFn, ...args))
      .setTimeout(30)
      .build();

    const simResult = await server.simulateTransaction(tx);

    if (SorobanRpc.Api.isSimulationError(simResult)) {
      throw new StellarSimulationError(simResult.error);
    }

    let returnValue: unknown;
    if (simResult.result?.retval) {
      returnValue = scValToNative(simResult.result.retval);
    }

    const assembledTx = SorobanRpc.assembleTransaction(tx, simResult).build();
    assembledTx.sign(keypair);

    const submitResult = await server.sendTransaction(assembledTx);

    if (submitResult.status === "ERROR") {
      throw new StellarSubmissionError(
        submitResult.errorResult?.toXDR("base64") ?? "Unknown error",
      );
    }

    return { txHash: submitResult.hash, returnValue };
  }

  async getAccount(publicKey: string) {
    const horizonUrl = this.configService.get<string>("STELLAR_HORIZON_URL");
    const server = new Horizon.Server(horizonUrl);
    try {
      const account = await server.loadAccount(publicKey);
      const xlmBalance = account.balances.find(
        (b: any) => b.asset_type === "native",
      );
      return {
        publicKey,
        sequence: account.sequence,
        xlmBalance: xlmBalance?.balance ?? "0",
      };
    } catch {
      throw new NotFoundException(`Account ${publicKey} not found on network`);
    }
  }

  async getTransaction(txHash: string) {
    const horizonUrl = this.configService.get<string>("STELLAR_HORIZON_URL");
    const server = new Horizon.Server(horizonUrl);
    try {
      return await server.transactions().transaction(txHash).call();
    } catch {
      throw new NotFoundException(`Transaction ${txHash} not found`);
    }
  }

  async getNetworkStatus() {
    const rpcUrl = this.configService.get<string>("STELLAR_RPC_URL");
    const server = new SorobanRpc.Server(rpcUrl);
    const latestLedger = await server.getLatestLedger();
    const network = this.configService.get<string>(
      "STELLAR_NETWORK",
      "testnet",
    );
    const networkPassphrase =
      network === "public" ? Networks.PUBLIC : Networks.TESTNET;
    return {
      networkPassphrase,
      latestLedger: latestLedger.sequence,
    };
  }

  async fundTestnet(publicKey: string) {
    const response = await fetch(
      `https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`,
    );
    if (!response.ok) {
      throw new StellarSubmissionError("Friendbot funding failed");
    }
    return response.json();
  }
}
