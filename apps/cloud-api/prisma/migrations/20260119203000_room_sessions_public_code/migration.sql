-- CreateEnum
CREATE TYPE "RoomSessionStatus" AS ENUM ('ACTIVE', 'CLOSED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RoomSessionEventType" AS ENUM ('ROOM_ENTER', 'ROOM_FULL', 'ROOM_LEAVE', 'SESSION_REFRESH', 'ORDER_CREATE');

-- AlterTable
ALTER TABLE "Room" ADD COLUMN "publicCode" VARCHAR(16);

-- CreateTable
CREATE TABLE "RoomSession" (
    "id" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "deviceId" TEXT,
    "tokenId" TEXT NOT NULL,
    "status" "RoomSessionStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomSessionEvent" (
    "id" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "sessionId" UUID,
    "type" "RoomSessionEventType" NOT NULL,
    "deviceId" TEXT,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "meta" JSONB,

    CONSTRAINT "RoomSessionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Room_publicCode_key" ON "Room"("publicCode");

-- CreateIndex
CREATE UNIQUE INDEX "RoomSession_tokenId_key" ON "RoomSession"("tokenId");

-- CreateIndex
CREATE INDEX "RoomSession_roomId_status_idx" ON "RoomSession"("roomId", "status");

-- CreateIndex
CREATE INDEX "RoomSession_expiresAt_idx" ON "RoomSession"("expiresAt");

-- CreateIndex
CREATE INDEX "RoomSessionEvent_roomId_idx" ON "RoomSessionEvent"("roomId");

-- CreateIndex
CREATE INDEX "RoomSessionEvent_sessionId_idx" ON "RoomSessionEvent"("sessionId");

-- CreateIndex
CREATE INDEX "RoomSessionEvent_createdAt_idx" ON "RoomSessionEvent"("createdAt");

-- AddForeignKey
ALTER TABLE "RoomSession" ADD CONSTRAINT "RoomSession_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomSessionEvent" ADD CONSTRAINT "RoomSessionEvent_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomSessionEvent" ADD CONSTRAINT "RoomSessionEvent_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "RoomSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
