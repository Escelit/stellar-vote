import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { StellarModule } from "./stellar/stellar.module";
import { VotingModule } from "./voting/voting.module";
import { HealthController } from "./common/health/health.controller";

function validateConfig(config: Record<string, unknown>) {
  const encKey = config["ENCRYPTION_KEY"] as string;
  if (!encKey || !/^[0-9a-fA-F]{64}$/.test(encKey)) {
    throw new Error("ENCRYPTION_KEY must be a 64-character hex string");
  }
  return config;
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ".env",
      validate: validateConfig,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: 60000,
          limit: config.get<number>("VOTE_RATE_LIMIT_PER_MINUTE", 10),
        },
      ],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: "postgres",
        url: config.get<string>("DATABASE_URL"),
        autoLoadEntities: true,
        synchronize: config.get<string>("NODE_ENV") !== "production",
      }),
    }),
    AuthModule,
    UsersModule,
    StellarModule,
    VotingModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
