-- AlterTable
ALTER TABLE "MenuItem"
ADD COLUMN "imageKey" TEXT,
ADD COLUMN "imageUpdatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "MenuItem"
ALTER COLUMN "imageUrl" DROP NOT NULL;
