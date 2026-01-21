import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const TENANT_ID = '0f5a3b7b-4e32-4fa8-8f9e-3b0b2d15a6ce';
const TENANT_CODE = 'choyxona_main';
const VENUE_ID = '5c7c3f94-3c55-4dc5-9b8f-7d4d6b46e7b1';
const NODE_ID = '9c3e6a4b-1baf-4f1b-8e7e-546b7b66a2f8';
const ROOM_ONE_ID = 'c8d1f83a-0dd0-4c22-8a8c-4a0e4a5d1b2e';
const ROOM_TWO_ID = '7b7c2d44-2a8a-4b5a-9f6a-1c3efb2f0a93';
const ROOM_ONE_PUBLIC_CODE = 'R-8F3K2Q';
const ROOM_TWO_PUBLIC_CODE = 'R-4D7H9Q';

const DEFAULT_MENU_CATEGORIES = [
  'Choylar',
  'Sovuq ichimliklar',
  'Issiq taomlar',
  'Salatlar',
  'Somsa / pishiriqlar',
  'Shirinliklar',
  "Qo'shimchalar",
  "Ziyofat to'plamlari",
  'Boshqalar',
];

const ORDER_IDS = [
  'c01fae59-8c4a-4db2-a32c-6c5c6f3a5c9a',
  '8a9dd1f1-1d5a-4b8b-8e26-3f8e8e6e5d44',
  '2a5c9b0a-5a9f-4f6e-9d2a-7f4a2a4a6f3c',
];

const now = new Date();

const main = async () => {
  await prisma.tenant.upsert({
    where: { id: TENANT_ID },
    update: { name: 'Choyxona Main', code: TENANT_CODE },
    create: { id: TENANT_ID, name: 'Choyxona Main', code: TENANT_CODE },
  });

  const tenantCount = await prisma.tenant.count();
  if (tenantCount === 1) {
    await prisma.tenant.updateMany({
      where: { code: null },
      data: { code: TENANT_CODE },
    });
  }

  await prisma.venue.upsert({
    where: { id: VENUE_ID },
    update: { name: 'Main Venue', tenantId: TENANT_ID },
    create: { id: VENUE_ID, tenantId: TENANT_ID, name: 'Main Venue' },
  });

  await prisma.node.upsert({
    where: { id: NODE_ID },
    update: { venueId: VENUE_ID, name: 'Main Node', lastSeenAt: now },
    create: { id: NODE_ID, venueId: VENUE_ID, name: 'Main Node', lastSeenAt: now },
  });

  await prisma.room.upsert({
    where: { id: ROOM_ONE_ID },
    update: {
      venueId: VENUE_ID,
      name: 'Room 1',
      publicCode: ROOM_ONE_PUBLIC_CODE,
    },
    create: {
      id: ROOM_ONE_ID,
      venueId: VENUE_ID,
      name: 'Room 1',
      publicCode: ROOM_ONE_PUBLIC_CODE,
    },
  });

  await prisma.room.upsert({
    where: { id: ROOM_TWO_ID },
    update: {
      venueId: VENUE_ID,
      name: 'Room 2',
      publicCode: ROOM_TWO_PUBLIC_CODE,
    },
    create: {
      id: ROOM_TWO_ID,
      venueId: VENUE_ID,
      name: 'Room 2',
      publicCode: ROOM_TWO_PUBLIC_CODE,
    },
  });

  const venues = await prisma.venue.findMany({
    select: { id: true },
  });
  for (const venue of venues) {
    const existing = await prisma.menuCategory.findMany({
      where: { venueId: venue.id },
      select: { name: true },
    });
    const existingNames = new Set(
      existing.map((category) => category.name.trim().toLowerCase())
    );
    for (let index = 0; index < DEFAULT_MENU_CATEGORIES.length; index += 1) {
      const name = DEFAULT_MENU_CATEGORIES[index] ?? '';
      if (!name) {
        continue;
      }
      if (existingNames.has(name.trim().toLowerCase())) {
        continue;
      }
      await prisma.menuCategory.create({
        data: {
          venueId: venue.id,
          name,
          sortOrder: index,
          isActive: true,
        },
      });
    }
  }

  await prisma.orderSnapshot.upsert({
    where: { id: ORDER_IDS[0] },
    update: {
      tenantId: TENANT_ID,
      venueId: VENUE_ID,
      nodeId: NODE_ID,
      roomId: ROOM_ONE_ID,
      items: [
        { name: 'Qora choy', qty: 2 },
        { name: 'Somsa', qty: 3 },
      ],
      totalPrice: 98000,
      completedAt: new Date(now.getTime() - 8 * 60 * 1000),
    },
    create: {
      id: ORDER_IDS[0],
      tenantId: TENANT_ID,
      venueId: VENUE_ID,
      nodeId: NODE_ID,
      roomId: ROOM_ONE_ID,
      items: [
        { name: 'Qora choy', qty: 2 },
        { name: 'Somsa', qty: 3 },
      ],
      totalPrice: 98000,
      completedAt: new Date(now.getTime() - 8 * 60 * 1000),
      createdAt: new Date(now.getTime() - 12 * 60 * 1000),
    },
  });

  await prisma.orderSnapshot.upsert({
    where: { id: ORDER_IDS[1] },
    update: {
      tenantId: TENANT_ID,
      venueId: VENUE_ID,
      nodeId: NODE_ID,
      roomId: ROOM_TWO_ID,
      items: [
        { name: 'Lagman', qty: 1 },
        { name: "Ko'k choy", qty: 1 },
      ],
      totalPrice: 124000,
      completedAt: new Date(now.getTime() - 18 * 60 * 1000),
    },
    create: {
      id: ORDER_IDS[1],
      tenantId: TENANT_ID,
      venueId: VENUE_ID,
      nodeId: NODE_ID,
      roomId: ROOM_TWO_ID,
      items: [
        { name: 'Lagman', qty: 1 },
        { name: "Ko'k choy", qty: 1 },
      ],
      totalPrice: 124000,
      completedAt: new Date(now.getTime() - 18 * 60 * 1000),
      createdAt: new Date(now.getTime() - 28 * 60 * 1000),
    },
  });

  await prisma.orderSnapshot.upsert({
    where: { id: ORDER_IDS[2] },
    update: {
      tenantId: TENANT_ID,
      venueId: VENUE_ID,
      nodeId: NODE_ID,
      roomId: ROOM_ONE_ID,
      items: [
        { name: 'Manti', qty: 2 },
        { name: 'Salat', qty: 1 },
      ],
      totalPrice: 156000,
      completedAt: new Date(now.getTime() - 32 * 60 * 1000),
    },
    create: {
      id: ORDER_IDS[2],
      tenantId: TENANT_ID,
      venueId: VENUE_ID,
      nodeId: NODE_ID,
      roomId: ROOM_ONE_ID,
      items: [
        { name: 'Manti', qty: 2 },
        { name: 'Salat', qty: 1 },
      ],
      totalPrice: 156000,
      completedAt: new Date(now.getTime() - 32 * 60 * 1000),
      createdAt: new Date(now.getTime() - 46 * 60 * 1000),
    },
  });
};

main()
  .catch(async (error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
