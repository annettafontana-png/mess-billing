import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { CollectionMethod, Prisma } from '@prisma/client';
import { RegisterMessDto } from './register-mess.dto';
import { UpdatePaymentSetupDto } from './update-payment-setup.dto';
import { PrismaService } from '../prisma.service';
import { LoginDto } from './login.dto';
import { ChangePasswordDto } from './change-password.dto';
import { normalizePhone } from './phone.util';
@Injectable()
export class AuthService {
 constructor(private prisma: PrismaService, private jwt: JwtService, private config: ConfigService) {}

 async registerMess(dto: RegisterMessDto) {
  const email = dto.email.trim().toLowerCase();
  const slug = dto.messSlug.trim().toLowerCase();
  if (dto.collectionMethod === CollectionMethod.UPI_QR && !dto.upiId?.trim() && !dto.qrImageUrl?.trim()) throw new BadRequestException('Provide a UPI ID or hosted QR image URL');
  if (dto.collectionMethod === CollectionMethod.SBI_COLLECT && !dto.institutionName?.trim() && !dto.paymentInstructions?.trim()) throw new BadRequestException('Provide the educational institution name or SBI Collect instructions');
  const passwordHash = await hash(dto.password, 12);
  try {
   const mess = await this.prisma.mess.create({
    data: {
     name: dto.messName.trim(),
     slug,
     users: { create: { name: dto.ownerName.trim(), email, phone: dto.phone?.trim(), passwordHash, role: 'MESS_MANAGER' } },
     paymentSetup: { create: {
      method: dto.collectionMethod as CollectionMethod,
      upiId: dto.upiId?.trim() || null,
      qrImageUrl: dto.qrImageUrl?.trim() || null,
      institutionName: dto.institutionName?.trim() || null,
      instructions: dto.paymentInstructions?.trim() || null,
     } },
    },
    include: { users: { where: { email }, select: { id: true, name: true, email: true, role: true } }, paymentSetup: true },
   });
   return { mess: { id: mess.id, name: mess.name, slug: mess.slug }, owner: mess.users[0], paymentSetup: mess.paymentSetup };
  } catch (error) {
   if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('This mess URL or owner email is already registered');
   throw error;
  }
 }


 async updatePaymentSetup(dto: UpdatePaymentSetupDto, actor: { messId: string | null; role: string }) {
  if (!actor.messId || actor.role !== 'MESS_MANAGER') throw new ForbiddenException('Only the mess manager can update payment collection settings');
  if (dto.collectionMethod === CollectionMethod.UPI_QR && !dto.upiId?.trim() && !dto.qrImageUrl?.trim()) throw new BadRequestException('Provide a UPI ID or hosted QR image URL');
  if (dto.collectionMethod === CollectionMethod.SBI_COLLECT && !dto.institutionName?.trim() && !dto.paymentInstructions?.trim()) throw new BadRequestException('Provide the educational institution name or SBI Collect instructions');
  const existing = await this.prisma.messPaymentSetup.findUnique({ where: { messId: actor.messId } });
  if (!existing) throw new NotFoundException('Payment collection setup not found');
  return this.prisma.messPaymentSetup.update({
   where: { messId: actor.messId },
   data: {
    method: dto.collectionMethod,
    upiId: dto.upiId?.trim() || null,
    qrImageUrl: dto.qrImageUrl?.trim() || null,
    institutionName: dto.institutionName?.trim() || null,
    instructions: dto.paymentInstructions?.trim() || null,
   },
  });
 }

 async getPublicPaymentMethod(messSlug: string) {
  const mess = await this.prisma.mess.findFirst({
   where: { slug: messSlug.toLowerCase(), isActive: true },
   select: { name: true, paymentSetup: { select: { method: true, upiId: true, qrImageUrl: true, institutionName: true, instructions: true } } },
  });
  if (!mess) throw new UnauthorizedException('Mess not found');
  return { messName: mess.name, paymentSetup: mess.paymentSetup };
 }

 async login(dto: LoginDto) {
  const mess = await this.prisma.mess.findFirst({ where: { slug: dto.messSlug, isActive: true }, select: { id: true } });
  if (!mess) throw new UnauthorizedException('Invalid login details');
  const user = await this.prisma.user.findFirst({ where: { messId: mess.id, isActive: true, OR: [{ email: dto.identifier.trim().toLowerCase() }, { rollNumber: dto.identifier.trim() }] } });
  if (!user) throw new UnauthorizedException('Invalid login details');
  // A student who has not set a password yet signs in with the phone number registered with the hostel.
  let usingDefaultPassword = false;
  if (user.passwordHash) {
   if (!(await compare(dto.password, user.passwordHash))) throw new UnauthorizedException('Invalid login details');
  } else if (user.role === 'STUDENT' && normalizePhone(user.phone) && dto.password === normalizePhone(user.phone)) {
   usingDefaultPassword = true;
  } else throw new UnauthorizedException('Invalid login details');
  const mustChangePassword = usingDefaultPassword || user.mustChangePassword;
  const accessToken = await this.jwt.signAsync({ userId: user.id, messId: user.messId, role: user.role });
  return { accessToken, tokenType: 'Bearer', expiresIn: this.config.get<string>('JWT_EXPIRES_IN', '12h'), user: { id: user.id, name: user.name, role: user.role, messId: user.messId, mustChangePassword } };
 }

 async changePassword(actor: { userId: string }, dto: ChangePasswordDto) {
  const user = await this.prisma.user.findFirst({ where: { id: actor.userId, isActive: true } });
  if (!user) throw new UnauthorizedException('Account not found');
  const phone = normalizePhone(user.phone);
  let currentOk = false;
  if (user.passwordHash) currentOk = await compare(dto.currentPassword, user.passwordHash);
  else if (user.role === 'STUDENT' && phone) currentOk = dto.currentPassword === phone;
  if (!currentOk) throw new UnauthorizedException('Current password is incorrect');
  if (dto.newPassword === dto.currentPassword) throw new BadRequestException('Choose a password different from the current one');
  if (user.role === 'STUDENT' && phone && dto.newPassword === phone) throw new BadRequestException('Your phone number cannot be your password');
  await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hash(dto.newPassword, 12), mustChangePassword: false } });
  if (user.messId) await this.prisma.auditLog.create({ data: { messId: user.messId, actorId: user.id, action: 'PASSWORD_CHANGED', entityType: 'User', entityId: user.id } });
  return { changed: true };
 }
}
