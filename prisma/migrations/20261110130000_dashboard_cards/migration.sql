-- AlterTable
ALTER TABLE "Membership" ADD COLUMN     "dashboardCards" TEXT[] DEFAULT ARRAY['divisao', 'moradia']::TEXT[];
