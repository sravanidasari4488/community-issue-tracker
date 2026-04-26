import cron from "node-cron";

import { prisma } from "./prisma";

async function recalculateTrendingScores() {
  const since = new Date(Date.now() - 48 * 60 * 60 * 1000);
  const posts = await prisma.post.findMany({
    where: { createdAt: { gte: since } },
    select: {
      id: true,
      likeCount: true,
      viewCount: true,
      _count: { select: { comments: true } },
    },
  });

  await prisma.$transaction(
    posts.map((post) =>
      prisma.post.update({
        where: { id: post.id },
        data: {
          trendingScore: post.likeCount * 2 + post._count.comments + post.viewCount / 10,
        },
      }),
    ),
  );
}

function startTrendingCron() {
  cron.schedule("0 * * * *", () => {
    recalculateTrendingScores().catch((error) => {
      console.error("Failed to recalculate trending score:", error);
    });
  });
}

export { recalculateTrendingScores, startTrendingCron };
