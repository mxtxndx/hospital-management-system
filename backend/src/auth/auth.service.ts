import { TOTP, Secret } from "otpauth";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { UsersService } from "../users/users.service";
import * as bcrypt from "bcrypt";

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
  ) {}

  async validateUser(email: string, password: string, otp?: string) {
    const user = await this.usersService.findByEmail(email);
    if (user && (await bcrypt.compare(password, user.passwordHash))) {
      const keys: Record<string, string> = JSON.parse(
        process.env.HMS_TOTP_KEYS || "{}",
      );
      const key = keys[user.id];
      if (
        key ||
        (user.role === "ADMIN" && process.env.NODE_ENV === "production")
      ) {
        if (!key || !otp)
          throw new UnauthorizedException("Authenticator code required");
        const totp = new TOTP({ secret: Secret.fromBase32(key) });
        const timestamp = Date.now();
        const delta = totp.validate({ token: otp, timestamp, window: 1 });
        if (
          delta === null ||
          !(await this.usersService.consumeCode(
            user.id,
            Math.floor(timestamp / 30000) + delta,
          ))
        )
          throw new UnauthorizedException("Invalid or expired code");
      }
      const { passwordHash, otpCounter, ...result } = user;
      return result;
    }
    throw new UnauthorizedException("Invalid credentials");
  }

  async login(user: any) {
    const payload = {
      email: user.email,
      sub: user.id,
      version: user.sessionVersion,
      role: user.role,
    };
    return {
      access_token: this.jwtService.sign(payload),
      user: {
        branch: process.env.HMS_BRANCH || "local",
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  async register(email: string, password: string, name: string, role: string) {
    const hashedPassword = await bcrypt.hash(password, 10);
    return this.usersService.create({
      email,
      name,
      role,
      passwordHash: hashedPassword,
    });
  }
}
