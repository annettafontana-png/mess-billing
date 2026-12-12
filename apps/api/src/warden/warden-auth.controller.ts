import { Body, Controller, Post, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcryptjs';
import { PrismaService } from '../prisma.service';
import { WardenLoginDto } from './warden.dto';

@Controller('warden')
export class WardenAuthController {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService, private readonly config: ConfigService) {}

  @Post('login')
  async login(@Body() dto: WardenLoginDto) {
    const hostel = await this.prisma.hostel.findFirst({ where: { slug: dto.hostelSlug.trim().toLowerCase(), isActive: true }, select: { id: true, name: true, slug: true } });
    if (!hostel) throw new UnauthorizedException('Invalid login details');
    const user = await this.prisma.user.findFirst({ where: { hostelId: hostel.id, role: 'WARDEN', isActive: true, email: dto.email.trim().toLowerCase() } });
    if (!user?.passwordHash || !(await compare(dto.password, user.passwordHash))) throw new UnauthorizedException('Invalid login details');
    const accessToken = await this.jwt.signAsync({ userId: user.id, messId: null, hostelId: hostel.id, role: 'WARDEN' });
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.config.get<string>('JWT_EXPIRES_IN', '12h'),
      user: { id: user.id, name: user.name, role: user.role, messId: null, hostelId: hostel.id },
      hostel,
    };
  }
}
