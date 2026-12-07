-- CreateEnum
CREATE TYPE "SplitType" AS ENUM ('EQUAL', 'EXACT', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "SplitGroupRole" AS ENUM ('CREATOR', 'MEMBER');

-- CreateEnum
CREATE TYPE "SplitExpenseCategory" AS ENUM ('FUEL', 'FOOD', 'LODGING', 'TOLLS', 'REPAIRS', 'OTHER');

-- CreateTable
CREATE TABLE "split_groups" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "inviteCode" TEXT NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "split_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_group_members" (
    "id" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" "SplitGroupRole" NOT NULL DEFAULT 'MEMBER',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "split_group_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_expenses" (
    "id" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "paidByUserId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "category" "SplitExpenseCategory" NOT NULL DEFAULT 'OTHER',
    "splitType" "SplitType" NOT NULL DEFAULT 'EQUAL',
    "expenseDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "split_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_expense_shares" (
    "id" UUID NOT NULL,
    "expenseId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "percentage" DOUBLE PRECISION,

    CONSTRAINT "split_expense_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_settlements" (
    "id" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "fromUserId" UUID NOT NULL,
    "toUserId" UUID NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "note" TEXT,
    "settledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "split_settlements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "split_groups_inviteCode_key" ON "split_groups"("inviteCode");

-- CreateIndex
CREATE INDEX "split_groups_createdById_idx" ON "split_groups"("createdById");

-- CreateIndex
CREATE INDEX "split_group_members_userId_idx" ON "split_group_members"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "split_group_members_groupId_userId_key" ON "split_group_members"("groupId", "userId");

-- CreateIndex
CREATE INDEX "split_expenses_groupId_expenseDate_idx" ON "split_expenses"("groupId", "expenseDate");

-- CreateIndex
CREATE INDEX "split_expenses_paidByUserId_idx" ON "split_expenses"("paidByUserId");

-- CreateIndex
CREATE INDEX "split_expense_shares_userId_idx" ON "split_expense_shares"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "split_expense_shares_expenseId_userId_key" ON "split_expense_shares"("expenseId", "userId");

-- CreateIndex
CREATE INDEX "split_settlements_groupId_settledAt_idx" ON "split_settlements"("groupId", "settledAt");

-- AddForeignKey
ALTER TABLE "split_groups" ADD CONSTRAINT "split_groups_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_group_members" ADD CONSTRAINT "split_group_members_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "split_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_group_members" ADD CONSTRAINT "split_group_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_expenses" ADD CONSTRAINT "split_expenses_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "split_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_expenses" ADD CONSTRAINT "split_expenses_paidByUserId_fkey" FOREIGN KEY ("paidByUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_expense_shares" ADD CONSTRAINT "split_expense_shares_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "split_expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_expense_shares" ADD CONSTRAINT "split_expense_shares_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_settlements" ADD CONSTRAINT "split_settlements_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "split_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_settlements" ADD CONSTRAINT "split_settlements_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_settlements" ADD CONSTRAINT "split_settlements_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
