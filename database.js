const fs = require("fs/promises");
const path = require("path");
const { hashPassword, verifyPassword } = require("./password");

const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
let initialization;
let writeQueue = Promise.resolve();

function initializeDatabase() {
    if (!initialization) {
        initialization = fs.mkdir(DATA_DIR, { recursive: true })
            .then(() => fs.writeFile(DB_PATH, '{"users":[]}', { flag: "wx", mode: 0o600 }))
            .catch((error) => {
                if (error.code !== "EEXIST") {
                    initialization = undefined;
                    throw error;
                }
            });
    }
    return initialization;
}

async function readDatabase() {
    await initializeDatabase();

    const content = await fs.readFile(DB_PATH, "utf8");
    const database = JSON.parse(content);

    if (!Array.isArray(database?.users)) {
        throw new Error("O arquivo do banco tem um formato inválido.");
    }

    return database;
}

function updateDatabase(mutate) {
    // Keep the full read, modify and write cycle together so concurrent requests cannot lose updates.
    const update = writeQueue.then(async () => {
        const database = await readDatabase();
        const result = await mutate(database);
        const temporary = DB_PATH + ".tmp";
        await fs.writeFile(temporary, JSON.stringify(database, null, 2), { mode: 0o600 });
        await fs.rename(temporary, DB_PATH);
        return result;
    });
    writeQueue = update.catch(() => {});
    return update;
}

async function checkDatabase() {
    await readDatabase();
}

async function findUserByEmail(email) {
    const database = await readDatabase();

    return database.users.find((user) => user.email === email) || null;
}

async function createUser({ id, name, email, password }) {
    const passwordHash = await hashPassword(password);
    const user = {
        id,
        name,
        email,
        password_hash: passwordHash,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
    };

    return updateDatabase((database) => {
        if (database.users.some((entry) => entry.email === email)) {
            const error = new Error("E-mail já cadastrado.");
            error.code = "USER_EXISTS";
            throw error;
        }
        database.users.push(user);
        return user;
    });
}

async function authenticateUser(user, password) {
    return verifyPassword(password, user.password_hash);
}

async function updateUserName(id, name) {
    return updateDatabase((database) => {
        const user = database.users.find((currentUser) => currentUser.id === id);
        if (!user) return null;
        user.name = name;
        user.updated_at = new Date().toISOString();
        return user;
    });
}

module.exports = {
    authenticateUser,
    checkDatabase,
    createUser,
    findUserByEmail,
    initializeDatabase,
    updateUserName
};
