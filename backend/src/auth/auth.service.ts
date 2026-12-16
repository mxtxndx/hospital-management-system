import { BadRequestException } from "@nestjs/common";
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
    if (
      user &&
      !user.suspended &&
      (await bcrypt.compare(password, user.passwordHash))
    ) {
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

  async changePassword(
    id: string,
    version: number,
    current: string,
    next: string,
    otp?: string,
  ) {
    const account = await this.usersService.findById(id);
    if (
      !account ||
      account.sessionVersion !== version ||
      Buffer.byteLength(next) > 72 ||
      !next.trim() ||
      current === next
    )
      throw new BadRequestException("Check password");
    const validated = await this.validateUser(
      account.email,
      current,
      otp,
    ).catch((error) => {
      if (error instanceof UnauthorizedException)
        throw new BadRequestException("Check current credentials");
      throw error;
    });
    if (validated.id !== id || validated.sessionVersion !== version)
      throw new UnauthorizedException();
    const changed = await this.usersService.rotatePassword(
      id,
      version,
      await bcrypt.hash(next, 10),
    );
    if (!changed.count) throw new UnauthorizedException();
    return { changed: true };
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
