import { Router } from "express";
import { z } from "zod";

import { prisma } from "../lib/prisma";
import { requireAuthenticatedUserId } from "../lib/sessionAuth";

const usersRouter = Router();

const updateMeSchema = z.object({
  city: z.string().trim().min(1, "city is required"),
  state: z.string().trim().min(1, "state is required"),
});

usersRouter.get("/me", async (req, res) => {
  const userId = await requireAuthenticatedUserId(req, res);
  if (!userId) {
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        city: true,
        state: true,
        bio: true,
      },
    });

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    return res.json(user);
  } catch {
    return res.status(500).json({ message: "Failed to fetch profile." });
  }
});

usersRouter.patch("/me", async (req, res) => {
  const userId = await requireAuthenticatedUserId(req, res);
  if (!userId) {
    return;
  }

  try {
    const payload = updateMeSchema.parse(req.body);

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        city: payload.city,
        state: payload.state,
      },
      select: {
        id: true,
        name: true,
        city: true,
        state: true,
      },
    });

    return res.json(updatedUser);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.issues[0]?.message ?? "Invalid request body." });
    }
    return res.status(500).json({ message: "Failed to update profile." });
  }
});

export { usersRouter };
