import { PostCategory, PostStatus, PrismaClient, Role } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const admin = await prisma.user.upsert({
    where: { email: "admin@community-issue-tracker.local" },
    update: {},
    create: {
      name: "City Admin",
      email: "admin@community-issue-tracker.local",
      image: null,
      role: Role.ADMIN,
    },
  });

  await prisma.post.deleteMany({
    where: {
      authorId: admin.id,
      title: {
        in: [
          "Pothole on MG Road",
          "Low water pressure in Koramangala",
          "Frequent power cuts near Whitefield",
        ],
      },
    },
  });

  await prisma.authority.deleteMany({
    where: {
      handle: {
        in: ["BBMP", "BWSSB", "BESCOM", "BBMP_WASTE", "BWSSB_SANITATION", "BTP"],
      },
    },
  });

  await prisma.authority.createMany({
    data: [
      {
        name: "Bruhat Bengaluru Mahanagara Palike",
        handle: "BBMP",
        department: PostCategory.ROADS,
        city: "Bengaluru",
        state: "Karnataka",
        email: "sravanidasari4488@gmail.com",
        isActive: true,
      },
      {
        name: "Bangalore Water Supply and Sewerage Board",
        handle: "BWSSB",
        department: PostCategory.WATER,
        city: "Bengaluru",
        state: "Karnataka",
        email: "sravanidasari4488@gmail.com",
        isActive: true,
      },
      {
        name: "Bangalore Electricity Supply Company",
        handle: "BESCOM",
        department: PostCategory.POWER,
        city: "Bengaluru",
        state: "Karnataka",
        email: "sravanidasari4488@gmail.com",
        isActive: true,
      },
      {
        name: "BBMP Solid Waste Management",
        handle: "BBMP_WASTE",
        department: PostCategory.WASTE,
        city: "Bengaluru",
        state: "Karnataka",
        email: "sravanidasari4488@gmail.com",
        isActive: true,
      },
      {
        name: "BWSSB Sanitation Division",
        handle: "BWSSB_SANITATION",
        department: PostCategory.SANITATION,
        city: "Bengaluru",
        state: "Karnataka",
        email: "sravanidasari4488@gmail.com",
        isActive: true,
      },
      {
        name: "Bengaluru Traffic Police",
        handle: "BTP",
        department: PostCategory.OTHER,
        city: "Bengaluru",
        state: "Karnataka",
        email: "sravanidasari4488@gmail.com",
        isActive: true,
      },
    ],
  });

  const bbmp = await prisma.authority.findUnique({
    where: { handle: "BBMP" },
    select: { id: true },
  });
  const bwssb = await prisma.authority.findUnique({
    where: { handle: "BWSSB" },
    select: { id: true },
  });
  const bescom = await prisma.authority.findUnique({
    where: { handle: "BESCOM" },
    select: { id: true },
  });

  await prisma.post.createMany({
    data: [
      {
        title: "Pothole on MG Road",
        description:
          "Large pothole near the Trinity Circle junction causing slow traffic and risk to two-wheelers during monsoon.",
        category: PostCategory.ROADS,
        status: PostStatus.OPEN,
        latitude: 12.9756,
        longitude: 77.606,
        address: "MG Road, Bengaluru, Karnataka 560001",
        city: "Bengaluru",
        state: "Karnataka",
        likeCount: 0,
        authorityId: bbmp?.id,
        authorId: admin.id,
      },
      {
        title: "Low water pressure in Koramangala",
        description:
          "Residents on 5th Block report very low water pressure between 6–9 AM for the past two weeks.",
        category: PostCategory.WATER,
        status: PostStatus.IN_PROGRESS,
        latitude: 12.9352,
        longitude: 77.6245,
        address: "Koramangala 5th Block, Bengaluru, Karnataka 560095",
        city: "Bengaluru",
        state: "Karnataka",
        likeCount: 0,
        authorityId: bwssb?.id,
        authorId: admin.id,
      },
      {
        title: "Frequent power cuts near Whitefield",
        description:
          "Scheduled maintenance was announced but unplanned outages continue on weekends affecting IT parks.",
        category: PostCategory.POWER,
        status: PostStatus.RESOLVED,
        latitude: 12.9698,
        longitude: 77.7499,
        address: "Whitefield Main Road, Bengaluru, Karnataka 560066",
        city: "Bengaluru",
        state: "Karnataka",
        likeCount: 0,
        authorityId: bescom?.id,
        authorId: admin.id,
      },
    ],
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
