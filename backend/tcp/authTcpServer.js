import net from "net";
import bcrypt from "bcryptjs";
import User from "../models/User.js";

function writeJsonLine(socket, obj) {
  socket.write(`${JSON.stringify(obj)}\n`);
}

function validateEmail(email) {
  return typeof email === "string" && /\S+@\S+\.\S+/.test(email);
}

function validatePassword(password) {
  return typeof password === "string" && password.length >= 6;
}

async function handleRegister({ email, password, displayName }) {
  if (!validateEmail(email)) {
    return { ok: false, error: "INVALID_EMAIL" };
  }
  if (!validatePassword(password)) {
    return { ok: false, error: "INVALID_PASSWORD" };
  }

  const existing = await User.findOne({ email }).lean();
  if (existing) {
    return { ok: false, error: "EMAIL_ALREADY_EXISTS" };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    email,
    passwordHash,
    displayName: typeof displayName === "string" ? displayName : undefined,
  });

  return { ok: true, user: { id: String(user._id), email: user.email } };
}

async function handleLogin({ email, password }) {
  if (!validateEmail(email)) {
    return { ok: false, error: "INVALID_EMAIL" };
  }
  if (typeof password !== "string") {
    return { ok: false, error: "INVALID_PASSWORD" };
  }

  const user = await User.findOne({ email });
  if (!user || !user.passwordHash) {
    return { ok: false, error: "INVALID_CREDENTIALS" };
  }

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    return { ok: false, error: "INVALID_CREDENTIALS" };
  }

  user.lastLoginAt = new Date();
  await user.save();

  return { ok: true, user: { id: String(user._id), email: user.email } };
}

export function startAuthTcpServer({ port }) {
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");

    let buffer = "";

    socket.on("data", async (chunk) => {
      buffer += chunk;

      while (true) {
        const newlineIndex = buffer.indexOf("\n");
        if (newlineIndex === -1) break;

        const line = buffer.slice(0, newlineIndex).trim();
        buffer = buffer.slice(newlineIndex + 1);

        if (!line) continue;

        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          writeJsonLine(socket, { ok: false, error: "INVALID_JSON" });
          continue;
        }

        try {
          const type = msg?.type;
          if (type === "register") {
            const result = await handleRegister(msg);
            writeJsonLine(socket, result);
          } else if (type === "login") {
            const result = await handleLogin(msg);
            writeJsonLine(socket, result);
          } else {
            writeJsonLine(socket, { ok: false, error: "UNKNOWN_TYPE" });
          }
        } catch (err) {
          writeJsonLine(socket, { ok: false, error: "SERVER_ERROR" });
        }
      }
    });
  });

  server.on("error", (err) => {
    const code = err?.code;
    if (code === "EADDRINUSE") {
      console.error(`TCP auth server port ${port} is already in use (EADDRINUSE). Set TCP_PORT in backend/.env to change it.`);
      return;
    }
    console.error("TCP auth server error:", code || err);
  });

  server.listen(port, "0.0.0.0", () => {
    console.log(`TCP auth server listening on port ${port}`);
  });

  return server;
}
