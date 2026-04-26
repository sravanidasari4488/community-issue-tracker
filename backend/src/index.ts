import cors from "cors";
import express from "express";

import { startTrendingCron } from "./lib/trendingCron";
import { authoritiesRouter } from "./routes/authorities";
import { postsRouter } from "./routes/posts";
import { usersRouter } from "./routes/users";

const app = express();
const port = process.env.PORT ?? 4000;

const defaultOrigins = ["http://localhost:3000", "http://127.0.0.1:3000"];
const allowedOrigins = (() => {
  const fromAuthUrl = process.env.NEXTAUTH_URL ?? process.env.AUTH_URL;
  if (!fromAuthUrl) {
    return defaultOrigins;
  }
  try {
    const origin = new URL(fromAuthUrl).origin;
    return Array.from(new Set([...defaultOrigins, origin]));
  } catch {
    return defaultOrigins;
  }
})();

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);
app.use(express.json());
app.use("/api/posts", postsRouter);
app.use("/api/authorities", authoritiesRouter);
app.use("/api/users", usersRouter);

startTrendingCron();

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
