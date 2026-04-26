import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";

import { prisma } from "../lib/prisma";

const authoritiesRouter = Router();
const departmentSchema = z.enum(["ROADS", "WATER", "POWER", "WASTE", "SANITATION", "OTHER"]);

authoritiesRouter.get("/", async (req, res) => {
  try {
    const department = req.query.department as string | undefined;
    const city = req.query.city as string | undefined;

    const parsedDepartment = department ? departmentSchema.parse(department) : undefined;

    const where: Prisma.AuthorityWhereInput = {
      ...(parsedDepartment ? { department: parsedDepartment } : {}),
      ...(city ? { city: { equals: city, mode: "insensitive" } } : {}),
    };

    const authorities = await prisma.authority.findMany({
      where,
      orderBy: [{ city: "asc" }, { name: "asc" }],
    });

    return res.json(authorities);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.issues[0]?.message ?? "Invalid query parameters." });
    }
    return res.status(500).json({ message: "Failed to fetch authorities." });
  }
});

export { authoritiesRouter };
