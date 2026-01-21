import { randomInt } from 'crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const generatePublicCode = () => {
  let code = 'R-';
  for (let i = 0; i < 6; i += 1) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
};

const main = async () => {
  const rooms = await prisma.room.findMany({
    select: { id: true, name: true, publicCode: true },
  });
  const existing = new Set(
    rooms
      .map((room) => room.publicCode)
      .filter((code): code is string => Boolean(code))
  );

  let updated = 0;

  for (const room of rooms) {
    if (room.publicCode) {
      continue;
    }
    let nextCode = '';
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = generatePublicCode();
      if (!existing.has(candidate)) {
        nextCode = candidate;
        break;
      }
    }
    if (!nextCode) {
      throw new Error(`Failed to generate unique publicCode for room ${room.id}`);
    }
    await prisma.room.update({
      where: { id: room.id },
      data: { publicCode: nextCode },
    });
    existing.add(nextCode);
    updated += 1;
    console.log(`Room ${room.id} -> ${nextCode}`);
  }

  console.log(`Backfill complete. Updated ${updated} rooms.`);
};

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
