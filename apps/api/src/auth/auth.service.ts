import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcryptjs';
import { PrismaService } from '../prisma.service';
import { LoginDto } from './login.dto';
@Injectable()
export class AuthService {
 constructor(private prisma: PrismaService, private jwt: JwtService, private config: ConfigService) {}
 async login(dto: LoginDto) {
  const mess = await this.prisma.mess.findFirst({ where: { slug: dto.messSlug, isActive: true }, select: { id: true } });
  if (!mess) throw new UnauthorizedException('Invalid login details');
  const user = await this.prisma.user.findFirst({ where: { messId: mess.id, email: dto.email.toLowerCase(), isActive: true } });
  if (!user?.passwordHash || !(await compare(dto.password, user.passwordHash))) throw new UnauthorizedException('Invalid login details');
  const accessToken = await this.jwt.signAsync({ userId: user.id, messId: user.messId, role: user.role });
  return { accessToken, tokenType: 'Bearer', expiresIn: this.config.get<string>('JWT_EXPIRES_IN', '12h'), user: { id: user.id, name: user.name, role: user.role, messId: user.messId } };
 }
}
