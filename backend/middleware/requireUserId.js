export default function requireUserId(req, res, next) {
  const userId =
    (typeof req.header === "function" && req.header("x-user-id")) ||
    req.headers?.["x-user-id"] ||
    req.query?.userId ||
    req.body?.userId;

  if (typeof userId !== "string" || userId.trim().length === 0) {
    return res.status(401).json({ ok: false, error: "MISSING_USER" });
  }

  req.userId = userId.trim();
  next();
}
