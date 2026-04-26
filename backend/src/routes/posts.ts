import { Prisma, Role } from "@prisma/client";
import { Request, Response, Router } from "express";
import multer from "multer";
import { z } from "zod";

import { uploadIssuePhoto } from "../lib/cloudinary";
import { sendAuthorityTaggedEmail } from "../lib/notifications";
import { prisma } from "../lib/prisma";
import { requireAuthenticatedUserId } from "../lib/sessionAuth";

const postsRouter = Router();

const postCategorySchema = z.enum(["ROADS", "WATER", "POWER", "WASTE", "SANITATION", "OTHER"]);
const postStatusSchema = z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]);
const booleanQuerySchema = z
  .union([z.literal("true"), z.literal("false"), z.boolean()])
  .transform((value) => value === true || value === "true");

const createPostSchema = z.object({
  title: z.string().min(1, "title is required"),
  description: z.string().min(1, "description is required"),
  category: postCategorySchema,
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  address: z.string().optional(),
  city: z.string().min(1, "city is required"),
  state: z.string().min(1, "state is required"),
  authorityId: z.string().optional(),
});

const updateStatusSchema = z.object({
  status: postStatusSchema,
});

const createCommentSchema = z.object({
  text: z.string().trim().min(1, "text is required").max(500, "text must be at most 500 characters"),
});

const allowedImageTypes = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!allowedImageTypes.has(file.mimetype)) {
      cb(new Error("Invalid file type. Only jpeg, jpg, png, and webp are allowed."));
      return;
    }
    cb(null, true);
  },
});

function sendError(res: Response, status: number, message: string) {
  return res.status(status).json({ message });
}

function uploadSinglePhoto(req: Request, res: Response) {
  return new Promise<void>((resolve) => {
    upload.single("photo")(req, res, (error: unknown) => {
      if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
        sendError(res, 400, "Invalid file size. Maximum allowed size is 5MB.");
        resolve();
        return;
      }
      if (error) {
        sendError(res, 400, error instanceof Error ? error.message : "Invalid file upload request.");
        resolve();
        return;
      }
      resolve();
    });
  });
}

postsRouter.post("/", async (req, res) => {
  const userId = await requireAuthenticatedUserId(req, res);
  if (!userId) {
    return;
  }

  try {
    const payload = createPostSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true },
    });

    if (!user) {
      return sendError(res, 401, "Invalid user.");
    }

    if (payload.authorityId) {
      const authority = await prisma.authority.findUnique({
        where: { id: payload.authorityId },
        select: { id: true },
      });
      if (!authority) {
        return sendError(res, 400, "Invalid authorityId.");
      }
    }

    const post = await prisma.post.create({
      data: { ...payload, authorId: userId },
      include: {
        author: { select: { id: true, name: true, image: true, role: true } },
        authority: { select: { id: true, name: true, handle: true, email: true } },
        photos: { select: { id: true, url: true } },
        _count: { select: { likes: true } },
      },
    });

    if (post.authority) {
      const frontendUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
      await sendAuthorityTaggedEmail({
        to: post.authority.email,
        postTitle: post.title,
        description: post.description,
        city: post.city,
        category: post.category,
        latitude: post.latitude,
        longitude: post.longitude,
        reporterName: user.name,
        postLink: `${frontendUrl}/posts/${post.id}`,
      });
    }

    return res.status(201).json({ ...post, likeCount: post._count.likes });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return sendError(res, 400, error.issues[0]?.message ?? "Invalid request body.");
    }
    return sendError(res, 500, "Failed to create post.");
  }
});

postsRouter.get("/", async (req, res) => {
  try {
    const category = req.query.category as string | undefined;
    const status = req.query.status as string | undefined;
    const city = req.query.city as string | undefined;
    const trending = req.query.trending as string | undefined;
    const minLat = req.query.minLat as string | undefined;
    const maxLat = req.query.maxLat as string | undefined;
    const minLng = req.query.minLng as string | undefined;
    const maxLng = req.query.maxLng as string | undefined;

    const parsedCategory = category ? postCategorySchema.parse(category) : undefined;
    const parsedStatus = status ? postStatusSchema.parse(status) : undefined;
    const parsedTrending = trending ? booleanQuerySchema.parse(trending) : false;

    const bounds = z
      .object({
        minLat: z.coerce.number().optional(),
        maxLat: z.coerce.number().optional(),
        minLng: z.coerce.number().optional(),
        maxLng: z.coerce.number().optional(),
      })
      .parse({ minLat, maxLat, minLng, maxLng });

    const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);

    const where: Prisma.PostWhereInput = {
      ...(parsedCategory ? { category: parsedCategory } : {}),
      ...(parsedStatus ? { status: parsedStatus } : {}),
      ...(city ? { city: { equals: city, mode: "insensitive" } } : {}),
      ...(parsedTrending ? { createdAt: { gte: fortyEightHoursAgo } } : {}),
      ...(bounds.minLat !== undefined || bounds.maxLat !== undefined
        ? {
            latitude: {
              ...(bounds.minLat !== undefined ? { gte: bounds.minLat } : {}),
              ...(bounds.maxLat !== undefined ? { lte: bounds.maxLat } : {}),
            },
          }
        : {}),
      ...(bounds.minLng !== undefined || bounds.maxLng !== undefined
        ? {
            longitude: {
              ...(bounds.minLng !== undefined ? { gte: bounds.minLng } : {}),
              ...(bounds.maxLng !== undefined ? { lte: bounds.maxLng } : {}),
            },
          }
        : {}),
    };

    const posts = await prisma.post.findMany({
      where,
      orderBy: parsedTrending ? { trendingScore: "desc" } : { createdAt: "desc" },
      include: {
        author: { select: { name: true } },
        authority: { select: { name: true, handle: true } },
        photos: { select: { url: true } },
        _count: { select: { likes: true, comments: true } },
      },
    });

    return res.json(posts.map((post) => ({ ...post, likeCount: post._count.likes })));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return sendError(res, 400, error.issues[0]?.message ?? "Invalid query parameters.");
    }
    return sendError(res, 500, "Failed to fetch posts.");
  }
});

postsRouter.get("/:id", async (req, res) => {
  try {
    const post = await prisma.post.findUnique({
      where: { id: req.params.id },
      include: {
        author: { select: { id: true, name: true, email: true, image: true, role: true } },
        authority: { select: { id: true, name: true, handle: true, email: true } },
        photos: { orderBy: { createdAt: "asc" } },
        comments: {
          orderBy: { createdAt: "asc" },
          include: { user: { select: { id: true, name: true, image: true } } },
        },
        _count: { select: { likes: true } },
      },
    });

    if (!post) {
      return sendError(res, 404, "Post not found.");
    }

    return res.json({ ...post, likeCount: post._count.likes });
  } catch {
    return sendError(res, 500, "Failed to fetch post.");
  }
});

postsRouter.post("/:id/like", async (req, res) => {
  const userId = await requireAuthenticatedUserId(req, res);
  if (!userId) {
    return;
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) {
      return sendError(res, 401, "Invalid user.");
    }

    const post = await prisma.post.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!post) {
      return sendError(res, 404, "Post not found.");
    }

    const result = await prisma.$transaction(async (tx) => {
      const existingLike = await tx.like.findUnique({
        where: { userId_postId: { userId, postId: post.id } },
      });

      if (existingLike) {
        await tx.like.delete({ where: { id: existingLike.id } });
        const updatedPost = await tx.post.update({
          where: { id: post.id },
          data: { likeCount: { decrement: 1 } },
          select: { likeCount: true },
        });
        return { liked: false, likeCount: updatedPost.likeCount };
      }

      await tx.like.create({ data: { userId, postId: post.id } });
      const updatedPost = await tx.post.update({
        where: { id: post.id },
        data: { likeCount: { increment: 1 } },
        select: { likeCount: true },
      });
      return { liked: true, likeCount: updatedPost.likeCount };
    });

    return res.json(result);
  } catch {
    return sendError(res, 500, "Failed to toggle like.");
  }
});

postsRouter.post("/:id/view", async (req, res) => {
  try {
    const post = await prisma.post.update({
      where: { id: req.params.id },
      data: { viewCount: { increment: 1 } },
      select: { id: true, viewCount: true },
    });

    return res.json(post);
  } catch {
    return sendError(res, 404, "Post not found.");
  }
});

postsRouter.patch("/:id/status", async (req, res) => {
  const userId = await requireAuthenticatedUserId(req, res);
  if (!userId) {
    return;
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!user) {
      return sendError(res, 401, "Invalid user.");
    }
    if (user.role !== Role.ADMIN) {
      return sendError(res, 403, "Only admins can update post status.");
    }

    const payload = updateStatusSchema.parse(req.body);
    const existingPost = await prisma.post.findUnique({
      where: { id: req.params.id },
      select: { id: true },
    });
    if (!existingPost) {
      return sendError(res, 404, "Post not found.");
    }

    const updatedPost = await prisma.post.update({
      where: { id: req.params.id },
      data: { status: payload.status },
      include: {
        author: { select: { id: true, name: true, image: true, role: true } },
        photos: { select: { id: true, url: true } },
        _count: { select: { likes: true } },
      },
    });

    return res.json({ ...updatedPost, likeCount: updatedPost._count.likes });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return sendError(res, 400, error.issues[0]?.message ?? "Invalid request body.");
    }
    return sendError(res, 500, "Failed to update post status.");
  }
});

postsRouter.post("/:id/photos", async (req, res) => {
  await uploadSinglePhoto(req, res);
  if (res.headersSent) {
    return;
  }

  try {
    const file = req.file;
    if (!file) {
      return sendError(res, 400, "A photo file is required in the 'photo' field.");
    }

    const post = await prisma.post.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!post) {
      return sendError(res, 404, "Post not found.");
    }

    const secureUrl = await uploadIssuePhoto(file.buffer);
    const photo = await prisma.photo.create({ data: { url: secureUrl, postId: post.id } });
    return res.status(201).json(photo);
  } catch {
    return sendError(res, 500, "Failed to upload photo.");
  }
});

postsRouter.post("/:id/comments", async (req, res) => {
  const userId = await requireAuthenticatedUserId(req, res);
  if (!userId) {
    return;
  }

  try {
    const payload = createCommentSchema.parse(req.body);
    const [user, post] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
      prisma.post.findUnique({ where: { id: req.params.id }, select: { id: true } }),
    ]);

    if (!user) {
      return sendError(res, 401, "Invalid user.");
    }
    if (!post) {
      return sendError(res, 404, "Post not found.");
    }

    const comment = await prisma.comment.create({
      data: { text: payload.text, userId, postId: post.id },
      include: { user: { select: { name: true, image: true } } },
    });
    return res.status(201).json(comment);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return sendError(res, 400, error.issues[0]?.message ?? "Invalid request body.");
    }
    return sendError(res, 500, "Failed to create comment.");
  }
});

postsRouter.get("/:id/comments", async (req, res) => {
  try {
    const post = await prisma.post.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!post) {
      return sendError(res, 404, "Post not found.");
    }

    const comments = await prisma.comment.findMany({
      where: { postId: post.id },
      orderBy: { createdAt: "asc" },
      include: { user: { select: { name: true, image: true } } },
    });
    return res.json(comments);
  } catch {
    return sendError(res, 500, "Failed to fetch comments.");
  }
});

export { postsRouter };
