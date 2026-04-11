import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { UsersService } from "../users/users.service";
import { StellarService } from "../stellar/stellar.service";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly stellarService: StellarService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.usersService.findByUsername(dto.username);
    if (existing) {
      throw new ConflictException("Username already exists");
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const { publicKey, secretKey } = this.stellarService.generateKeypair();
    const encryptedPrivateKey =
      this.stellarService.encryptPrivateKey(secretKey);

    const user = await this.usersService.create(
      dto.username,
      passwordHash,
      publicKey,
      encryptedPrivateKey,
    );

    const accessToken = this.jwtService.sign({
      sub: user.id,
      publicKey: user.publicKey,
    });

    return { publicKey: user.publicKey, accessToken };
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByUsername(dto.username);
    if (!user) {
      throw new UnauthorizedException("Invalid credentials");
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException("Invalid credentials");
    }

    const accessToken = this.jwtService.sign({
      sub: user.id,
      publicKey: user.publicKey,
    });

    return { accessToken };
  }

  async getProfile(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException("User not found");
    }
    return { id: user.id, username: user.username, publicKey: user.publicKey };
  }
}
