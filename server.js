
const express = require("express");
const session = require("express-session");
const FileStore = require("session-file-store")(session);
const initSqlJs = require("sql.js");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const multer = require("multer");

const galleryUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024 // 5 MB
    },
    fileFilter: (req, file, cb) => {
        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowed.includes(file.mimetype)) {
            return cb(new Error("Only JPG, PNG and WEBP images are allowed."));
        }

        cb(null, true);
    }
});

const assetsUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 20 * 1024 * 1024 // 20 MB
    },
    fileFilter: (req, file, cb) => {
        const allowed = [
            "application/pdf",
            "image/jpeg",
            "image/png",
            "image/webp",
            "application/zip",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        ];

        if (!allowed.includes(file.mimetype)) {
            return cb(new Error("File type not supported."));
        }

        cb(null, true);
    }
});

const app = express();
const PORT = process.env.PORT || 3000;

const DB_PATH = path.join(__dirname, "database.db");
const SESSION_SECRET = process.env.SESSION_SECRET;
const PRIVATE_DIR = path.join(__dirname, "private");
const ACTIVATION_FILE = path.join(PRIVATE_DIR, "activation-codes.txt");

if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
    throw new Error("Set a SESSION_SECRET of at least 32 characters.");
}

let db;

function saveDatabase() {
    fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
}

function getOne(sql, params = []) {
    const statement = db.prepare(sql);
    try {
        statement.bind(params);
        return statement.step() ? statement.getAsObject() : null;
    } finally {
        statement.free();
    }
}

function makeActivationCode() {
    return crypto.randomBytes(12).toString("hex").toUpperCase();
}
// Extract and validate a YouTube video ID.
function getYouTubeVideoId(value) {
    if (typeof value !== "string") return null;

    try {
        const url = new URL(value.trim());

        const hostname = url.hostname.toLowerCase()
            .replace(/^www\./, "")
            .replace(/^m\./, "");

        let videoId = null;

        if (hostname === "youtu.be") {
            videoId = url.pathname.split("/").filter(Boolean)[0];
        } else if (
            hostname === "youtube.com" ||
            hostname === "youtube-nocookie.com"
        ) {
            if (url.pathname === "/watch") {
                videoId = url.searchParams.get("v");
            } else {
                const match = url.pathname.match(
                    /^\/(shorts|embed)\/([a-zA-Z0-9_-]+)/
                );

                if (match) videoId = match[2];
            }
        }

        return videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId)
            ? videoId
            : null;

    } catch {
        return null;
    }
}

// All 43 students
const ROSTER = [
    { id: 15, name: "Abdallah Benkhiat", gender: "boy" },
    { id: 16, name: "Aihem Belhaddad", gender: "boy" },
    { id: 17, name: "Amdjad Daghia", gender: "boy" },
    { id: 18, name: "Iyad Belgoumri", gender: "boy" },
    { id: 19, name: "Amdjad Bourghdad", gender: "boy" },
    { id: 20, name: "Iyad Daoud", gender: "boy" },
    { id: 21, name: "Amine Baatouche", gender: "boy" },
    { id: 22, name: "Yacine Ahmed", gender: "boy" },
    { id: 23, name: "Zakaria Baatouche", gender: "boy" },
    { id: 24, name: "Loqman Belhawas", gender: "boy" },
    { id: 25, name: "Yacine Khoudhour", gender: "boy" },
    { id: 26, name: "Ali Mahdi Benaissa", gender: "boy" },
    { id: 27, name: "Ilyas Shaib Dhaq", gender: "boy" },
    { id: 28, name: "Abderrahim Alaieb", gender: "boy" },
    { id: 29, name: "Mouataz Belkaloul", gender: "boy" },
    { id: 30, name: "Islam Belakhdhar", gender: "boy" },
    { id: 31, name: "Saif Al-Din", gender: "boy" },
    { id: 32, name: "Sulaiman", gender: "boy" },
    { id: 33, name: "Anis", gender: "boy" },
    { id: 34, name: "Youcuf", gender: "boy" },

    { id: 35, name: "Arwa Benhamadi", gender: "girl" },
    { id: 36, name: "Oumaima Khoudhour", gender: "girl" },
    { id: 37, name: "Hiba Ben Aissa", gender: "girl" },
    { id: 38, name: "Nihal Khababa", gender: "girl" },
    { id: 39, name: "Roua Benhalaja", gender: "girl" },
    { id: 40, name: "Sirine Dashash", gender: "girl" },
    { id: 41, name: "Kawthar Alaieb", gender: "girl" },
    { id: 42, name: "Ilaf Bennia", gender: "girl" },
    { id: 43, name: "Amani Ben Abid", gender: "girl" },
    { id: 44, name: "Anfal Benhammadi", gender: "girl" },
    { id: 45, name: "Taqwa Righi", gender: "girl" },
    { id: 46, name: "Alaa Gharnot", gender: "girl" },
    { id: 47, name: "Kawthar Smati", gender: "girl" },
    { id: 48, name: "Farial Belhadhli", gender: "girl" },
    { id: 49, name: "Nihal Marroushe", gender: "girl" },
    { id: 50, name: "Rahaf Benchikhe", gender: "girl" },
    { id: 51, name: "Hadjer Khoudhour", gender: "girl" },
    { id: 52, name: "Tasneem Benchikh", gender: "girl" },
    { id: 53, name: "Rahil Bousam", gender: "girl" },
    { id: 54, name: "Sadin", gender: "girl" },
    { id: 55, name: "Joumana", gender: "girl" },
    { id: 56, name: "Bensfia Rim", gender: "girl" },
    { id: 57, name: "", gender: "girl" }
];

async function seedRoster() {
    fs.mkdirSync(PRIVATE_DIR, { recursive: true });

    if (!fs.existsSync(ACTIVATION_FILE)) {
        fs.writeFileSync(
            ACTIVATION_FILE,
            "4MS3 V2 - PRIVATE ACTIVATION CODES\n" +
            "Keep this file private. Give each student only their own code.\n\n",
            { flag: "wx" }
        );
    }

    const newCodes = [];

    for (const student of ROSTER) {
        const existing = getOne(
            "SELECT * FROM members WHERE id = ?",
            [student.id]
        );

        if (!existing) {
            const code = makeActivationCode();
            const hash = await bcrypt.hash(code, 12);

            db.run(
                `INSERT INTO members
                (id, full_name, gender, activation_hash, role, is_approved)
                VALUES (?, ?, ?, ?, 'member', 1)`,
                [student.id, student.name, student.gender, hash]
            );

            db.run(
                "INSERT OR IGNORE INTO profiles (member_id) VALUES (?)",
                [student.id]
            );

            db.run(
                "INSERT OR IGNORE INTO tier_list (member_id, points) VALUES (?, 0)",
                [student.id]
            );

            newCodes.push({
                id: student.id,
                name: student.name || "(Name to be added)",
                code
            });

        } else {
            const sameName =
                existing.full_name.trim().toLowerCase() ===
                student.name.trim().toLowerCase();

            if (!sameName) {
                console.warn(
                    `Member ${student.id} already exists with another name. Not changed.`
                );
                continue;
            }

            if (!existing.password_hash && !existing.activation_hash) {
                const code = makeActivationCode();
                const hash = await bcrypt.hash(code, 12);

                db.run(
                    "UPDATE members SET activation_hash = ? WHERE id = ?",
                    [hash, student.id]
                );

                newCodes.push({
                    id: student.id,
                    name: student.name || "(Name to be added)",
                    code
                });
            }

            db.run(
                "INSERT OR IGNORE INTO profiles (member_id) VALUES (?)",
                [student.id]
            );

            db.run(
                "INSERT OR IGNORE INTO tier_list (member_id, points) VALUES (?, 0)",
                [student.id]
            );
        }
    }

    if (newCodes.length > 0) {
        const lines = newCodes.map(
            item =>
                `Member ${item.id} | ${item.name} | CODE: ${item.code}`
        );

        fs.appendFileSync(
            ACTIVATION_FILE,
            lines.join("\n") + "\n"
        );

        console.log(`${newCodes.length} activation codes created.`);
        console.log(`Private codes: ${ACTIVATION_FILE}`);
    } else {
        console.log("Roster already initialized.");
    }

    saveDatabase();
}

async function startServer() {
    const SQL = await initSqlJs();

    if (fs.existsSync(DB_PATH)) {
        db = new SQL.Database(fs.readFileSync(DB_PATH));
    } else {
        db = new SQL.Database();
    }

    db.run("PRAGMA foreign_keys = ON");

    db.run(`
        CREATE TABLE IF NOT EXISTS members (
            id INTEGER PRIMARY KEY,
            full_name TEXT NOT NULL,
            gender TEXT NOT NULL,
            activation_hash TEXT,
            password_hash TEXT,
            role TEXT DEFAULT 'member',
            is_approved INTEGER DEFAULT 1,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS profiles (
            member_id INTEGER PRIMARY KEY,
            achievements TEXT DEFAULT '[]',
            stats TEXT DEFAULT '{}',
            FOREIGN KEY(member_id) REFERENCES members(id)
        );

        CREATE TABLE IF NOT EXISTS gallery (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            member_id INTEGER NOT NULL,
            filename TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(member_id) REFERENCES members(id)
        );

        CREATE TABLE IF NOT EXISTS tier_list (
            member_id INTEGER PRIMARY KEY,
            points INTEGER DEFAULT 0,
            position INTEGER,
            FOREIGN KEY(member_id) REFERENCES members(id)
        );

        CREATE TABLE IF NOT EXISTS assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL DEFAULT 'download',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

        CREATE TABLE IF NOT EXISTS achievements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT,
            icon TEXT
        );

        CREATE TABLE IF NOT EXISTS learning (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            subject TEXT NOT NULL,
            teacher TEXT NOT NULL,
            youtube_url TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS feedback (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            member_id INTEGER NOT NULL,
            message TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(member_id) REFERENCES members(id)
        );
    `);
    
    // Safely add original_name to older Assets databases.
const assetColumns = db.exec("PRAGMA table_info(assets)");

const hasOriginalName = assetColumns[0]?.values.some(
    column => column[1] === "original_name"
);

if (!hasOriginalName) {
    db.run(`
        ALTER TABLE assets
        ADD COLUMN original_name TEXT NOT NULL DEFAULT 'download'
    `);

    saveDatabase();
}
// Safely add created_at to older Achievements databases.
const achievementColumns = db.exec("PRAGMA table_info(achievements)");

const hasAchievementDate = achievementColumns[0]?.values.some(
    column => column[1] === "created_at"
);

if (!hasAchievementDate) {
    db.run("ALTER TABLE achievements ADD COLUMN created_at TEXT");

    db.run(`
        UPDATE achievements
        SET created_at = CURRENT_TIMESTAMP
        WHERE created_at IS NULL
    `);

    saveDatabase();
}
db.run(`
    CREATE TABLE IF NOT EXISTS website_ideas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        member_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (member_id) REFERENCES members(id)
    )
`);

// Safely add title to older Learning databases.
const learningColumns = db.exec("PRAGMA table_info(learning)");

const hasLearningTitle = learningColumns[0]?.values.some(
    column => column[1] === "title"
);

if (!hasLearningTitle) {
    db.run(`
        ALTER TABLE learning
        ADD COLUMN title TEXT NOT NULL DEFAULT 'Untitled video'
    `);

    saveDatabase();
}

    fs.mkdirSync(path.join(__dirname, "sessions"), { recursive: true });
    fs.mkdirSync(path.join(__dirname, "uploads"), { recursive: true });
    fs.mkdirSync(path.join(__dirname, "uploads", "gallery"), {
    recursive: true
});
fs.mkdirSync(path.join(__dirname, "uploads", "assets"), {
    recursive: true
});

    await seedRoster();

    app.use(helmet({ contentSecurityPolicy: false }));
    app.use(express.json({ limit: "1mb" }));
    app.use(express.urlencoded({ extended: false }));

    app.use(session({
        name: "4ms3.sid",
        store: new FileStore({
            path: path.join(__dirname, "sessions"),
            ttl: 7 * 24 * 60 * 60
        }),
        secret: SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 7 * 24 * 60 * 60 * 1000
        }
    }));

    app.use(express.static(path.join(__dirname, "public")));

    function requireLogin(req, res, next) {
        if (!req.session.memberId) {
            return res.status(401).json({ error: "Please log in first." });
        }
        next();
    }

    function requireAdmin(req, res, next) {
        if (!req.session.memberId) {
            return res.status(401).json({ error: "Please log in first." });
        }

        const member = getOne(
            "SELECT role FROM members WHERE id = ?",
            [req.session.memberId]
        );

        if (!member || member.role !== "admin") {
            return res.status(403).json({
                error: "Administrator access required."
            });
        }

        next();
    }

    

    function checkOrigin(req, res) {
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        res.status(403).json({
            message: "Invalid request origin."
        });

        return false;
    }

    return true;
}

    // First-time account activation
    app.post("/api/auth/activate", async (req, res) => {
        try {
            const { fullName, memberNumber, activationCode, password } = req.body;

            if (
                typeof fullName !== "string" ||
                typeof activationCode !== "string" ||
                typeof password !== "string" ||
                !Number.isInteger(Number(memberNumber)) ||
                password.length < 10 ||
                password.length > 128
            ) {
                return res.status(400).json({
                    error: "Check your details. Passwords need at least 10 characters."
                });
            }

            const member = getOne(
                `SELECT * FROM members
                 WHERE id = ? AND lower(full_name) = lower(?)`,
                [Number(memberNumber), fullName.trim()]
            );

            if (
                !member ||
                !member.is_approved ||
                member.password_hash ||
                !member.activation_hash
            ) {
                return res.status(400).json({
                    error: "Invalid details or account already activated."
                });
            }

            const validCode = await bcrypt.compare(
                activationCode.trim(),
                member.activation_hash
            );

            if (!validCode) {
                return res.status(401).json({
                    error: "Invalid activation code."
                });
            }

            const passwordHash = await bcrypt.hash(password, 12);

            db.run(
                `UPDATE members
                 SET password_hash = ?, activation_hash = NULL
                 WHERE id = ?`,
                [passwordHash, member.id]
            );

            saveDatabase();

            req.session.regenerate(err => {
                if (err) {
                    return res.status(500).json({
                        error: "Could not create session."
                    });
                }

                req.session.memberId = member.id;

                req.session.save(saveError => {
                    if (saveError) {
                        return res.status(500).json({
                            error: "Could not save session."
                        });
                    }

                    res.json({
                        success: true,
                        message: "Account activated successfully!"
                    });
                });
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Activation failed." });
        }
    });

    // Normal login
    app.post("/api/auth/login", async (req, res) => {
        try {
            const { memberNumber, password } = req.body;

            if (
                !Number.isInteger(Number(memberNumber)) ||
                typeof password !== "string"
            ) {
                return res.status(400).json({
                    error: "Invalid login details."
                });
            }

            const member = getOne(
                `SELECT * FROM members
                 WHERE id = ? AND is_approved = 1`,
                [Number(memberNumber)]
            );

            if (
                !member ||
                !member.password_hash ||
                !(await bcrypt.compare(password, member.password_hash))
            ) {
                return res.status(401).json({
                    error: "Incorrect member number or password."
                });
            }

            req.session.regenerate(err => {
                if (err) {
                    return res.status(500).json({
                        error: "Could not create session."
                    });
                }

                req.session.memberId = member.id;

                req.session.save(saveError => {
                    if (saveError) {
                        return res.status(500).json({
                            error: "Could not save session."
                        });
                    }

                    res.json({
                        success: true,
                        message: "Welcome back!"
                    });
                });
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Login failed." });
        }
    });

    app.get("/api/me", requireLogin, (req, res) => {
        const member = getOne(
            `SELECT id, full_name, gender, role
             FROM members WHERE id = ?`,
            [req.session.memberId]
        );

        if (!member) {
            return res.status(401).json({
                error: "Account not found."
            });
        }

        res.json({ loggedIn: true, member });
    });

    app.post("/api/logout", requireLogin, (req, res) => {
        req.session.destroy(err => {
            if (err) {
                return res.status(500).json({
                    error: "Logout failed."
                });
            }

            res.clearCookie("4ms3.sid");
            res.json({ success: true });
        });
    });

    app.get("/api/admin/check", requireAdmin, (req, res) => {
        res.json({ authorized: true });
    });


app.get("/api/admin/members", requireAdmin, (req, res) => {
    const statement = db.prepare(`
        SELECT id, full_name, role, is_approved
        FROM members
        ORDER BY id ASC
    `);

    const members = [];

    try {
        while (statement.step()) {
            members.push(statement.getAsObject());
        }
    } finally {
        statement.free();
    }

    res.json({ members });
});

app.get("/api/admin/members/:id", requireAdmin, (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid member number." });
    }

    const member = getOne(`
        SELECT
            members.id,
            members.full_name,
            members.role,
            members.is_approved,
            profiles.achievements,
            profiles.stats
        FROM members
        LEFT JOIN profiles ON profiles.member_id = members.id
        WHERE members.id = ?
    `, [id]);

    if (!member) {
        return res.status(404).json({ error: "Student not found." });
    }

    let achievements = [];
    let stats = {};

    try {
        achievements = JSON.parse(member.achievements || "[]");
        stats = JSON.parse(member.stats || "{}");
    } catch {
        return res.status(500).json({ error: "Profile data is invalid." });
    }

    res.json({
        member: {
            id: member.id,
            full_name: member.full_name,
            role: member.role,
            is_approved: member.is_approved,
            achievements,
            stats
        }
    });
});

app.put("/api/admin/members/:id", requireAdmin, (req, res) => {
    // Only accept requests coming from this website.
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        return res.status(403).json({ error: "Invalid request origin." });
    }

    const id = Number(req.params.id);
    const { fullName, achievements, stats } = req.body || {};

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid member number." });
    }

    if (
        typeof fullName !== "string" ||
        !fullName.trim() ||
        fullName.trim().length > 100
    ) {
        return res.status(400).json({ error: "Enter a valid student name." });
    }

    if (
        !Array.isArray(achievements) ||
        achievements.length > 50 ||
        !achievements.every(item =>
            typeof item === "string" &&
            item.trim().length > 0 &&
            item.length <= 150
        )
    ) {
        return res.status(400).json({ error: "Invalid achievements list." });
    }

    if (
        !stats ||
        typeof stats !== "object" ||
        Array.isArray(stats) ||
        Object.keys(stats).length > 20 ||
        !Object.entries(stats).every(([key, value]) =>
            typeof key === "string" &&
            key.length > 0 &&
            key.length <= 40 &&
            typeof value === "string" &&
            value.length <= 100
        )
    ) {
        return res.status(400).json({ error: "Invalid statistics." });
    }

    const existing = getOne(
        "SELECT id FROM members WHERE id = ?",
        [id]
    );

    if (!existing) {
        return res.status(404).json({ error: "Student not found." });
    }

    db.run(
        "UPDATE members SET full_name = ? WHERE id = ?",
        [fullName.trim(), id]
    );

    db.run(
        `INSERT OR IGNORE INTO profiles
         (member_id, achievements, stats)
         VALUES (?, '[]', '{}')`,
        [id]
    );

    db.run(
        `UPDATE profiles
         SET achievements = ?, stats = ?
         WHERE member_id = ?`,
        [JSON.stringify(achievements), JSON.stringify(stats), id]
    );

    saveDatabase();

    res.json({ success: true, message: "Student profile updated." });
});



// Submit an image to the Gallery.
app.post(
    "/api/gallery/upload",
    requireLogin,
    galleryUpload.single("image"),
    (req, res) => {
        try {
            const origin = req.get("origin");
            const expectedOrigin = `${req.protocol}://${req.get("host")}`;

            if (!origin || origin !== expectedOrigin) {
                return res.status(403).json({
                    error: "Invalid request origin."
                });
            }

            if (!req.file) {
                return res.status(400).json({
                    error: "Please select an image."
                });
            }

            const buffer = req.file.buffer;
            let extension;

            // Verify the actual image format.
            if (
                buffer.length >= 3 &&
                buffer[0] === 0xff &&
                buffer[1] === 0xd8 &&
                buffer[2] === 0xff
            ) {
                extension = "jpg";
            } else if (
                buffer.length >= 8 &&
                buffer.subarray(0, 8).equals(
                    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
                )
            ) {
                extension = "png";
            } else if (
                buffer.length >= 12 &&
                buffer.toString("ascii", 0, 4) === "RIFF" &&
                buffer.toString("ascii", 8, 12) === "WEBP"
            ) {
                extension = "webp";
            } else {
                return res.status(400).json({
                    error: "Invalid image file."
                });
            }

            const filename = `${crypto.randomUUID()}.${extension}`;

            const imagePath = path.join(
                __dirname,
                "uploads",
                "gallery",
                filename
            );

            fs.writeFileSync(imagePath, buffer);

            db.run(
                `INSERT INTO gallery (member_id, filename, status)
                 VALUES (?, ?, 'pending')`,
                [req.session.memberId, filename]
            );

            saveDatabase();

            res.json({
                success: true,
                message: "Image submitted! Waiting for admin approval."
            });

        } catch (error) {
            console.error("Gallery upload error:", error);

            res.status(500).json({
                error: "Could not upload your image."
            });
        }
    }
);


// Get approved Gallery images.
app.get("/api/gallery", requireLogin, (req, res) => {
    const statement = db.prepare(`
        SELECT
            gallery.id,
            gallery.member_id,
            gallery.filename,
            gallery.created_at,
            members.full_name
        FROM gallery
        JOIN members ON members.id = gallery.member_id
        WHERE gallery.status = 'approved'
        ORDER BY gallery.created_at DESC
    `);

    const images = [];

    try {
        while (statement.step()) {
            images.push(statement.getAsObject());
        }
    } finally {
        statement.free();
    }

    res.json({ images });
});

// Get the image file.
// Members can see approved images; admins can also see pending ones.
app.get("/api/gallery/image/:id", requireLogin, (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).end();
    }

    const image = getOne(
        "SELECT filename, status FROM gallery WHERE id = ?",
        [id]
    );

    if (!image) {
        return res.status(404).end();
    }

    const member = getOne(
        "SELECT role FROM members WHERE id = ?",
        [req.session.memberId]
    );

    if (
        image.status !== "approved" &&
        (!member || member.role !== "admin")
    ) {
        return res.status(403).end();
    }

    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(image.filename)) {
        return res.status(400).end();
    }

    const imagePath = path.join(
        __dirname,
        "uploads",
        "gallery",
        image.filename
    );

    if (!fs.existsSync(imagePath)) {
        return res.status(404).end();
    }

    res.sendFile(imagePath);
});

// Get your own submissions and their statuses.
app.get("/api/gallery/mine", requireLogin, (req, res) => {
    const statement = db.prepare(`
        SELECT id, status, created_at
        FROM gallery
        WHERE member_id = ?
        ORDER BY created_at DESC
    `);

    const submissions = [];

    try {
        while (statement.step()) {
            submissions.push(statement.getAsObject());
        }
    } finally {
        statement.free();
    }

    res.json({ submissions });
});


// Admin: view all Gallery submissions.
app.get("/api/admin/gallery", requireAdmin, (req, res) => {
    const statement = db.prepare(`
        SELECT
            gallery.id,
            gallery.member_id,
            gallery.filename,
            gallery.status,
            gallery.created_at,
            members.full_name
        FROM gallery
        JOIN members ON members.id = gallery.member_id
        ORDER BY
            CASE gallery.status
                WHEN 'pending' THEN 0
                ELSE 1
            END,
            gallery.created_at DESC
    `);

    const submissions = [];

    try {
        while (statement.step()) {
            submissions.push(statement.getAsObject());
        }
    } finally {
        statement.free();
    }

    res.json({ submissions });
});

// Admin: approve or reject a Gallery submission.
app.put("/api/admin/gallery/:id", requireAdmin, (req, res) => {
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        return res.status(403).json({
            error: "Invalid request origin."
        });
    }

    const id = Number(req.params.id);
    const { status } = req.body || {};

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
            error: "Invalid submission ID."
        });
    }

    if (!["approved", "rejected"].includes(status)) {
        return res.status(400).json({
            error: "Choose approved or rejected."
        });
    }

    const submission = getOne(
        "SELECT id FROM gallery WHERE id = ?",
        [id]
    );

    if (!submission) {
        return res.status(404).json({
            error: "Submission not found."
        });
    }

    db.run(
        "UPDATE gallery SET status = ? WHERE id = ?",
        [status, id]
    );

    saveDatabase();

    res.json({
        success: true,
        message: status === "approved"
            ? "Image approved!"
            : "Image rejected."
    });
});


app.get("/api/crew", requireLogin, (req, res) => {
    const statement = db.prepare(`
        SELECT id, full_name, gender
        FROM members
        ORDER BY id ASC
    `);

    const members = [];

    try {
        while (statement.step()) {
            members.push(statement.getAsObject());
        }
    } finally {
        statement.free();
    }

    res.json({ members });
});


app.get("/api/crew/:id", requireLogin, (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id)) {
        return res.status(400).json({ error: "Invalid member number." });
    }

    const member = getOne(`
        SELECT
            members.id,
            members.full_name,
            members.gender,
            profiles.achievements,
            profiles.stats
        FROM members
        LEFT JOIN profiles ON profiles.member_id = members.id
        WHERE members.id = ?
    `, [id]);

    if (!member) {
        return res.status(404).json({ error: "Member not found." });
    }

    let achievements = [];
    let stats = {};

    try {
        achievements = JSON.parse(member.achievements || "[]");
        stats = JSON.parse(member.stats || "{}");
    } catch {
        console.error("Invalid profile data for member:", id);
    }

    res.json({
        member: {
            id: member.id,
            full_name: member.full_name,
            gender: member.gender,
            achievements,
            stats
        }
    });
});



// Get the class Tier List leaderboard.
app.get("/api/tier-list", requireLogin, (req, res) => {
    const statement = db.prepare(`
        SELECT
            members.id,
            members.full_name,
            tier_list.points
        FROM members
        LEFT JOIN tier_list
            ON tier_list.member_id = members.id
        ORDER BY
            COALESCE(tier_list.points, 0) DESC,
            members.full_name COLLATE NOCASE ASC
    `);

    const rankings = [];

    try {
        while (statement.step()) {
            rankings.push(statement.getAsObject());
        }
    } finally {
        statement.free();
    }

    const leaderboard = rankings.map((member, index) => ({
        id: member.id,
        full_name: member.full_name || "Unnamed Student",
        points: Number(member.points) || 0,
        position: index + 1
    }));

    res.json({ leaderboard });
});


// Admin: add or remove Tier List points.
app.put("/api/admin/tier-list/:id", requireAdmin, (req, res) => {
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        return res.status(403).json({
            error: "Invalid request origin."
        });
    }

    const id = Number(req.params.id);
    const { action, amount } = req.body || {};

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
            error: "Invalid student number."
        });
    }

    if (
        !["add", "remove"].includes(action) ||
        !Number.isFinite(amount) ||
amount <= 0 ||
amount > 10000 ||
! /^\d+(\.\d{1,2})?$/.test(String(amount))
    ) {
        return res.status(400).json({
            error: "Invalid points adjustment."
        });
    }

    const member = getOne(
        "SELECT id FROM members WHERE id = ?",
        [id]
    );

    if (!member) {
        return res.status(404).json({
            error: "Student not found."
        });
    }

    db.run(
        "INSERT OR IGNORE INTO tier_list (member_id, points) VALUES (?, 0)",
        [id]
    );

    const current = getOne(
        "SELECT points FROM tier_list WHERE member_id = ?",
        [id]
    );

    const newPoints = action === "add"
        ? current.points + amount
        : current.points - amount;

    if (newPoints < 0) {
        return res.status(400).json({
            error: "A student's points cannot go below zero."
        });
    }

    db.run(
        "UPDATE tier_list SET points = ? WHERE member_id = ?",
        [newPoints, id]
    );

    saveDatabase();

    res.json({
        success: true,
        message: "Points updated successfully!",
        points: newPoints
    });
});


// ==========================================
// ASSETS MANAGEMENT
// ==========================================

// ADMIN: UPLOAD AN ASSET
app.post(
    "/api/admin/assets/upload",
    requireAdmin,
    assetsUpload.single("file"),
    (req, res) => {
        try {
            const origin = req.get("origin");
            const expectedOrigin = `${req.protocol}://${req.get("host")}`;

            if (!origin || origin !== expectedOrigin) {
                return res.status(403).json({
                    error: "Invalid request origin."
                });
            }

            const title = typeof req.body.title === "string"
                ? req.body.title.trim()
                : "";

            if (!title || title.length > 100) {
                return res.status(400).json({
                    error: "Enter a title between 1 and 100 characters."
                });
            }

            if (!req.file) {
                return res.status(400).json({
                    error: "Please select a file."
                });
            }

            const buffer = req.file.buffer;
            const mime = req.file.mimetype;

            const extensions = {
                "application/pdf": "pdf",
                "image/jpeg": "jpg",
                "image/png": "png",
                "image/webp": "webp",
                "application/zip": "zip",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
                "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx"
            };

            const extension = extensions[mime];

            if (!extension) {
                return res.status(400).json({
                    error: "Unsupported file type."
                });
            }

            // Verify the file signature.
            let valid = false;

            if (mime === "application/pdf") {
                valid = buffer.toString("ascii", 0, 5) === "%PDF-";
            } else if (mime === "image/jpeg") {
                valid =
                    buffer.length >= 3 &&
                    buffer[0] === 0xff &&
                    buffer[1] === 0xd8 &&
                    buffer[2] === 0xff;
            } else if (mime === "image/png") {
                valid =
                    buffer.length >= 8 &&
                    buffer.subarray(0, 8).equals(
                        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
                    );
            } else if (mime === "image/webp") {
                valid =
                    buffer.length >= 12 &&
                    buffer.toString("ascii", 0, 4) === "RIFF" &&
                    buffer.toString("ascii", 8, 12) === "WEBP";
            } else {
                valid =
                    buffer.length >= 4 &&
                    buffer[0] === 0x50 &&
                    buffer[1] === 0x4b &&
                    buffer[2] === 0x03 &&
                    buffer[3] === 0x04;
            }

            if (!valid) {
                return res.status(400).json({
                    error: "Invalid file contents."
                });
            }

            const filename = `${crypto.randomUUID()}.${extension}`;

            const originalName = path.basename(
                req.file.originalname
            ).replace(/[\r\n\0]/g, "").slice(0, 200);

            const filePath = path.join(
                __dirname,
                "uploads",
                "assets",
                filename
            );

            fs.writeFileSync(filePath, buffer);

            try {
                db.run(
                    `INSERT INTO assets
                    (title, filename, original_name)
                    VALUES (?, ?, ?)`,
                    [title, filename, originalName || `download.${extension}`]
                );

                saveDatabase();
            } catch (error) {
                fs.unlinkSync(filePath);
                throw error;
            }

            res.json({
                success: true,
                message: "Asset uploaded successfully!"
            });

        } catch (error) {
            console.error("Asset upload error:", error);

            res.status(500).json({
                error: "Could not upload the Asset."
            });
        }
    }
);


// STUDENTS: GET AVAILABLE ASSETS
app.get("/api/assets", requireLogin, (req, res) => {
    const statement = db.prepare(`
        SELECT id, title, original_name, created_at
        FROM assets
        ORDER BY created_at DESC
    `);

    const assets = [];

    try {
        while (statement.step()) {
            assets.push(statement.getAsObject());
        }
    } finally {
        statement.free();
    }

    res.json({ assets });
});


// STUDENTS: DOWNLOAD AN ASSET
app.get("/api/assets/download/:id", requireLogin, (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).end();
    }

    const asset = getOne(
        "SELECT filename, original_name FROM assets WHERE id = ?",
        [id]
    );

    if (!asset) {
        return res.status(404).end();
    }

    if (!/^[a-f0-9-]+\.(pdf|jpg|png|webp|zip|docx|xlsx|pptx)$/i.test(asset.filename)) {
        return res.status(400).end();
    }

    const filePath = path.join(
        __dirname,
        "uploads",
        "assets",
        asset.filename
    );

    if (!fs.existsSync(filePath)) {
        return res.status(404).end();
    }

    res.setHeader("X-Content-Type-Options", "nosniff");

    res.download(filePath, asset.original_name);
});


// ADMIN: DELETE AN ASSET
app.delete("/api/admin/assets/:id", requireAdmin, (req, res) => {
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        return res.status(403).json({
            error: "Invalid request origin."
        });
    }

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
            error: "Invalid Asset ID."
        });
    }

    const asset = getOne(
        "SELECT filename FROM assets WHERE id = ?",
        [id]
    );

    if (!asset) {
        return res.status(404).json({
            error: "Asset not found."
        });
    }

    db.run("DELETE FROM assets WHERE id = ?", [id]);

    const filePath = path.join(
        __dirname,
        "uploads",
        "assets",
        asset.filename
    );

    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }

    saveDatabase();

    res.json({
        success: true,
        message: "Asset deleted successfully."
    });
});



// ==========================================
// ACHIEVEMENTS MANAGEMENT
// ==========================================

// STUDENTS: GET ALL CLASS ACHIEVEMENTS
app.get("/api/achievements", requireLogin, (req, res) => {
    const statement = db.prepare(`
        SELECT id, title, description, icon, created_at
        FROM achievements
        ORDER BY id DESC
    `);

    const achievements = [];

    try {
        while (statement.step()) {
            achievements.push(statement.getAsObject());
        }
    } finally {
        statement.free();
    }

    res.json({ achievements });
});


// ADMIN: CREATE AN ACHIEVEMENT
app.post("/api/admin/achievements", requireAdmin, (req, res) => {
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        return res.status(403).json({
            error: "Invalid request origin."
        });
    }

    const { title, description, icon } = req.body || {};

    if (
        typeof title !== "string" ||
        !title.trim() ||
        title.trim().length > 100
    ) {
        return res.status(400).json({
            error: "Enter a title between 1 and 100 characters."
        });
    }

    if (
        description !== undefined &&
        (typeof description !== "string" || description.length > 500)
    ) {
        return res.status(400).json({
            error: "Description must be 500 characters or fewer."
        });
    }

    if (
        icon !== undefined &&
        (typeof icon !== "string" || icon.length > 20)
    ) {
        return res.status(400).json({
            error: "Invalid achievement icon."
        });
    }

    db.run(
        `INSERT INTO achievements (title, description, icon, created_at)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
        [
            title.trim(),
            (description || "").trim(),
            icon || "🏆"
        ]
    );

    saveDatabase();

    res.json({
        success: true,
        message: "Achievement created successfully!",
        id: getOne("SELECT last_insert_rowid() AS id").id
    });
});


// ADMIN: EDIT AN ACHIEVEMENT
app.put("/api/admin/achievements/:id", requireAdmin, (req, res) => {
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        return res.status(403).json({
            error: "Invalid request origin."
        });
    }

    const id = Number(req.params.id);
    const { title, description, icon } = req.body || {};

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
            error: "Invalid achievement ID."
        });
    }

    if (
        typeof title !== "string" ||
        !title.trim() ||
        title.trim().length > 100
    ) {
        return res.status(400).json({
            error: "Enter a valid achievement title."
        });
    }

    if (
        typeof description !== "string" ||
        description.length > 500
    ) {
        return res.status(400).json({
            error: "Invalid achievement description."
        });
    }

    if (
        typeof icon !== "string" ||
        icon.length > 20
    ) {
        return res.status(400).json({
            error: "Invalid achievement icon."
        });
    }

    const achievement = getOne(
        "SELECT id FROM achievements WHERE id = ?",
        [id]
    );

    if (!achievement) {
        return res.status(404).json({
            error: "Achievement not found."
        });
    }

    db.run(
        `UPDATE achievements
         SET title = ?, description = ?, icon = ?
         WHERE id = ?`,
        [title.trim(), description.trim(), icon, id]
    );

    saveDatabase();

    res.json({
        success: true,
        message: "Achievement updated successfully!"
    });
});


// ADMIN: DELETE AN ACHIEVEMENT
app.delete("/api/admin/achievements/:id", requireAdmin, (req, res) => {
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        return res.status(403).json({
            error: "Invalid request origin."
        });
    }

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
            error: "Invalid achievement ID."
        });
    }

    const achievement = getOne(
        "SELECT id FROM achievements WHERE id = ?",
        [id]
    );

    if (!achievement) {
        return res.status(404).json({
            error: "Achievement not found."
        });
    }

    db.run(
        "DELETE FROM achievements WHERE id = ?",
        [id]
    );

    saveDatabase();

    res.json({
        success: true,
        message: "Achievement deleted successfully."
    });
});


// ===============================
// LEARNING API
// ===============================

// Get all Learning videos
app.get("/api/learning", requireLogin, (req, res) => {
    try {
        const result = db.exec(`
            SELECT id, title, subject, teacher, youtube_url
            FROM learning
            ORDER BY id DESC
        `);

        const videos = (result[0]?.values || []).map(row => {
            const videoId = getYouTubeVideoId(row[4]);

            return {
                id: row[0],
                title: row[1],
                subject: row[2],
                teacher: row[3],
                youtube_url: row[4],
                video_id: videoId
            };
        });

        res.json(videos);

    } catch (error) {
        console.error("Learning fetch error:", error);
        res.status(500).json({ message: "Could not load Learning videos." });
    }
});


// Add a Learning video
app.post("/api/admin/learning", requireAdmin, (req, res) => {
    if (!checkOrigin(req, res)) return;

    const { title, subject, teacher, youtube_url } = req.body;

    if (
        typeof title !== "string" ||
        typeof subject !== "string" ||
        typeof teacher !== "string" ||
        typeof youtube_url !== "string"
    ) {
        return res.status(400).json({ message: "Please complete all fields." });
    }

    const cleanTitle = title.trim();
    const cleanSubject = subject.trim();
    const cleanTeacher = teacher.trim();
    const cleanUrl = youtube_url.trim();

    const videoId = getYouTubeVideoId(cleanUrl);

    if (
        !cleanTitle || cleanTitle.length > 100 ||
        !cleanSubject || cleanSubject.length > 100 ||
        !cleanTeacher || cleanTeacher.length > 100 ||
        !videoId
    ) {
        return res.status(400).json({ message: "Invalid information or YouTube URL." });
    }

    try {
        db.run(
            `INSERT INTO learning (title, subject, teacher, youtube_url)
             VALUES (?, ?, ?, ?)`,
            [cleanTitle, cleanSubject, cleanTeacher, cleanUrl]
        );

        saveDatabase();

        res.json({ message: "Learning video added successfully." });

    } catch (error) {
        console.error("Learning add error:", error);
        res.status(500).json({ message: "Could not add the video." });
    }
});


// Edit a Learning video
app.put("/api/admin/learning/:id", requireAdmin, (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);
    const { title, subject, teacher, youtube_url } = req.body;

    if (
        !Number.isInteger(id) || id <= 0 ||
        typeof title !== "string" ||
        typeof subject !== "string" ||
        typeof teacher !== "string" ||
        typeof youtube_url !== "string"
    ) {
        return res.status(400).json({ message: "Invalid information." });
    }

    const cleanTitle = title.trim();
    const cleanSubject = subject.trim();
    const cleanTeacher = teacher.trim();
    const cleanUrl = youtube_url.trim();

    if (
        !cleanTitle || cleanTitle.length > 100 ||
        !cleanSubject || cleanSubject.length > 100 ||
        !cleanTeacher || cleanTeacher.length > 100 ||
        !getYouTubeVideoId(cleanUrl)
    ) {
        return res.status(400).json({ message: "Invalid information or YouTube URL." });
    }

    try {
        const existing = getOne(
            "SELECT id FROM learning WHERE id = ?",
            [id]
        );

        if (!existing) {
            return res.status(404).json({ message: "Video not found." });
        }

        db.run(
            `UPDATE learning
             SET title = ?, subject = ?, teacher = ?, youtube_url = ?
             WHERE id = ?`,
            [cleanTitle, cleanSubject, cleanTeacher, cleanUrl, id]
        );

        saveDatabase();

        res.json({ message: "Learning video updated successfully." });

    } catch (error) {
        console.error("Learning update error:", error);
        res.status(500).json({ message: "Could not update the video." });
    }
});


// Delete a Learning video
app.delete("/api/admin/learning/:id", requireAdmin, (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: "Invalid video ID." });
    }

    try {
        const existing = getOne(
            "SELECT id FROM learning WHERE id = ?",
            [id]
        );

        if (!existing) {
            return res.status(404).json({ message: "Video not found." });
        }

        db.run("DELETE FROM learning WHERE id = ?", [id]);
        saveDatabase();

        res.json({ message: "Learning video deleted successfully." });

    } catch (error) {
        console.error("Learning delete error:", error);
        res.status(500).json({ message: "Could not delete the video." });
    }
});



    app.get("/api/roster/count", (req, res) => {
        const result = getOne("SELECT COUNT(*) AS total FROM members");
        res.json({ total: result.total });
    });

    // ==========================================
// WEBSITE IDEAS API
// ==========================================

// Get the logged-in student's ideas.
app.get("/api/website-ideas", requireLogin, (req, res) => {
    try {
        const result = db.exec(`
            SELECT id, title, description, status, created_at
            FROM website_ideas
            WHERE member_id = ${Number(req.session.memberId)}
            ORDER BY id DESC
        `);

        const ideas = (result[0]?.values || []).map(row => ({
            id: row[0],
            title: row[1],
            description: row[2],
            status: row[3],
            created_at: row[4]
        }));

        res.json(ideas);

    } catch (error) {
        console.error("Website ideas fetch error:", error);
        res.status(500).json({
            message: "Could not load your ideas."
        });
    }
});


// Submit a new website idea.
app.post("/api/website-ideas", requireLogin, (req, res) => {
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        return res.status(403).json({
            message: "Invalid request origin."
        });
    }

    const { title, description } = req.body || {};

    if (
        typeof title !== "string" ||
        typeof description !== "string"
    ) {
        return res.status(400).json({
            message: "Please complete both fields."
        });
    }

    const cleanTitle = title.trim();
    const cleanDescription = description.trim();

    if (
        !cleanTitle ||
        cleanTitle.length > 100 ||
        !cleanDescription ||
        cleanDescription.length > 1000
    ) {
        return res.status(400).json({
            message: "Invalid title or description."
        });
    }

    try {
        db.run(
            `INSERT INTO website_ideas
             (member_id, title, description)
             VALUES (?, ?, ?)`,
            [
                req.session.memberId,
                cleanTitle,
                cleanDescription
            ]
        );

        saveDatabase();

        res.json({
            success: true,
            message: "Your idea has been submitted!"
        });

    } catch (error) {
        console.error("Website idea submission error:", error);

        res.status(500).json({
            message: "Could not submit your idea."
        });
    }
});

// ==========================================
// ADMIN WEBSITE IDEAS API
// ==========================================

// Get all submitted ideas, including the student's name.
app.get("/api/admin/website-ideas", requireAdmin, (req, res) => {
    try {
        const statement = db.prepare(`
            SELECT
                website_ideas.id,
                website_ideas.title,
                website_ideas.description,
                website_ideas.status,
                website_ideas.created_at,
                website_ideas.member_id,
                members.full_name
            FROM website_ideas
            INNER JOIN members
                ON members.id = website_ideas.member_id
            ORDER BY website_ideas.id DESC
        `);

        const ideas = [];

        try {
            while (statement.step()) {
                ideas.push(statement.getAsObject());
            }
        } finally {
            statement.free();
        }

        res.json(ideas);
    } catch (error) {
        console.error("Admin website ideas error:", error);
        res.status(500).json({
            message: "Could not load website ideas."
        });
    }
});

// Change an idea's status.
app.put("/api/admin/website-ideas/:id", requireAdmin, (req, res) => {
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        return res.status(403).json({
            message: "Invalid request origin."
        });
    }

    const id = Number(req.params.id);
    const { status } = req.body || {};

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ message: "Invalid idea ID." });
    }

    if (!["pending", "accepted", "rejected"].includes(status)) {
        return res.status(400).json({ message: "Invalid idea status." });
    }

    try {
        db.run(
            "UPDATE website_ideas SET status = ? WHERE id = ?",
            [status, id]
        );

        if (db.getRowsModified() === 0) {
            return res.status(404).json({
                message: "Idea not found."
            });
        }

        saveDatabase();

        res.json({
            success: true,
            message: "Idea status updated."
        });
    } catch (error) {
        console.error("Website idea update error:", error);
        res.status(500).json({
            message: "Could not update the idea."
        });
    }
});

// Delete an idea.
app.delete("/api/admin/website-ideas/:id", requireAdmin, (req, res) => {
    const origin = req.get("origin");
    const expectedOrigin = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expectedOrigin) {
        return res.status(403).json({
            message: "Invalid request origin."
        });
    }

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ message: "Invalid idea ID." });
    }

    try {
        db.run("DELETE FROM website_ideas WHERE id = ?", [id]);

        if (db.getRowsModified() === 0) {
            return res.status(404).json({
                message: "Idea not found."
            });
        }

        saveDatabase();

        res.json({
            success: true,
            message: "Idea deleted."
        });
    } catch (error) {
        console.error("Website idea deletion error:", error);
        res.status(500).json({
            message: "Could not delete the idea."
        });
    }
});

    app.listen(PORT, () => {
        console.log("--------------------------------");
        console.log("       4MS3 V2 ONLINE");
        console.log("--------------------------------");
        console.log(`Website: http://localhost:${PORT}`);
    });
}

startServer().catch(error => {
    console.error("Could not start 4MS3 V2:", error);
    process.exit(1);
});
