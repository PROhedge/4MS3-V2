require("dotenv").config();

const express = require("express");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const pool = require("./database");

const app = express();
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
    throw new Error("Set a SESSION_SECRET of at least 32 characters.");
}

app.set("trust proxy", 1);

const asyncHandler = fn => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

const galleryUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
            return cb(new Error("Only JPG, PNG and WEBP images are allowed."));
        }
        cb(null, true);
    }
});

const assetsUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 200 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowed = [
            "application/pdf",
            "image/jpeg",
            "image/png",
            "image/webp",
            "application/zip",
            "application/vnd.android.package-archive",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        ];

        const isApk =
    path.extname(file.originalname).toLowerCase() === ".apk";

if (!allowed.includes(file.mimetype) &&
    !(isApk && file.mimetype === "application/octet-stream")) {
    return cb(new Error("File type not supported."));
}
        cb(null, true);
    }
});

function checkOrigin(req, res) {
    const origin = req.get("origin");
    const expected = `${req.protocol}://${req.get("host")}`;

    if (!origin || origin !== expected) {
        res.status(403).json({ message: "Invalid request origin." });
        return false;
    }
    return true;
}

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

async function getOne(sql, params = []) {
    const result = await pool.query(sql, params);
    return result.rows[0] || null;
}

async function getMany(sql, params = []) {
    const result = await pool.query(sql, params);
    return result.rows;
}

// Allow members and guests to access read-only pages.
function requireLogin(req, res, next) {
    if (!req.session.memberId && !req.session.isGuest) {
        return res.status(401).json({
            error: "Please log in first."
        });
    }

    next();
}

// Only real member accounts can perform member actions.
function requireMember(req, res, next) {
    if (req.session.isGuest) {
        return res.status(403).json({
            error: "Guests cannot perform this action. Please log in as a member."
        });
    }

    if (!req.session.memberId) {
        return res.status(401).json({
            error: "Please log in first."
        });
    }

    next();
}


const requireAdmin = asyncHandler(async (req, res, next) => {
    if (!req.session.memberId) {
        return res.status(401).json({
            error: "Please log in first."
        });
    }

    const member = await getOne(
        "SELECT role FROM members WHERE id = $1",
        [req.session.memberId]
    );

    if (!member || member.role !== "admin") {
        return res.status(403).json({
            error: "Admin access required."
        });
    }

    next();
});

function regenerateSession(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(error => error ? reject(error) : resolve());
    });
}

function saveSession(req) {
    return new Promise((resolve, reject) => {
        req.session.save(error => error ? reject(error) : resolve());
    });
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));

app.use(session({
    name: "4ms3.sid",
    store: new PgSession({
        pool,
        tableName: "user_sessions",
        createTableIfMissing: true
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

app.get("/health", (req, res) => {
    res.json({ status: "ok" });
});


// ==========================================
// AUTHENTICATION
// ==========================================

// GUEST LOGIN
app.post("/api/auth/guest", asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    await regenerateSession(req);

    req.session.isGuest = true;
    req.session.cookie.maxAge = 12 * 60 * 60 * 1000;

    await saveSession(req);

    res.json({
        success: true,
        message: "Welcome, Guest!"
    });
}));


app.post("/api/auth/activate", asyncHandler(async (req, res) => {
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

    const member = await getOne(
        `SELECT * FROM members
         WHERE id = $1 AND LOWER(full_name) = LOWER($2)`,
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
        return res.status(401).json({ error: "Invalid activation code." });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await pool.query(
        `UPDATE members
         SET password_hash = $1, activation_hash = NULL
         WHERE id = $2`,
        [passwordHash, member.id]
    );

    await regenerateSession(req);
    req.session.memberId = member.id;
    await saveSession(req);

    res.json({
        success: true,
        message: "Account activated successfully!"
    });
}));

app.post("/api/auth/login", asyncHandler(async (req, res) => {
    const { memberNumber, password } = req.body;

    if (
        !Number.isInteger(Number(memberNumber)) ||
        typeof password !== "string"
    ) {
        return res.status(400).json({ error: "Invalid login details." });
    }

    const member = await getOne(
        `SELECT * FROM members
         WHERE id = $1 AND is_approved = 1`,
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

    await regenerateSession(req);
    req.session.memberId = member.id;
    await saveSession(req);

    res.json({ success: true, message: "Welcome back!" });
}));

app.get("/api/me", requireLogin, asyncHandler(async (req, res) => {

    // Guest account
    if (req.session.isGuest) {
        return res.json({
            loggedIn: true,
            guest: true,
            member: {
                id: null,
                full_name: "Guest",
                gender: null,
                role: "guest"
            }
        });
    }

    // Normal member account
    const member = await getOne(
        `SELECT id, full_name, gender, role
         FROM members WHERE id = $1`,
        [req.session.memberId]
    );

    if (!member) {
        return res.status(401).json({
            error: "Account not found."
        });
    }

    res.json({
        loggedIn: true,
        member
    });
}));

app.post("/api/logout", requireLogin, (req, res) => {
    req.session.destroy(error => {
        if (error) {
            return res.status(500).json({ error: "Logout failed." });
        }
        res.clearCookie("4ms3.sid");
        res.json({ success: true });
    });
});

app.get("/api/admin/check", requireAdmin, (req, res) => {
    res.json({ authorized: true });
});

// ==========================================
// EVENT THEME API
// ==========================================

// Public: Get the currently active theme
app.get("/api/theme", asyncHandler(async (req, res) => {
    const result = await getOne(
        "SELECT active_theme FROM website_theme WHERE id = 1"
    );

    res.json({
        theme: result ? result.active_theme : "default"
    });
}));

// Admin: Change the active website theme
app.put("/api/admin/theme", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const { theme } = req.body || {};

    const allowedThemes = [
        "default",
        "ramadan",
        "eid-fitr",
        "eid-adha",
        "exam"
    ];

    if (!allowedThemes.includes(theme)) {
        return res.status(400).json({
            error: "Invalid theme selected."
        });
    }

    await pool.query(`
        UPDATE website_theme
        SET active_theme = $1,
            updated_at = NOW()
        WHERE id = 1
    `, [theme]);

    res.json({
        success: true,
        theme,
        message: "Website theme updated successfully!"
    });
}));

// ==========================================
// ADMIN: MEMBERS AND PROFILES
// ==========================================

app.get("/api/admin/members", requireAdmin, asyncHandler(async (req, res) => {
    const members = await getMany(`
        SELECT id, full_name, role, is_approved
        FROM members
        ORDER BY id ASC
    `);

    res.json({ members });
}));

app.get("/api/admin/members/:id", requireAdmin, asyncHandler(async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid member number." });
    }

    const member = await getOne(`
        SELECT
            members.id, members.full_name, members.role,
            members.is_approved, profiles.achievements, profiles.stats
        FROM members
        LEFT JOIN profiles ON profiles.member_id = members.id
        WHERE members.id = $1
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
}));

app.put("/api/admin/members/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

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
            key.length > 0 && key.length <= 40 &&
            typeof value === "string" && value.length <= 100
        )
    ) {
        return res.status(400).json({ error: "Invalid statistics." });
    }

    const existing = await getOne(
        "SELECT id FROM members WHERE id = $1",
        [id]
    );

    if (!existing) {
        return res.status(404).json({ error: "Student not found." });
    }

    await pool.query(
        "UPDATE members SET full_name = $1 WHERE id = $2",
        [fullName.trim(), id]
    );

    await pool.query(
        `INSERT INTO profiles (member_id, achievements, stats)
         VALUES ($1, '[]', '{}')
         ON CONFLICT (member_id) DO NOTHING`,
        [id]
    );

    await pool.query(
        `UPDATE profiles
         SET achievements = $1, stats = $2
         WHERE member_id = $3`,
        [JSON.stringify(achievements), JSON.stringify(stats), id]
    );

    res.json({ success: true, message: "Student profile updated." });
}));

// ==========================================
// GALLERY
// ==========================================

app.post(
    "/api/gallery/upload",
    requireMember,
    galleryUpload.single("image"),
    asyncHandler(async (req, res) => {
        if (!checkOrigin(req, res)) return;

        if (!req.file) {
            return res.status(400).json({ error: "Please select an image." });
        }

        const buffer = req.file.buffer;
        let extension;

        if (
            buffer.length >= 3 &&
            buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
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
            return res.status(400).json({ error: "Invalid image file." });
        }

        const filename = `${crypto.randomUUID()}.${extension}`;

        await pool.query(
            `INSERT INTO gallery
             (member_id, filename, status, file_data, mime_type)
             VALUES ($1, $2, 'pending', $3, $4)`,
            [req.session.memberId, filename, buffer, req.file.mimetype]
        );

        res.json({
            success: true,
            message: "Image submitted! Waiting for admin approval."
        });
    })
);

app.get("/api/gallery", requireLogin, asyncHandler(async (req, res) => {
    const images = await getMany(`
        SELECT gallery.id, gallery.member_id, gallery.filename,
               gallery.created_at, members.full_name
        FROM gallery
        JOIN members ON members.id = gallery.member_id
        WHERE gallery.status = 'approved'
        ORDER BY gallery.created_at DESC
    `);

    res.json({ images });
}));

app.get("/api/gallery/image/:id", requireLogin, asyncHandler(async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) return res.status(400).end();

    const image = await getOne(
        `SELECT filename, status, file_data, mime_type
         FROM gallery WHERE id = $1`,
        [id]
    );

    if (!image) return res.status(404).end();

        let isAdmin = false;

    if (!req.session.isGuest) {
        const member = await getOne(
            "SELECT role FROM members WHERE id = $1",
            [req.session.memberId]
        );

        isAdmin = !!member && member.role === "admin";
    }

    if (image.status !== "approved" && !isAdmin) {
        return res.status(403).end();
    }

    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(image.filename)) {
        return res.status(400).end();
    }

    if (!image.file_data) return res.status(404).end();

    res.type(image.mime_type || "application/octet-stream");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(image.file_data);
}));

app.get("/api/gallery/mine", requireMember, asyncHandler(async (req, res) => {
    const submissions = await getMany(`
        SELECT id, status, created_at
        FROM gallery
        WHERE member_id = $1
        ORDER BY created_at DESC
    `, [req.session.memberId]);

    res.json({ submissions });
}));

app.get("/api/admin/gallery", requireAdmin, asyncHandler(async (req, res) => {
    const submissions = await getMany(`
        SELECT gallery.id, gallery.member_id, gallery.filename,
               gallery.status, gallery.created_at, members.full_name
        FROM gallery
        JOIN members ON members.id = gallery.member_id
        ORDER BY
            CASE gallery.status WHEN 'pending' THEN 0 ELSE 1 END,
            gallery.created_at DESC
    `);

    res.json({ submissions });
}));

app.put("/api/admin/gallery/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);
    const { status } = req.body || {};

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid submission ID." });
    }

    if (!["approved", "rejected"].includes(status)) {
        return res.status(400).json({ error: "Choose approved or rejected." });
    }

    const result = await pool.query(
        "UPDATE gallery SET status = $1 WHERE id = $2",
        [status, id]
    );

    if (!result.rowCount) {
        return res.status(404).json({ error: "Submission not found." });
    }

    res.json({
        success: true,
        message: status === "approved" ? "Image approved!" : "Image rejected."
    });
}));
// ==========================================
// CREW
// ==========================================

app.get("/api/crew", requireLogin, asyncHandler(async (req, res) => {
    const members = await getMany(`
        SELECT id, full_name, gender
        FROM members
        ORDER BY id ASC
    `);

    res.json({ members });
}));

app.get("/api/crew/:id", requireLogin, asyncHandler(async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id)) {
        return res.status(400).json({ error: "Invalid member number." });
    }

    const member = await getOne(`
        SELECT members.id, members.full_name, members.gender,
               profiles.achievements, profiles.stats
        FROM members
        LEFT JOIN profiles ON profiles.member_id = members.id
        WHERE members.id = $1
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
}));

// ==========================================
// TIER LIST
// ==========================================

app.get("/api/tier-list", requireLogin, asyncHandler(async (req, res) => {
    const rankings = await getMany(`
        SELECT members.id, members.full_name, tier_list.points
        FROM members
        LEFT JOIN tier_list ON tier_list.member_id = members.id
        ORDER BY
            COALESCE(tier_list.points, 0) DESC,
            LOWER(members.full_name) ASC
    `);

    const leaderboard = rankings.map((member, index) => ({
        id: member.id,
        full_name: member.full_name || "Unnamed Student",
        points: Number(member.points) || 0,
        position: index + 1
    }));

    res.json({ leaderboard });
}));

app.put("/api/admin/tier-list/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);
    const { action, amount } = req.body || {};

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid student number." });
    }

    if (
        !["add", "remove"].includes(action) ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        amount > 10000 ||
        !/^\d+(\.\d{1,2})?$/.test(String(amount))
    ) {
        return res.status(400).json({ error: "Invalid points adjustment." });
    }

    const member = await getOne(
        "SELECT id FROM members WHERE id = $1",
        [id]
    );

    if (!member) {
        return res.status(404).json({ error: "Student not found." });
    }

    await pool.query(
        `INSERT INTO tier_list (member_id, points)
         VALUES ($1, 0)
         ON CONFLICT (member_id) DO NOTHING`,
        [id]
    );

    const current = await getOne(
        "SELECT points FROM tier_list WHERE member_id = $1",
        [id]
    );

    const newPoints = action === "add"
        ? Number(current.points) + amount
        : Number(current.points) - amount;

    if (newPoints < 0) {
        return res.status(400).json({
            error: "A student's points cannot go below zero."
        });
    }

    await pool.query(
        "UPDATE tier_list SET points = $1 WHERE member_id = $2",
        [newPoints, id]
    );

    res.json({
        success: true,
        message: "Points updated successfully!",
        points: newPoints
    });
}));

// ==========================================
// ASSETS
// ==========================================

app.post(
    "/api/admin/assets/upload",
    requireAdmin,
    assetsUpload.single("file"),
    asyncHandler(async (req, res) => {
        if (!checkOrigin(req, res)) return;

        const title = typeof req.body.title === "string"
            ? req.body.title.trim()
            : "";

        if (!title || title.length > 100) {
            return res.status(400).json({
                error: "Enter a title between 1 and 100 characters."
            });
        }

        if (!req.file) {
            return res.status(400).json({ error: "Please select a file." });
        }

        const buffer = req.file.buffer;
        const isApk =
    path.extname(req.file.originalname).toLowerCase() === ".apk";

const mime = isApk
    ? "application/vnd.android.package-archive"
    : req.file.mimetype;

        const extensions = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "application/zip": "zip",
    "application/vnd.android.package-archive": "apk",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx"
};

        const extension = extensions[mime];

        if (!extension) {
            return res.status(400).json({ error: "Unsupported file type." });
        }

        let valid = false;

        if (mime === "application/pdf") {
            valid = buffer.toString("ascii", 0, 5) === "%PDF-";
        } else if (mime === "image/jpeg") {
            valid = buffer.length >= 3 &&
                buffer[0] === 0xff &&
                buffer[1] === 0xd8 &&
                buffer[2] === 0xff;
        } else if (mime === "image/png") {
            valid = buffer.length >= 8 &&
                buffer.subarray(0, 8).equals(
                    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
                );
        } else if (mime === "image/webp") {
            valid = buffer.length >= 12 &&
                buffer.toString("ascii", 0, 4) === "RIFF" &&
                buffer.toString("ascii", 8, 12) === "WEBP";
        } else {
            valid = buffer.length >= 4 &&
                buffer[0] === 0x50 &&
                buffer[1] === 0x4b &&
                buffer[2] === 0x03 &&
                buffer[3] === 0x04;
        }

        if (!valid) {
            return res.status(400).json({ error: "Invalid file contents." });
        }

        const filename = `${crypto.randomUUID()}.${extension}`;

        const originalName = path.basename(req.file.originalname)
            .replace(/[\r\n\0]/g, "")
            .slice(0, 200);

        await pool.query(
            `INSERT INTO assets
             (title, filename, original_name, file_data, mime_type)
             VALUES ($1, $2, $3, $4, $5)`,
            [
                title,
                filename,
                originalName || `download.${extension}`,
                buffer,
                mime
            ]
        );

        res.json({
            success: true,
            message: "Asset uploaded successfully!"
        });
    })
);

app.get("/api/assets", requireLogin, asyncHandler(async (req, res) => {
    const assets = await getMany(`
        SELECT id, title, original_name, created_at
        FROM assets
        ORDER BY created_at DESC
    `);

    res.json({ assets });
}));

app.get("/api/assets/download/:id", requireLogin, asyncHandler(async (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) return res.status(400).end();

    const asset = await getOne(
        `SELECT filename, original_name, file_data, mime_type
         FROM assets WHERE id = $1`,
        [id]
    );

    if (!asset) return res.status(404).end();

    if (!/^[a-f0-9-]+\.(pdf|jpg|png|webp|zip|apk|docx|xlsx|pptx)$/i.test(asset.filename)) {
        return res.status(400).end();
    }

    if (!asset.file_data) return res.status(404).end();

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.type(asset.mime_type || "application/octet-stream");
    res.attachment(asset.original_name || "download");
    res.send(asset.file_data);
}));

app.delete("/api/admin/assets/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid Asset ID." });
    }

    const result = await pool.query(
        "DELETE FROM assets WHERE id = $1",
        [id]
    );

    if (!result.rowCount) {
        return res.status(404).json({ error: "Asset not found." });
    }

    res.json({
        success: true,
        message: "Asset deleted successfully."
    });
}));

// ==========================================
// ACHIEVEMENTS
// ==========================================

app.get("/api/achievements", requireLogin, asyncHandler(async (req, res) => {
    const achievements = await getMany(`
        SELECT id, title, description, icon, created_at
        FROM achievements
        ORDER BY id DESC
    `);

    res.json({ achievements });
}));

app.post("/api/admin/achievements", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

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
        return res.status(400).json({ error: "Invalid achievement icon." });
    }

    const result = await pool.query(
        `INSERT INTO achievements (title, description, icon, created_at)
         VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
         RETURNING id`,
        [title.trim(), (description || "").trim(), icon || "🏆"]
    );

    res.json({
        success: true,
        message: "Achievement created successfully!",
        id: result.rows[0].id
    });
}));

app.put("/api/admin/achievements/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);
    const { title, description, icon } = req.body || {};

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid achievement ID." });
    }

    if (
        typeof title !== "string" ||
        !title.trim() ||
        title.trim().length > 100
    ) {
        return res.status(400).json({ error: "Enter a valid achievement title." });
    }

    if (typeof description !== "string" || description.length > 500) {
        return res.status(400).json({ error: "Invalid achievement description." });
    }

    if (typeof icon !== "string" || icon.length > 20) {
        return res.status(400).json({ error: "Invalid achievement icon." });
    }

    const result = await pool.query(
        `UPDATE achievements
         SET title = $1, description = $2, icon = $3
         WHERE id = $4`,
        [title.trim(), description.trim(), icon, id]
    );

    if (!result.rowCount) {
        return res.status(404).json({ error: "Achievement not found." });
    }

    res.json({
        success: true,
        message: "Achievement updated successfully!"
    });
}));

app.delete("/api/admin/achievements/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid achievement ID." });
    }

    const result = await pool.query(
        "DELETE FROM achievements WHERE id = $1",
        [id]
    );

    if (!result.rowCount) {
        return res.status(404).json({ error: "Achievement not found." });
    }

    res.json({
        success: true,
        message: "Achievement deleted successfully."
    });
}));

// ==========================================
// LEARNING
// ==========================================

app.get("/api/learning", requireLogin, asyncHandler(async (req, res) => {
    const rows = await getMany(`
        SELECT id, title, subject, teacher, youtube_url
        FROM learning
        ORDER BY id DESC
    `);

    const videos = rows.map(row => ({
        ...row,
        video_id: getYouTubeVideoId(row.youtube_url)
    }));

    res.json(videos);
}));

app.post("/api/admin/learning", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const { title, subject, teacher, youtube_url } = req.body || {};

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

    if (
        !cleanTitle || cleanTitle.length > 100 ||
        !cleanSubject || cleanSubject.length > 100 ||
        !cleanTeacher || cleanTeacher.length > 100 ||
        !getYouTubeVideoId(cleanUrl)
    ) {
        return res.status(400).json({
            message: "Invalid information or YouTube URL."
        });
    }

    await pool.query(
        `INSERT INTO learning (title, subject, teacher, youtube_url)
         VALUES ($1, $2, $3, $4)`,
        [cleanTitle, cleanSubject, cleanTeacher, cleanUrl]
    );

    res.json({ message: "Learning video added successfully." });
}));

app.put("/api/admin/learning/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);
    const { title, subject, teacher, youtube_url } = req.body || {};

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
        return res.status(400).json({
            message: "Invalid information or YouTube URL."
        });
    }

    const result = await pool.query(
        `UPDATE learning
         SET title = $1, subject = $2, teacher = $3, youtube_url = $4
         WHERE id = $5`,
        [cleanTitle, cleanSubject, cleanTeacher, cleanUrl, id]
    );

    if (!result.rowCount) {
        return res.status(404).json({ message: "Video not found." });
    }

    res.json({ message: "Learning video updated successfully." });
}));

app.delete("/api/admin/learning/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: "Invalid video ID." });
    }

    const result = await pool.query(
        "DELETE FROM learning WHERE id = $1",
        [id]
    );

    if (!result.rowCount) {
        return res.status(404).json({ message: "Video not found." });
    }

    res.json({ message: "Learning video deleted successfully." });
}));

// ==========================================
// ROSTER COUNT
// ==========================================

app.get("/api/roster/count", asyncHandler(async (req, res) => {
    const result = await getOne("SELECT COUNT(*) AS total FROM members");
    res.json({ total: Number(result.total) });
}));

// ==========================================
// WEBSITE IDEAS
// ==========================================

app.get("/api/website-ideas", requireMember, asyncHandler(async (req, res) => {
    const ideas = await getMany(`
        SELECT id, title, description, status, created_at
        FROM website_ideas
        WHERE member_id = $1
        ORDER BY id DESC
    `, [req.session.memberId]);

    res.json(ideas);
}));

app.post("/api/website-ideas", requireMember, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const { title, description } = req.body || {};

    if (typeof title !== "string" || typeof description !== "string") {
        return res.status(400).json({
            message: "Please complete both fields."
        });
    }

    const cleanTitle = title.trim();
    const cleanDescription = description.trim();

    if (
        !cleanTitle || cleanTitle.length > 100 ||
        !cleanDescription || cleanDescription.length > 1000
    ) {
        return res.status(400).json({
            message: "Invalid title or description."
        });
    }

    await pool.query(
        `INSERT INTO website_ideas (member_id, title, description)
         VALUES ($1, $2, $3)`,
        [req.session.memberId, cleanTitle, cleanDescription]
    );

    res.json({
        success: true,
        message: "Your idea has been submitted!"
    });
}));

app.get("/api/admin/website-ideas", requireAdmin, asyncHandler(async (req, res) => {
    const ideas = await getMany(`
        SELECT
            website_ideas.id,
            website_ideas.title,
            website_ideas.description,
            website_ideas.status,
            website_ideas.created_at,
            website_ideas.member_id,
            members.full_name
        FROM website_ideas
        INNER JOIN members ON members.id = website_ideas.member_id
        ORDER BY website_ideas.id DESC
    `);

    res.json(ideas);
}));

app.put("/api/admin/website-ideas/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);
    const { status } = req.body || {};

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ message: "Invalid idea ID." });
    }

    if (!["pending", "accepted", "rejected"].includes(status)) {
        return res.status(400).json({ message: "Invalid idea status." });
    }

    const result = await pool.query(
        "UPDATE website_ideas SET status = $1 WHERE id = $2",
        [status, id]
    );

    if (!result.rowCount) {
        return res.status(404).json({ message: "Idea not found." });
    }

    res.json({ success: true, message: "Idea status updated." });
}));

app.delete("/api/admin/website-ideas/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ message: "Invalid idea ID." });
    }

    const result = await pool.query(
        "DELETE FROM website_ideas WHERE id = $1",
        [id]
    );

    if (!result.rowCount) {
        return res.status(404).json({ message: "Idea not found." });
    }

    res.json({ success: true, message: "Idea deleted." });
}));

// ==========================================
// CLASS CHAT API
// ==========================================

// Load chat history (members only)
app.get("/api/chat/messages", requireMember, asyncHandler(async (req, res) => {
    const result = await pool.query(`
        SELECT
            chat_messages.id,
            chat_messages.message,
            chat_messages.created_at,
            members.id AS member_id,
            members.full_name,
            members.gender
        FROM chat_messages
        INNER JOIN members
            ON members.id = chat_messages.member_id
        WHERE chat_messages.created_at >= NOW() - INTERVAL '7 days'
        ORDER BY chat_messages.created_at ASC
        LIMIT 300
    `);

    res.json({ success: true, messages: result.rows });
}));

// Send a message (members only)
app.post("/api/chat/messages", requireMember, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const message = typeof req.body.message === "string"
        ? req.body.message.trim()
        : "";

    if (!message) {
        return res.status(400).json({ error: "Message cannot be empty." });
    }

    if (message.length > 1000) {
        return res.status(400).json({
            error: "Messages cannot exceed 1000 characters."
        });
    }

    const result = await pool.query(`
        INSERT INTO chat_messages (member_id, message)
        VALUES ($1, $2)
        RETURNING id, message, created_at
    `, [req.session.memberId, message]);

    const member = await getOne(`
        SELECT id, full_name, gender
        FROM members
        WHERE id = $1
    `, [req.session.memberId]);

    res.status(201).json({
        success: true,
        message: {
            ...result.rows[0],
            member_id: member.id,
            full_name: member.full_name,
            gender: member.gender
        }
    });
}));

// Delete a message (administrators only)
app.delete("/api/admin/chat/messages/:id", requireAdmin, asyncHandler(async (req, res) => {
    if (!checkOrigin(req, res)) return;

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid message ID." });
    }

    const result = await pool.query(
        "DELETE FROM chat_messages WHERE id = $1",
        [id]
    );

    if (!result.rowCount) {
        return res.status(404).json({ error: "Message not found." });
    }

    res.json({
        success: true,
        message: "Chat message deleted."
    });
}));


// ==========================================
// AUTOMATIC CHAT MESSAGE ARCHIVING
// ==========================================

async function archiveExpiredChatMessages() {
    const result = await pool.query(`
        WITH expired AS (
            SELECT
                cm.id,
                cm.member_id,
                m.full_name,
                m.gender,
                cm.message,
                cm.created_at
            FROM chat_messages cm
            INNER JOIN members m
                ON m.id = cm.member_id
            WHERE cm.created_at < NOW() - INTERVAL '7 days'
        ),
        archived AS (
            INSERT INTO chat_message_archives (
                original_message_id,
                member_id,
                full_name,
                gender,
                message,
                created_at
            )
            SELECT
                id,
                member_id,
                full_name,
                gender,
                message,
                created_at
            FROM expired
            ON CONFLICT (original_message_id)
            DO UPDATE SET
                original_message_id = EXCLUDED.original_message_id
            RETURNING original_message_id
        ),
        deleted AS (
            DELETE FROM chat_messages cm
            USING archived a
            WHERE cm.id = a.original_message_id
            RETURNING cm.id
        )
        SELECT COUNT(*)::int AS archived_count
        FROM deleted;
    `);

    const count = result.rows[0].archived_count;

    if (count > 0) {
        console.log(`Chat Archive: ${count} message(s) archived.`);
    }

    return count;
}


// ==========================================
// ADMIN: CHAT MESSAGE ARCHIVES
// ==========================================

// View archived messages
app.get(
    "/api/admin/chat/archives",
    requireAdmin,
    asyncHandler(async (req, res) => {
        const result = await pool.query(`
            SELECT
                id,
                original_message_id,
                member_id,
                full_name,
                gender,
                message,
                created_at,
                archived_at
            FROM chat_message_archives
            ORDER BY created_at DESC
            LIMIT 500
        `);

        res.json({
            success: true,
            archives: result.rows
        });
    })
);

// Download all archived messages as JSON
app.get(
    "/api/admin/chat/archives/download",
    requireAdmin,
    asyncHandler(async (req, res) => {
        const result = await pool.query(`
            SELECT
                original_message_id,
                member_id,
                full_name,
                gender,
                message,
                created_at,
                archived_at
            FROM chat_message_archives
            ORDER BY created_at ASC
        `);

        const archive = {
            exported_at: new Date().toISOString(),
            total_messages: result.rowCount,
            messages: result.rows
        };

        res.setHeader(
            "Content-Type",
            "application/json; charset=utf-8"
        );

        res.setHeader(
            "Content-Disposition",
            'attachment; filename="4MS3-chat-archive.json"'
        );

        res.send(JSON.stringify(archive, null, 2));
    })
);


// ==========================================
// ERROR HANDLING AND STARTUP
// ==========================================

app.use((error, req, res, next) => {
    console.error("Server error:", error);

    if (error instanceof multer.MulterError) {
        return res.status(400).json({
            error: error.code === "LIMIT_FILE_SIZE"
                ? "The selected file is too large."
                : "Upload error."
        });
    }

    if (error.message === "Only JPG, PNG and WEBP images are allowed.") {
        return res.status(400).json({ error: error.message });
    }

    if (error.message === "File type not supported.") {
        return res.status(400).json({ error: error.message });
    }

    res.status(500).json({ error: "An unexpected server error occurred." });
});

async function startServer() {
    await pool.query("SELECT 1");

        // ==========================================
    // EVENT THEME DATABASE
    // ==========================================

    await pool.query(`
        CREATE TABLE IF NOT EXISTS website_theme (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            active_theme TEXT NOT NULL DEFAULT 'default'
                CHECK (active_theme IN (
                    'default',
                    'ramadan',
                    'eid-fitr',
                    'eid-adha',
                    'exam'
                )),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);

    await pool.query(`
        INSERT INTO website_theme (id, active_theme)
        VALUES (1, 'default')
        ON CONFLICT (id) DO NOTHING;
    `);

    console.log("Event Theme database ready.");

    // ==========================================
    // CLASS CHAT DATABASE
    // ==========================================

    await pool.query(`
        CREATE TABLE IF NOT EXISTS chat_messages (
            id SERIAL PRIMARY KEY,
            member_id INTEGER NOT NULL
                REFERENCES members(id) ON DELETE CASCADE,
            message TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS
        idx_chat_messages_created_at
        ON chat_messages(created_at);
    `);

// ==========================================
// CLASS CHAT ARCHIVE DATABASE
// ==========================================

await pool.query(`
    CREATE TABLE IF NOT EXISTS chat_message_archives (
        id SERIAL PRIMARY KEY,
        original_message_id INTEGER NOT NULL UNIQUE,
        member_id INTEGER,
        full_name TEXT NOT NULL,
        gender TEXT,
        message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL,
        archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
`);

await pool.query(`
    CREATE INDEX IF NOT EXISTS
    idx_chat_archives_created_at
    ON chat_message_archives(created_at);
`);

console.log("Class Chat archive database ready.");


    console.log("Class Chat database ready.");


    // Archive expired chat messages once every hour.
    await archiveExpiredChatMessages();

    setInterval(async () => {
        try {
            await archiveExpiredChatMessages();
        } catch (error) {
            console.error("Automatic chat archiving failed:", error);
        }
    }, 60 * 60 * 1000);


    app.listen(PORT, () => {
        console.log("--------------------------------");
        console.log("       4MS3 V2 ONLINE");
        console.log("--------------------------------");
        console.log(`Website: http://localhost:${PORT}`);
        console.log("Database: PostgreSQL");
    });
}

startServer().catch(error => {
    console.error("Could not start 4MS3 V2:", error);
    process.exit(1);
});