import { Controller, Post, Body } from '@nestjs/common';
import { AuthService } from './auth.service';

import { IsOptional, Matches, IsEmail, IsEnum, Length } from 'class-validator'
import { UserRole } from '@prisma/client'
class LoginDto {
 @IsOptional() @Matches(/^\d{6}$/) otp?:string
 @IsEmail() email!:string
 @Length(1,72) password!:string
}
class RegisterDto {
 @IsEmail() email!:string
 @Length(12,72) password!:string
 @Length(1,120) name!:string
 @IsEnum(UserRole) role!:UserRole
}
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  async register(@Body() body: RegisterDto) {
    const user = await this.authService.register(
      body.email,
      body.password,
      body.name,
      body.role,
    );
    return {id:user.id,name:user.name,role:user.role};
  }

  @Post('login')
  async login(@Body() body: LoginDto) {
    const user = await this.authService.validateUser(
      body.email,
      body.password,body.otp,
    );
    return this.authService.login(user);
  }
}
