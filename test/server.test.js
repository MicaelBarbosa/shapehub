const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");

async function fixture(t) {
    const temp = await fs.realpath(os.tmpdir());
    const directory = await fs.mkdtemp(path.join(temp, "shapehub-test-"));
    t.after(async () => {
        const resolved = await fs.realpath(directory);
        assert.equal(path.dirname(resolved), temp);
        assert(path.basename(resolved).startsWith("shapehub-test-"));
        await fs.rm(resolved, { recursive: true, force: true });
    });
    for (const file of ["server.js", "database.js", "password.js", "login.html", "index.html", "perfil.html", "meu-treino.html"]) {
        await fs.copyFile(path.join(root, file), path.join(directory, file));
    }
    return directory;
}

async function start(directory) {
    const child = spawn(process.execPath, ["server.js"], {
        cwd: directory,
        env: { ...process.env, NODE_ENV: "development", PORT: "0" },
        stdio: ["ignore", "pipe", "inherit"],
        windowsHide: true
    });
    async function stop() {
        if (child.exitCode === null && child.signalCode === null) {
            const exiting = once(child, "exit");
            child.kill();
            await exiting;
        }
    }

    try {
        const url = await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error("ShapeHub did not start")), 5_000);
            const fail = (message) => {
                clearTimeout(timeout);
                reject(new Error(message));
            };
            child.once("error", error => fail(error.message));
            child.once("exit", code => fail("ShapeHub exited: " + code));
            child.stdout.once("data", (chunk) => {
                clearTimeout(timeout);
                const address = String(chunk).match(/http:\/\/localhost:\d+/)?.[0];
                if (address) resolve(address);
                else fail("ShapeHub did not report its port");
            });
        });
        const request = (route, options) => fetch(url + route, {
            ...options, signal: AbortSignal.timeout(5_000)
        });
        return {
            request,
            stop,
            post: (route, body) => request("/api/" + route, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body)
            })
        };
    } catch (error) {
        await stop();
        throw error;
    }
}

test("Concurrent accounts persist without duplicates and authenticate after restart", async (t) => {
    const directory = await fixture(t);
    const password = "Test-" + randomUUID();
    const first = { name: "Conta A", email: "a@example.test", password };
    const second = { name: "Conta B", email: "b@example.test", password };
    let server = await start(directory);
    try {
        const registrations = await Promise.all(
            [first, second, first].map(account => server.post("register", account))
        );
        assert.deepEqual(registrations.map(response => response.status).sort(), [201, 201, 409]);
        const data = await fs.readFile(path.join(directory, "data", "db.json"), "utf8");
        assert.equal(JSON.parse(data).users.length, 2);
        assert(!data.includes(password));

        await server.stop();
        server = await start(directory);
        for (const account of [first, second]) {
            const response = await server.post("login", { email: account.email.toUpperCase(), password });
            assert.equal(response.status, 200);
            const record = (await response.json()).user;
            assert.equal(record.name, account.name);
            assert.equal(record.password_hash, undefined);
        }
        const wrong = await server.post("login", { email: first.email, password: "wrong-password" });
        assert.equal(wrong.status, 401);
    } finally {
        await server.stop();
    }
});

test("Pages and API respond correctly without serving private project files", async (t) => {
    const directory = await fixture(t);
    const server = await start(directory);
    try {
        for (const route of ["/", "/index.html", "/perfil.html", "/meu-treino.html", "/api/health"]) {
            assert.equal((await server.request(route)).status, 200, route);
        }
        for (const route of ["/server.js", "/data/db.json", "/nao-existe.html", "/api/nao-existe"]) {
            assert.equal((await server.request(route)).status, 404, route);
        }
        assert.equal((await server.request("/api/login")).status, 405);
        assert.equal((await server.post("login", null)).status, 400);
        assert.equal((await server.post("login", { email: "a@example.test", password: 12345678 })).status, 400);
        assert.equal((await server.request("/api/login", { method: "POST", body: "not json" })).status, 415);
        assert.equal((await server.request("/api/health")).status, 200);
    } finally {
        await server.stop();
    }
});
