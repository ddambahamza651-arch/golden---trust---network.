const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const http = require("node:http");
const { once } = require("node:events");
const { test } = require("node:test");

const listen = (server) =>
  new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

const close = (server) =>
  new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );

test("serves the app and safely handles authentication and failure paths", async (t) => {
  let piRequestSeen = false;
  const piApi = http.createServer((req, res) => {
    piRequestSeen =
      req.url === "/v2/me" &&
      req.headers.authorization === "Bearer invalid-token";
    res.writeHead(401, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "invalid token" }));
  });
  await listen(piApi);

  const portProbe = http.createServer();
  await listen(portProbe);
  const appPort = portProbe.address().port;
  await close(portProbe);

  const app = spawn(process.execPath, ["dist/server.js"], {
    cwd: process.cwd(),
    stdio: "ignore",
    env: {
      ...process.env,
      DATABASE_URL: "postgresql://test:test@127.0.0.1:1/gtn",
      JWT_SECRET: "test-only-secret-not-for-production",
      NODE_ENV: "test",
      PI_API_URL: `http://127.0.0.1:${piApi.address().port}`,
      PI_SANDBOX: "true",
      PORT: String(appPort)
    }
  });

  t.after(async () => {
    app.kill("SIGTERM");
    await once(app, "exit");
    await close(piApi);
  });

  const base = `http://127.0.0.1:${appPort}`;
  let home;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      home = await fetch(base);
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  assert.ok(home, "server should start");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Golden Trust Network/);

  const config = await fetch(`${base}/api/public-config`).then((res) => res.json());
  assert.equal(config.demoMode, false);
  assert.equal(config.piSandbox, true);

  const piLogin = await fetch(`${base}/api/auth/pi`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ accessToken: "invalid-token" })
  });
  assert.equal(piLogin.status, 401);
  assert.equal(piRequestSeen, true);

  const badPiInput = await fetch(`${base}/api/auth/pi`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}"
  });
  assert.equal(badPiInput.status, 400);

  const badJson = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{"
  });
  assert.equal(badJson.status, 400);

  const noToken = await fetch(`${base}/api/auth/me`);
  assert.equal(noToken.status, 401);

  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 500);

  const missing = await fetch(`${base}/not-a-route`);
  assert.equal(missing.status, 404);
});

test("demo mode serves the preview without a database and disables authentication", async (t) => {
  const portProbe = http.createServer();
  await listen(portProbe);
  const appPort = portProbe.address().port;
  await close(portProbe);

  const env = {
    ...process.env,
    DEMO_MODE: "true",
    PORT: String(appPort)
  };
  delete env.DATABASE_URL;
  delete env.JWT_SECRET;

  const app = spawn(process.execPath, ["dist/server.js"], {
    cwd: process.cwd(),
    stdio: "ignore",
    env
  });

  t.after(async () => {
    app.kill("SIGTERM");
    await once(app, "exit");
  });

  const base = `http://127.0.0.1:${appPort}`;
  let home;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      home = await fetch(base);
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  assert.ok(home, "demo server should start without database configuration");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Explore sample profile/);

  const config = await fetch(`${base}/api/public-config`).then((res) => res.json());
  assert.equal(config.demoMode, true);
  assert.equal(config.piSandbox, false);

  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, "demo");

  const piLogin = await fetch(`${base}/api/auth/pi`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ accessToken: "demo-token" })
  });
  assert.equal(piLogin.status, 503);
});

test("real-auth mode exits with a clear error when its deployment settings are missing", async () => {
  const app = spawn(process.execPath, ["dist/server.js"], {
    cwd: process.cwd(),
    stdio: ["ignore", "ignore", "pipe"],
    env: {
      ...process.env,
      DEMO_MODE: "false",
      DATABASE_URL: "",
      JWT_SECRET: "",
      NODE_ENV: "",
      PI_SANDBOX: "",
      PORT: "5000"
    }
  });
  let stderr = "";
  app.stderr.setEncoding("utf8");
  app.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  const [code] = await once(app, "exit");
  assert.equal(code, 1);
  assert.match(
    stderr,
    /Missing required runtime settings: DATABASE_URL, JWT_SECRET, NODE_ENV, PI_SANDBOX/
  );
});

test("real-auth mode rejects a weak production JWT secret before listening", async () => {
  const app = spawn(process.execPath, ["dist/server.js"], {
    cwd: process.cwd(),
    stdio: ["ignore", "ignore", "pipe"],
    env: {
      ...process.env,
      DEMO_MODE: "false",
      DATABASE_URL: "postgresql://test:test@127.0.0.1:1/gtn",
      JWT_SECRET: "too-short",
      PI_SANDBOX: "false",
      NODE_ENV: "production",
      PORT: "5000"
    }
  });
  let stderr = "";
  app.stderr.setEncoding("utf8");
  app.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  const [code] = await once(app, "exit");
  assert.equal(code, 1);
  assert.match(stderr, /JWT_SECRET must be at least 32 bytes/);
});

test("production mode rejects a non-HTTPS Pi API URL before listening", async () => {
  const app = spawn(process.execPath, ["dist/server.js"], {
    cwd: process.cwd(),
    stdio: ["ignore", "ignore", "pipe"],
    env: {
      ...process.env,
      DEMO_MODE: "false",
      DATABASE_URL: "postgresql://test:test@127.0.0.1:1/gtn",
      JWT_SECRET: "test-secret-at-least-thirty-two-bytes",
      NODE_ENV: "production",
      PI_API_URL: "http://api.minepi.com",
      PI_SANDBOX: "false",
      PORT: "5000"
    }
  });
  let stderr = "";
  app.stderr.setEncoding("utf8");
  app.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  const [code] = await once(app, "exit");
  assert.equal(code, 1);
  assert.match(stderr, /PI_API_URL must use HTTPS in production/);
});
