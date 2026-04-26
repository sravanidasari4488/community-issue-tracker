-- Rename core tables for social civic domain updates.
ALTER TABLE "Issue" RENAME TO "Post";
ALTER TABLE "Upvote" RENAME TO "Like";

-- Rename enums used by posts and authorities.
ALTER TYPE "IssueCategory" RENAME TO "PostCategory";
ALTER TYPE "IssueStatus" RENAME TO "PostStatus";

-- Rename foreign key columns to match Post model naming.
ALTER TABLE "Photo" RENAME COLUMN "issueId" TO "postId";
ALTER TABLE "Comment" RENAME COLUMN "issueId" TO "postId";
ALTER TABLE "Like" RENAME COLUMN "issueId" TO "postId";

-- User profile enhancements.
ALTER TABLE "User"
ADD COLUMN "bio" TEXT,
ADD COLUMN "city" TEXT,
ADD COLUMN "state" TEXT;

-- Post engagement and location fields.
ALTER TABLE "Post"
ADD COLUMN "authorityId" TEXT,
ADD COLUMN "city" TEXT,
ADD COLUMN "state" TEXT,
ADD COLUMN "viewCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "likeCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "trendingScore" DOUBLE PRECISION NOT NULL DEFAULT 0;

UPDATE "Post"
SET "city" = COALESCE("city", 'Bengaluru'),
    "state" = COALESCE("state", 'Karnataka')
WHERE "city" IS NULL OR "state" IS NULL;

ALTER TABLE "Post"
ALTER COLUMN "city" SET NOT NULL,
ALTER COLUMN "state" SET NOT NULL;

-- Authority tagging support.
CREATE TABLE "Authority" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "department" "PostCategory" NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "Authority_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Authority_handle_key" ON "Authority"("handle");

-- Re-wire foreign keys and constraints after table/column renames.
ALTER TABLE "Photo" DROP CONSTRAINT IF EXISTS "Photo_issueId_fkey";
ALTER TABLE "Comment" DROP CONSTRAINT IF EXISTS "Comment_issueId_fkey";
ALTER TABLE "Like" DROP CONSTRAINT IF EXISTS "Upvote_issueId_fkey";
ALTER TABLE "Like" DROP CONSTRAINT IF EXISTS "Upvote_userId_fkey";
ALTER TABLE "Post" DROP CONSTRAINT IF EXISTS "Issue_authorId_fkey";

DROP INDEX IF EXISTS "Upvote_userId_issueId_key";
CREATE UNIQUE INDEX "Like_userId_postId_key" ON "Like"("userId", "postId");

ALTER TABLE "Post" ADD CONSTRAINT "Post_authorId_fkey"
FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Photo" ADD CONSTRAINT "Photo_postId_fkey"
FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Comment" ADD CONSTRAINT "Comment_postId_fkey"
FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Like" ADD CONSTRAINT "Like_postId_fkey"
FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Like" ADD CONSTRAINT "Like_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Post" ADD CONSTRAINT "Post_authorityId_fkey"
FOREIGN KEY ("authorityId") REFERENCES "Authority"("id") ON DELETE SET NULL ON UPDATE CASCADE;
