/*
 * Admin CLI for hostels and wardens (there is no public endpoint for this on purpose).
 *
 *   pnpm --filter @mess/api build
 *   pnpm --filter @mess/api manage hostel:create <hostel-slug> "<Hostel Name>"
 *   pnpm --filter @mess/api manage hostel:link-mess <hostel-slug> <mess-slug>
 *   pnpm --filter @mess/api manage warden:create <hostel-slug> <email> "<Warden Name>"
 *   pnpm --filter @mess/api manage warden:set-password <hostel-slug> <email> <password>
 *   pnpm --filter @mess/api manage hostel:list
 */
import 'reflect-metadata';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();
const [, , command, ...args] = process.argv;

async function hostelBySlug(slug: string) {
  const hostel = await prisma.hostel.findUnique({ where: { slug: slug.trim().toLowerCase() } });
  if (!hostel) throw new Error('Hostel not found: ' + slug);
  return hostel;
}

async function main() {
  switch (command) {
    case 'hostel:create': {
      const [slug, name] = args;
      if (!slug || !name) throw new Error('Usage: hostel:create <hostel-slug> "<Hostel Name>"');
      const hostel = await prisma.hostel.create({ data: { slug: slug.trim().toLowerCase(), name: name.trim(), finePolicy: { create: {} } } });
      console.log('Created hostel', hostel.slug, '(default fine: Rs 100, +Rs 100 every 10 days, due on the 15th)');
      break;
    }
    case 'hostel:link-mess': {
      const [hostelSlug, messSlug] = args;
      if (!hostelSlug || !messSlug) throw new Error('Usage: hostel:link-mess <hostel-slug> <mess-slug>');
      const hostel = await hostelBySlug(hostelSlug);
      const mess = await prisma.mess.update({ where: { slug: messSlug.trim().toLowerCase() }, data: { hostelId: hostel.id } });
      console.log('Linked mess', mess.slug, 'to hostel', hostel.slug);
      break;
    }
    case 'warden:create': {
      const [hostelSlug, email, name] = args;
      if (!hostelSlug || !email || !name) throw new Error('Usage: warden:create <hostel-slug> <email> "<Warden Name>"');
      const hostel = await hostelBySlug(hostelSlug);
      const user = await prisma.user.create({ data: { role: 'WARDEN', hostelId: hostel.id, email: email.trim().toLowerCase(), name: name.trim() } });
      console.log('Created warden', user.email, 'for', hostel.slug, '- no password yet, run warden:set-password later');
      break;
    }
    case 'warden:set-password': {
      const [hostelSlug, email, password] = args;
      if (!hostelSlug || !email || !password) throw new Error('Usage: warden:set-password <hostel-slug> <email> <password>');
      if (password.length < 8) throw new Error('Password must be at least 8 characters');
      const hostel = await hostelBySlug(hostelSlug);
      const user = await prisma.user.findFirst({ where: { hostelId: hostel.id, role: 'WARDEN', email: email.trim().toLowerCase() } });
      if (!user) throw new Error('Warden not found in this hostel');
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hash(password, 12), mustChangePassword: false } });
      console.log('Password set for', user.email);
      break;
    }
    case 'hostel:list': {
      const hostels = await prisma.hostel.findMany({ include: { messes: { select: { slug: true } }, wardens: { select: { email: true, passwordHash: true } } }, orderBy: { slug: 'asc' } });
      for (const h of hostels) {
        console.log(h.slug + ' | ' + h.name + ' | messes: ' + (h.messes.map((m) => m.slug).join(', ') || '-') + ' | wardens: ' + (h.wardens.map((w) => w.email + (w.passwordHash ? '' : ' (no password)')).join(', ') || '-'));
      }
      if (!hostels.length) console.log('No hostels yet');
      break;
    }
    default:
      console.log('Commands: hostel:create, hostel:link-mess, warden:create, warden:set-password, hostel:list');
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
