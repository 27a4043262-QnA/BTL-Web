"use strict";

require("dotenv").config();

const path = require("node:path");
const fs = require("node:fs");

const express = require("express");
const session = require("express-session");
const SQLiteStore = require("better-sqlite3-session-store")(session);
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const passport = require("passport");
const crypto = require("node:crypto");
const nodemailer = require("nodemailer");

const { Strategy: GoogleStrategy } =
    require("passport-google-oauth20");

const { rateLimit } = require("express-rate-limit");
const helmet = require("helmet");
const learningRoutes = require("./routes/learning.routes");

// =====================================
// 1. KHỞI TẠO EXPRESS
// =====================================

const app = express();

const root = path.resolve(__dirname, "..");

const courseDetailsPath = path.join(root, "assets", "data", "course-details.json");
const advisingQuestionBankPath = path.join(__dirname, "advising-question-bank.json");
const advisingQuestionBank = JSON.parse(fs.readFileSync(advisingQuestionBankPath, "utf8"));
const advisingResourceMapPath = path.join(__dirname, "advising-resource-map.json");
const advisingResourceMap = fs.existsSync(advisingResourceMapPath)
    ? JSON.parse(fs.readFileSync(advisingResourceMapPath, "utf8"))
    : {};
const courseDetails = JSON.parse(fs.readFileSync(courseDetailsPath, "utf8"));

function buildLearningResourceIndex() {
    const index = new Map();
    const available = url => Boolean(url && fs.existsSync(path.join(root, url.replace(/^\//, ""))));
    for (const course of Array.isArray(courseDetails) ? courseDetails : []) {
        if (!course?.id || !Array.isArray(course.chapters)) continue;
        course.chapters.forEach((chapter, chapterIndex) => {
            (Array.isArray(chapter.lessons) ? chapter.lessons : []).forEach((lesson, lessonIndex) => {
                const key = `${course.id}-C${String(chapterIndex + 1).padStart(2, "0")}-B${String(lessonIndex + 1).padStart(2, "0")}`;
                const videoUrl = lesson.video?.localUrl;
                const safePdf = value => /^\.\.\/assets\/materials\/[A-Za-z0-9_-]+\.pdf$/.test(value || "") ? value : "";
                index.set(key, {
                    key, courseCode: course.id,
                    chapterTitle: String(chapter.title || ""), lessonTitle: String(lesson.title || ""),
                    resources: [
                        /^\.\.\/assets\/videos\/[A-Za-z0-9_-]+\.mp4$/.test(videoUrl || "") ? { title: `${lesson.title} · Video`, kind: "video", url: videoUrl.replace(/^\.\./, "") } : null,
                        safePdf(lesson.theoryPdf) ? { title: `${lesson.title} · Lý thuyết (PDF)`, kind: "pdf", url: safePdf(lesson.theoryPdf).replace(/^\.\./, "") } : null,
                        safePdf(lesson.exercisePdf) ? { title: `${lesson.title} · Bài tập (PDF)`, kind: "pdf", url: safePdf(lesson.exercisePdf).replace(/^\.\./, "") } : null,
                        safePdf(lesson.answerPdf) ? { title: `${lesson.title} · Đáp án (PDF)`, kind: "pdf", url: safePdf(lesson.answerPdf).replace(/^\.\./, "") } : null
                    ].filter(item => item && available(item.url))
                });
            });
        });
    }
    return index;
}

const learningResourceIndex = buildLearningResourceIndex();

const dataDir = path.join(__dirname, "data");

fs.mkdirSync(dataDir, { recursive: true });

// =====================================
// 2. KHỞI TẠO DATABASE
// =====================================

const db = new Database(
    path.join(dataDir, "users.sqlite")
);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
    CREATE TABLE IF NOT EXISTS users (

        id INTEGER PRIMARY KEY AUTOINCREMENT,

        fullname TEXT NOT NULL,

        email TEXT UNIQUE,

        phone TEXT UNIQUE,

        password_hash TEXT,

        google_id TEXT UNIQUE,

        created_at TEXT NOT NULL
            DEFAULT (datetime('now')),

        CHECK (
            email IS NOT NULL
            OR phone IS NOT NULL
        ),

        CHECK (
            password_hash IS NOT NULL
            OR google_id IS NOT NULL
        )
    );
`);

// =====================================
// AUTH VERSION - VÔ HIỆU HÓA PHIÊN CŨ
// =====================================

const userColumns = db.prepare(
    "PRAGMA table_info(users)"
).all();

if (!userColumns.some(col => col.name === "auth_version")) {

    db.exec(`
        ALTER TABLE users
        ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 0;
    `);
}

if (!userColumns.some(col => col.name === "role")) {
    db.exec(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'student'`);
}

// =====================================
// BẢNG LƯU THÔNG TIN HỒ SƠ CÁ NHÂN
// =====================================

db.exec(`
    CREATE TABLE IF NOT EXISTS user_profiles (
        user_id INTEGER PRIMARY KEY,
        birth_date TEXT,
        gender TEXT,
        address TEXT,
        major TEXT NOT NULL DEFAULT 'Hệ thống thông tin quản lý',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),

        FOREIGN KEY (user_id)
            REFERENCES users(id)
            ON DELETE CASCADE
    );

    UPDATE user_profiles
    SET major = 'Hệ thống thông tin quản lý'
    WHERE major IS NULL OR TRIM(major) = '';
`);

// =====================================
// TẠO BẢNG TOKEN KHÔI PHỤC MẬT KHẨU
// =====================================

db.exec(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (

        id INTEGER PRIMARY KEY AUTOINCREMENT,

        user_id INTEGER NOT NULL,

        token_hash TEXT NOT NULL UNIQUE,

        expires_at INTEGER NOT NULL,

        created_at INTEGER NOT NULL,

        FOREIGN KEY (user_id)
            REFERENCES users(id)
            ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_password_reset_user
    ON password_reset_tokens(user_id);

    CREATE TABLE IF NOT EXISTS student_forecasts (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        forecast_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_forecasts_user_created
    ON student_forecasts(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS advising_sessions (
        user_id INTEGER PRIMARY KEY,
        state_json TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS advising_test_results (
        user_id INTEGER NOT NULL,
        forecast_id TEXT NOT NULL,
        course_key TEXT NOT NULL,
        answers_json TEXT NOT NULL,
        result_json TEXT NOT NULL,
        submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY(user_id, forecast_id, course_key),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (forecast_id) REFERENCES student_forecasts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS advising_test_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        forecast_id TEXT NOT NULL,
        course_key TEXT NOT NULL,
        answers_json TEXT NOT NULL,
        result_json TEXT NOT NULL,
        submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (forecast_id) REFERENCES student_forecasts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS advising_generated_question_banks (
        course_code TEXT PRIMARY KEY,
        course_name TEXT NOT NULL,
        bank_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS advising_chat_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
        message TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_advising_chat_user_id
    ON advising_chat_messages(user_id, id DESC);

    CREATE TABLE IF NOT EXISTS student_progress (
        user_id INTEGER PRIMARY KEY,
        roadmap_json TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS mentor_assignments (
        student_id INTEGER PRIMARY KEY,
        mentor_id INTEGER NOT NULL,
        assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (mentor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS advising_roadmaps (
        id TEXT PRIMARY KEY,
        student_id INTEGER NOT NULL,
        forecast_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        parent_id TEXT,
        status TEXT NOT NULL CHECK(status IN ('active', 'offered', 'accepted', 'rejected', 'archived')),
        roadmap_json TEXT NOT NULL,
        mentor_id INTEGER,
        mentor_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        reviewed_at TEXT,
        UNIQUE(student_id, forecast_id, version),
        FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (forecast_id) REFERENCES student_forecasts(id) ON DELETE CASCADE,
        FOREIGN KEY (parent_id) REFERENCES advising_roadmaps(id) ON DELETE SET NULL,
        FOREIGN KEY (mentor_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_roadmaps_student_created
    ON advising_roadmaps(student_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS mentor_goal_assessments (
        roadmap_id TEXT PRIMARY KEY,
        student_id INTEGER NOT NULL,
        mentor_id INTEGER NOT NULL,
        feasibility TEXT NOT NULL CHECK(feasibility IN ('on_track', 'at_risk', 'unlikely')),
        recommendation TEXT NOT NULL CHECK(recommendation IN ('adjust_future', 'lower_target')),
        rationale TEXT NOT NULL,
        proposed_target_gpa REAL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        dismissed_at TEXT,
        FOREIGN KEY (roadmap_id) REFERENCES advising_roadmaps(id) ON DELETE CASCADE,
        FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (mentor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS mentor_learning_resources (
        id TEXT PRIMARY KEY,
        mentor_id INTEGER NOT NULL,
        course_code TEXT NOT NULL,
        topic_name TEXT NOT NULL,
        title TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('pdf', 'video', 'link')),
        url TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (mentor_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_mentor_resources_course_topic
    ON mentor_learning_resources(course_code, topic_name);

    CREATE TABLE IF NOT EXISTS progress_task_submissions (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        roadmap_id TEXT NOT NULL,
        task_id TEXT NOT NULL,
        task_title TEXT NOT NULL,
        course_code TEXT NOT NULL DEFAULT '',
        topic_name TEXT NOT NULL DEFAULT '',
        response_text TEXT NOT NULL DEFAULT '',
        artifact_url TEXT NOT NULL DEFAULT '',
        file_data BLOB,
        file_name TEXT NOT NULL DEFAULT '',
        file_mime TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted', 'accepted', 'revision_requested')),
        score INTEGER,
        mentor_feedback TEXT NOT NULL DEFAULT '',
        submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
        reviewed_at TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_progress_submissions_student_task
        ON progress_task_submissions(user_id, roadmap_id, task_id, submitted_at DESC);

    CREATE TABLE IF NOT EXISTS progress_learning_quizzes (
        id TEXT PRIMARY KEY,
        course_code TEXT NOT NULL,
        topic_key TEXT NOT NULL,
        topic_name TEXT NOT NULL,
        questions_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(course_code, topic_key)
    );
    CREATE TABLE IF NOT EXISTS progress_learning_attempts (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        roadmap_id TEXT NOT NULL,
        task_id TEXT NOT NULL,
        score INTEGER NOT NULL,
        correct_count INTEGER NOT NULL,
        total_count INTEGER NOT NULL,
        answers_json TEXT NOT NULL,
        weak_areas_json TEXT NOT NULL DEFAULT '[]',
        alert_status TEXT NOT NULL DEFAULT 'not_required' CHECK(alert_status IN ('not_required', 'pending', 'reviewed')),
        mentor_note TEXT NOT NULL DEFAULT '',
        submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
        reviewed_at TEXT,
        FOREIGN KEY (quiz_id) REFERENCES progress_learning_quizzes(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_progress_learning_attempts_student
        ON progress_learning_attempts(user_id, roadmap_id, task_id, submitted_at DESC);
`);

const goalAssessmentColumns = new Set(db.prepare("PRAGMA table_info(mentor_goal_assessments)").all().map(column => column.name));
if (!goalAssessmentColumns.has("dismissed_at")) {
    db.exec("ALTER TABLE mentor_goal_assessments ADD COLUMN dismissed_at TEXT");
}

// Add task-level targeting to existing mentor resources without deleting legacy rows.
const mentorResourceColumns = new Set(db.prepare("PRAGMA table_info(mentor_learning_resources)").all().map(column => column.name));
for (const [column, definition] of [
    ["student_id", "INTEGER NOT NULL DEFAULT 0"],
    ["roadmap_id", "TEXT NOT NULL DEFAULT ''"],
    ["task_id", "TEXT NOT NULL DEFAULT ''"],
    ["task_title", "TEXT NOT NULL DEFAULT ''"],
    ["stage_title", "TEXT NOT NULL DEFAULT ''"]
]) {
    if (!mentorResourceColumns.has(column)) {
        db.exec(`ALTER TABLE mentor_learning_resources ADD COLUMN ${column} ${definition}`);
    }
}
db.exec(`CREATE INDEX IF NOT EXISTS idx_mentor_resources_task_scope
    ON mentor_learning_resources(student_id, roadmap_id, task_id)`);

// =====================================
// BẢNG LƯU CẢM NHẬN CỦA SINH VIÊN
// =====================================

db.exec(`
    CREATE TABLE IF NOT EXISTS experience_comments (

        id INTEGER PRIMARY KEY AUTOINCREMENT,

        user_id INTEGER NOT NULL,

        content TEXT NOT NULL
            CHECK(length(trim(content)) BETWEEN 1 AND 500),

        created_at TEXT NOT NULL
            DEFAULT (datetime('now')),

        updated_at TEXT,

        FOREIGN KEY (user_id)
            REFERENCES users(id)
            ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_experience_comments_created
    ON experience_comments(created_at DESC, id DESC);

    CREATE INDEX IF NOT EXISTS idx_experience_comments_user
    ON experience_comments(user_id);
`);

// =====================================
// BẢNG LƯU CẢM NHẬN CỦA SINH VIÊN
// =====================================

db.exec(`
    CREATE TABLE IF NOT EXISTS experience_comments (

        id INTEGER PRIMARY KEY AUTOINCREMENT,

        user_id INTEGER NOT NULL,

        content TEXT NOT NULL
            CHECK(length(trim(content)) BETWEEN 1 AND 500),

        created_at TEXT NOT NULL
            DEFAULT (datetime('now')),

        updated_at TEXT,

        FOREIGN KEY (user_id)
            REFERENCES users(id)
            ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_experience_comments_created
    ON experience_comments(created_at DESC, id DESC);

    CREATE INDEX IF NOT EXISTS idx_experience_comments_user
    ON experience_comments(user_id);
`);

// =====================================
// BẢNG LƯU NHẬN XÉT MÔN HỌC
// =====================================

db.exec(`
    CREATE TABLE IF NOT EXISTS course_reviews (

        id INTEGER PRIMARY KEY AUTOINCREMENT,

        course_id TEXT NOT NULL,

        user_id INTEGER NOT NULL,

        content TEXT NOT NULL
            CHECK(length(trim(content)) BETWEEN 10 AND 500),

        created_at TEXT NOT NULL
            DEFAULT (datetime('now')),

        FOREIGN KEY (user_id)
            REFERENCES users(id)
            ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_course_reviews_course_created
    ON course_reviews(course_id, created_at DESC, id DESC);

    CREATE INDEX IF NOT EXISTS idx_course_reviews_user
    ON course_reviews(user_id);
`);

// =====================================
// 3. CẤU HÌNH SERVER
// =====================================

const port = Number(process.env.PORT || 3000);

const production =
    process.env.NODE_ENV === "production";

const secret = process.env.SESSION_SECRET;

if (
    !secret ||
    secret.length < 32 ||
    secret.includes("replace-this")
) {
    throw new Error(
        "Cần cấu hình SESSION_SECRET ít nhất 32 ký tự trong .env"
    );
}

if (production) {
    // Chỉ sử dụng sau reverse proxy HTTPS đáng tin cậy
    app.set("trust proxy", 1);
}

app.disable("x-powered-by");

app.use(
    helmet({
        contentSecurityPolicy: false
    })
);

app.use(
    express.json({
        limit: "128kb"
    })
);

// =====================================
// 4. CẤU HÌNH LƯU SESSION VỚI BETTER-SQLITE3
// =====================================

const sessionDb = new Database(
    path.join(dataDir, "sessions-better.sqlite")
);

sessionDb.pragma("journal_mode = WAL");

const sessionStore = new SQLiteStore({

    client: sessionDb,

    expired: {
        clear: true,
        intervalMs: 15 * 60 * 1000
    }
});

// =====================================
// CẤU HÌNH EXPRESS SESSION
// =====================================

app.use(
    session({

        name: "edutrack.sid",

        secret: secret,

        resave: false,

        saveUninitialized: false,

        store: sessionStore,

        cookie: {

            httpOnly: true,

            sameSite: "lax",

            secure: production,

            maxAge: 7 * 24 * 60 * 60 * 1000
        }
    })
);

// =====================================
// 5. KHỞI TẠO PASSPORT
// =====================================

app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser(function (user, done) {

    try {

        const account = db.prepare(`
            SELECT id, auth_version
            FROM users
            WHERE id = ?
        `).get(user.id);

        if (!account) {
            return done(new Error("User not found"));
        }

        done(null, {
            id: account.id,
            version: account.auth_version
        });

    } catch (error) {
        done(error);
    }
});

passport.deserializeUser(function (payload, done) {

    try {

        if (
            !payload ||
            typeof payload !== "object" ||
            !Number.isInteger(payload.id) ||
            !Number.isInteger(payload.version)
        ) {
            return done(null, false);
        }

        const user = db.prepare(`
            SELECT
                id,
                fullname,
                email,
                phone,
                role,
                auth_version
            FROM users
            WHERE id = ?
        `).get(payload.id);

        if (!user) {
            return done(null, false);
        }

        if (user.auth_version !== payload.version) {
            return done(null, false);
        }

        done(null, user);

    } catch (error) {
        done(error);
    }
});

// =====================================
// 6. CẤU HÌNH GOOGLE OAUTH
// =====================================

const googleConfigured = Boolean(

    process.env.GOOGLE_CLIENT_ID &&

    process.env.GOOGLE_CLIENT_SECRET &&

    process.env.GOOGLE_CALLBACK_URL
);

if (googleConfigured) {

    passport.use(
        new GoogleStrategy(

            {
                clientID:
                    process.env.GOOGLE_CLIENT_ID,

                clientSecret:
                    process.env.GOOGLE_CLIENT_SECRET,

                callbackURL:
                    process.env.GOOGLE_CALLBACK_URL,

                // Cho phép kiểm tra session trong callback
                passReqToCallback: true
            },

            function (
                req,
                accessToken,
                refreshToken,
                profile,
                done
            ) {

                try {

                    // =====================================
                    // 1. KIỂM TRA MỤC ĐÍCH XÁC THỰC
                    // =====================================

                    const mode =
                        req.session.googleAuthMode;

                    if (
                        mode !== "register" &&
                        mode !== "login"
                    ) {

                        return done(
                            null,
                            false,
                            { message: "google_failed" }
                        );
                    }

                    // =====================================
                    // 2. KIỂM TRA EMAIL GOOGLE
                    // =====================================

                    const verifiedEmail =
                        (profile.emails || []).find(
                            function (item) {

                                return (
                                    item.verified === true &&
                                    typeof item.value === "string"
                                );
                            }
                        );

                    if (!verifiedEmail) {

                        return done(
                            null,
                            false,
                            { message: "google_failed" }
                        );
                    }

                    const email =
                        verifiedEmail.value
                            .trim()
                            .toLowerCase();

                    const googleId = profile.id;

                    // =====================================
                    // 3. TÌM TÀI KHOẢN GOOGLE
                    // =====================================

                    const existingGoogleUser =
                        db.prepare(`
                            SELECT *
                            FROM users
                            WHERE google_id = ?
                        `).get(googleId);

                    // =====================================
                    // 4. LUỒNG ĐĂNG NHẬP GOOGLE
                    // =====================================

                    if (mode === "login") {

                        // Chưa đăng ký Google
                        if (!existingGoogleUser) {

                            // Kiểm tra email đã đăng ký
                            // bằng phương thức khác chưa
                            const emailOwner =
                                db.prepare(`
                                    SELECT id
                                    FROM users
                                    WHERE email = ?
                                `).get(email);

                            if (emailOwner) {

                                return done(
                                    null,
                                    false,
                                    { message: "google_conflict" }
                                );
                            }

                            return done(
                                null,
                                false,
                                { message: "google_not_registered" }
                            );
                        }

                        // Đã đăng ký Google
                        return done(
                            null,
                            { id: existingGoogleUser.id }
                        );
                    }

                    // =====================================
                    // 5. LUỒNG ĐĂNG KÝ GOOGLE
                    // =====================================

                    if (mode === "register") {

                        // Google ID đã tồn tại
                        if (existingGoogleUser) {

                            return done(
                                null,
                                false,
                                { message: "google_already_registered" }
                            );
                        }

                        // Kiểm tra email đã tồn tại
                        const emailOwner =
                            db.prepare(`
                                SELECT id
                                FROM users
                                WHERE email = ?
                            `).get(email);

                        if (emailOwner) {

                            return done(
                                null,
                                false,
                                { message: "google_conflict" }
                            );
                        }

                        // =====================================
                        // 6. TẠO TÀI KHOẢN GOOGLE MỚI
                        // =====================================

                        const fullname = (
                            profile.displayName ||
                            email.split("@")[0]
                        ).trim().slice(0, 50);

                        const result =
                            db.prepare(`
                                INSERT INTO users (
                                    fullname,
                                    email,
                                    google_id
                                )
                                VALUES (?, ?, ?)
                            `).run(
                                fullname,
                                email,
                                googleId
                            );

                        // Tạo tài khoản thành công
                        return done(
                            null,
                            {
                                id: Number(
                                    result.lastInsertRowid
                                )
                            }
                        );
                    }

                } catch (error) {

                    // Xử lý khi hai yêu cầu cùng tạo
                    // một tài khoản trong SQLite
                    if (
                        error.code ===
                        "SQLITE_CONSTRAINT_UNIQUE"
                    ) {

                        return done(
                            null,
                            false,
                            { message: "google_conflict" }
                        );
                    }

                    console.error(
                        "Google Strategy error:",
                        error
                    );

                    return done(error);
                }
            }
        )
    );
}

// =====================================
// 7. KIỂM TRA NGUỒN YÊU CẦU
// =====================================

function sameOrigin(req, res, next) {

    const origin = req.get("origin");

    if (!origin) {

        return res.status(403).json({
            message: "Thiếu Origin của yêu cầu."
        });
    }

    try {

        const expected =
            `${req.protocol}://${req.get("host")}`;

        if (new URL(origin).origin === expected) {

            return next();
        }

    } catch (error) {

        // Origin không hợp lệ
    }

    return res.status(403).json({
        message: "Yêu cầu không cùng nguồn."
    });
}

// Keep the existing GPA/projection save, restore, and reset APIs available.
app.use("/api/learning", learningRoutes(db, sameOrigin));

// =====================================
// 8. GIỚI HẠN SỐ YÊU CẦU
// =====================================

const limiter = rateLimit({

    windowMs: 15 * 60 * 1000,

    limit: 15,

    standardHeaders: "draft-7",

    legacyHeaders: false,

    message: {
        message:
            "Quá nhiều yêu cầu. Vui lòng thử lại sau."
    }
});

// =====================================
// 9. HÀM KIỂM TRA DỮ LIỆU
// =====================================

const phonePattern = /^0\d{9}$/;

const emailPattern =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validName(value) {

    return (
        typeof value === "string" &&
        value.trim().length >= 2 &&
        value.trim().length <= 50
    );
}

// Không trả mật khẩu và số điện thoại cho trình duyệt
function publicUser(user) {
    return {
        id: user.id,
        fullname: user.fullname,
        email: user.email,
        role: user.role
    };
}

// =====================================
// 10. API ĐĂNG KÝ
// POST /api/auth/register
// =====================================

app.post(
    "/api/auth/register",
    sameOrigin,
    limiter,
    async function (req, res) {

        try {

            // =====================================
            // 1. NHẬN DỮ LIỆU
            // =====================================

            const {
                fullname,
                email,
                password,
                confirmPassword
            } = req.body || {};

            // =====================================
            // 2. KIỂM TRA HỌ VÀ TÊN
            // =====================================

            if (
                typeof fullname !== "string" ||
                fullname.trim().length < 2 ||
                fullname.trim().length > 50
            ) {

                return res.status(400).json({

                    field: "fullname",

                    message:
                        "Họ và tên phải có từ 2 đến 50 ký tự."
                });
            }

            const normalizedName = fullname.trim();

            // =====================================
            // 3. KIỂM TRA EMAIL - BẮT BUỘC
            // =====================================

            if (
                typeof email !== "string" ||
                email.trim().length === 0
            ) {

                return res.status(400).json({

                    field: "email",

                    message:
                        "Vui lòng nhập địa chỉ email."
                });
            }

            const normalizedEmail =
                email.trim().toLowerCase();

            const emailPattern =
                /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            if (
                normalizedEmail.length > 254 ||
                !emailPattern.test(normalizedEmail)
            ) {

                return res.status(400).json({

                    field: "email",

                    message:
                        "Địa chỉ email không hợp lệ."
                });
            }

            // =====================================
            // 4. KIỂM TRA SỐ ĐIỆN THOẠI
            // =====================================

            // Số điện thoại không bắt buộc.
            // Nếu để trống, lưu NULL.

            if (
                phone != null &&
                typeof phone !== "string"
            ) {

                return res.status(400).json({

                    field: "phone",

                    message:
                        "Số điện thoại không hợp lệ."
                });
            }

            const normalizedPhone =
                typeof phone === "string"
                    ? phone.trim()
                    : "";

            const phonePattern = /^0\d{9}$/;

            if (
                normalizedPhone &&
                !phonePattern.test(normalizedPhone)
            ) {

                return res.status(400).json({

                    field: "phone",

                    message:
                        "Số điện thoại phải có 10 chữ số và bắt đầu bằng 0."
                });
            }

            const phoneValue =
                normalizedPhone || null;

            // =====================================
            // 5. KIỂM TRA MẬT KHẨU
            // =====================================

            if (
                typeof password !== "string" ||
                password.length < 8 ||
                password.length > 64
            ) {

                return res.status(400).json({

                    field: "password",

                    message:
                        "Mật khẩu phải có từ 8 đến 64 ký tự."
                });
            }

            // =====================================
            // 6. KIỂM TRA XÁC NHẬN MẬT KHẨU
            // =====================================

            if (
                typeof confirmPassword !== "string" ||
                confirmPassword !== password
            ) {

                return res.status(400).json({

                    field: "confirmPassword",

                    message:
                        "Mật khẩu xác nhận không trùng khớp."
                });
            }

            // =====================================
            // 7. KIỂM TRA EMAIL ĐÃ ĐĂNG KÝ
            // =====================================

            const existingEmail = db.prepare(`
                SELECT id
                FROM users
                WHERE email = ?
            `).get(normalizedEmail);

            if (existingEmail) {

                return res.status(409).json({

                    field: "email",

                    message:
                        "Email này đã được đăng ký."
                });
            }

            // =====================================
            // 8. KIỂM TRA SỐ ĐIỆN THOẠI TRÙNG
            // =====================================

            if (phoneValue !== null) {

                const existingPhone = db.prepare(`
                    SELECT id
                    FROM users
                    WHERE phone = ?
                `).get(phoneValue);

                if (existingPhone) {

                    return res.status(409).json({

                        field: "phone",

                        message:
                            "Số điện thoại này đã được đăng ký."
                    });
                }
            }

            // =====================================
            // 9. BĂM MẬT KHẨU
            // =====================================

            const passwordHash = await bcrypt.hash(
                password,
                12
            );

            // =====================================
            // 10. LƯU TÀI KHOẢN VÀO SQLITE
            // =====================================

            const insertUser = db.prepare(`
                INSERT INTO users (
                    fullname,
                    email,
                    password_hash
                )
                VALUES (?, ?, ?)
            `);

            let insertResult;

            try {

                insertResult = insertUser.run(
                    normalizedName,
                    normalizedEmail,
                    passwordHash
                );

            } catch (insertError) {

                if (
                    insertError.code === "SQLITE_CONSTRAINT_UNIQUE"
                ) {

                    return res.status(409).json({
                        field: "email",
                        message: "Email này đã được đăng ký."
                    });
                }

                throw insertError;
            }

            const userId =
                Number(insertResult.lastInsertRowid);

            // =====================================
            // 11. TẠO SESSION MỚI
            // =====================================

            req.session.regenerate(function (error) {

                if (error) {

                    console.error(
                        "Register session error:",
                        error
                    );

                    return res.status(500).json({

                        message:
                            "Tài khoản đã được tạo nhưng không thể khởi tạo phiên đăng nhập. Vui lòng đăng nhập lại."
                    });
                }

                // =====================================
                // 12. ĐĂNG NHẬP SAU KHI ĐĂNG KÝ
                // =====================================

                req.login(
                    { id: userId },
                    function (loginError) {

                        if (loginError) {

                            console.error(
                                "Register login error:",
                                loginError
                            );

                            return res.status(500).json({

                                message:
                                    "Tài khoản đã được tạo nhưng không thể tự động đăng nhập. Vui lòng đăng nhập lại."
                            });
                        }

                        // =====================================
                        // 13. LƯU PHIÊN
                        // =====================================

                        req.session.save(function (saveError) {

                            if (saveError) {

                                console.error(
                                    "Register save session error:",
                                    saveError
                                );

                                return res.status(500).json({

                                    message:
                                        "Tài khoản đã được tạo nhưng không thể lưu phiên đăng nhập."
                                });
                            }

                            // =====================================
                            // 14. TRẢ VỀ THÔNG TIN TÀI KHOẢN
                            // =====================================

                            const user = db.prepare(`
                                SELECT
                                    id,
                                    fullname,
                                    email,
                                FROM users
                                WHERE id = ?
                            `).get(userId);

                            return res.status(201).json({

                                message:
                                    "Đăng ký tài khoản thành công.",

                                user: publicUser(user)
                            });
                        });
                    }
                );
            });

        } catch (error) {

            console.error(
                "Registration error:",
                error
            );

            return res.status(500).json({

                message:
                    "Máy chủ gặp lỗi. Vui lòng thử lại."
            });
        }
    }
);

// =====================================
// 11. API ĐĂNG NHẬP
// POST /api/auth/login
// =====================================

app.post(
    "/api/auth/login",
    sameOrigin,
    limiter,
    async function (req, res) {

        try {

            const {
                emailOrPhone,
                password
            } = req.body || {};

            if (
                typeof emailOrPhone !== "string" ||
                typeof password !== "string"
            ) {

                return res.status(400).json({
                    message: "Vui lòng nhập email và mật khẩu."
                });
            }

            const email = emailOrPhone.trim().toLowerCase();

            if (
                email.length > 254 ||
                !emailPattern.test(email)
            ) {

                return res.status(400).json({
                    message: "Địa chỉ email không hợp lệ."
                });
            }

            const user = db.prepare(`
                SELECT *
                FROM users
                WHERE email = ?
            `).get(email);

            const valid = Boolean(
                user &&
                user.password_hash &&
                await bcrypt.compare(
                    password,
                    user.password_hash
                )
            );

            if (!valid) {

                return res.status(401).json({
                    message: "Email hoặc mật khẩu không đúng."
                });
            }

            req.session.regenerate(function (error) {

                if (error) {

                    return res.status(500).json({
                        message:
                            "Không thể tạo phiên đăng nhập."
                    });
                }

                req.login(user, function (loginError) {

                    if (loginError) {

                        return res.status(500).json({
                            message: "Không thể đăng nhập."
                        });
                    }
                
                    req.session.save(function (saveError) {

                        if (saveError) {

                            return res.status(500).json({
                                message:
                                    "Không thể lưu phiên đăng nhập."
                            });
                        }

                        return res.json({

                            message: "Đăng nhập thành công.",

                            user: publicUser(user)
                        });
                    });
                });
            });

        } catch (error) {

            console.error("Login error:", error);

            return res.status(500).json({
                message: "Lỗi máy chủ."
            });
        }
    }
);


// =====================================
// API CHI TIẾT MÔN HỌC
// GET /api/courses/:courseId/detail
// =====================================

app.get("/api/courses/:courseId/detail", function (req, res) {
    const courseId = req.params.courseId;

    // Kiểm tra mã môn học
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(courseId)) {
        return res.status(400).json({
            message: "Mã môn học không hợp lệ."
        });
    }

    // Đọc dữ liệu môn học từ file JSON
    fs.readFile(courseDetailsPath, "utf8", function (error, content) {
        if (error) {
            console.error("Không đọc được dữ liệu môn học:", error);

            return res.status(500).json({
                message: "Không thể tải dữ liệu môn học."
            });
        }

        let courses;

        try {
            courses = JSON.parse(content);
        } catch (parseError) {
            console.error("Dữ liệu môn học không hợp lệ:", parseError);

            return res.status(500).json({
                message: "Dữ liệu môn học không hợp lệ."
            });
        }

        // Kiểm tra dữ liệu phải là một mảng
        if (!Array.isArray(courses)) {
            return res.status(500).json({
                message: "Cấu trúc dữ liệu môn học không hợp lệ."
            });
        }

        // Tìm môn học theo ID
        const course = courses.find(function (item) {
            return item && item.id === courseId;
        });

        if (!course) {
            return res.status(404).json({
                message: "Không tìm thấy môn học."
            });
        }

        // Lấy danh sách môn học liên quan
        const relatedIds = Array.isArray(course.related)
            ? course.related
            : [];

        const relatedCourses = relatedIds
            .map(function (id) {
                return courses.find(function (item) {
                    return item && item.id === id;
                });
            })
            .filter(Boolean);

        res.set("Cache-Control", "no-store");

        return res.json({
            course: course,
            relatedCourses: relatedCourses
        });
    });
});


// =====================================
// API NHẬN XÉT MÔN HỌC
// GET / POST / DELETE /api/courses/:courseId/reviews
// =====================================

function requireCourseReviewAuth(req, res, next) {
    if (
        typeof req.isAuthenticated === "function" &&
        req.isAuthenticated() &&
        req.user?.id
    ) {
        return next();
    }

    return res.status(401).json({
        message: "Vui lòng đăng nhập để nhận xét!"
    });
}

app.get("/api/courses/:courseId/reviews", function (req, res) {
    const courseId = req.params.courseId;

    if (!/^[A-Za-z0-9_-]{1,40}$/.test(courseId)) {
        return res.status(400).json({
            message: "Mã môn học không hợp lệ."
        });
    }

    try {
        const reviews = db.prepare(`
            SELECT
                r.id,
                r.course_id AS courseId,
                r.user_id AS userId,
                u.fullname AS authorName,
                r.content,
                strftime('%Y-%m-%dT%H:%M:%SZ', r.created_at) AS createdAt
            FROM course_reviews r
            JOIN users u
                ON u.id = r.user_id
            WHERE r.course_id = ?
            ORDER BY
                r.created_at DESC,
                r.id DESC
            LIMIT 100
        `).all(courseId);

        res.set("Cache-Control", "no-store");

        return res.json({
            reviews
        });
    } catch (error) {
        console.error("Get course reviews error:", error);

        return res.status(500).json({
            message: "Không thể tải danh sách nhận xét."
        });
    }
});

app.post(
    "/api/courses/:courseId/reviews",
    sameOrigin,
    requireCourseReviewAuth,
    function (req, res) {
        const courseId = req.params.courseId;

        if (!/^[A-Za-z0-9_-]{1,40}$/.test(courseId)) {
            return res.status(400).json({
                message: "Mã môn học không hợp lệ."
            });
        }

        const content = req.body?.content;

        if (typeof content !== "string") {
            return res.status(400).json({
                message: "Nội dung nhận xét không hợp lệ."
            });
        }

        const normalizedContent = content.trim();

        if (normalizedContent.length < 10 || normalizedContent.length > 500) {
            return res.status(400).json({
                message: "Nhận xét phải có từ 10 đến 500 ký tự."
            });
        }

        try {
            const result = db.prepare(`
                INSERT INTO course_reviews (
                    course_id,
                    user_id,
                    content
                )
                VALUES (?, ?, ?)
            `).run(
                courseId,
                req.user.id,
                normalizedContent
            );

            const review = db.prepare(`
                SELECT
                    r.id,
                    r.course_id AS courseId,
                    r.user_id AS userId,
                    u.fullname AS authorName,
                    r.content,
                    strftime('%Y-%m-%dT%H:%M:%SZ', r.created_at) AS createdAt
                FROM course_reviews r
                JOIN users u
                    ON u.id = r.user_id
                WHERE r.id = ?
            `).get(result.lastInsertRowid);

            res.set("Cache-Control", "no-store");

            return res.status(201).json({
                success: true,
                review
            });
        } catch (error) {
            console.error("Create course review error:", error);

            return res.status(500).json({
                message: "Không thể đăng nhận xét."
            });
        }
    }
);

app.delete(
    "/api/courses/:courseId/reviews/:reviewId",
    sameOrigin,
    requireCourseReviewAuth,
    function (req, res) {
        const courseId = req.params.courseId;
        const reviewId = Number(req.params.reviewId);

        if (!/^[A-Za-z0-9_-]{1,40}$/.test(courseId)) {
            return res.status(400).json({
                message: "Mã môn học không hợp lệ."
            });
        }

        if (!Number.isSafeInteger(reviewId) || reviewId <= 0) {
            return res.status(400).json({
                message: "Mã nhận xét không hợp lệ."
            });
        }

        try {
            const result = db.prepare(`
                DELETE FROM course_reviews
                WHERE
                    id = ?
                    AND course_id = ?
                    AND user_id = ?
            `).run(
                reviewId,
                courseId,
                req.user.id
            );

            if (result.changes === 0) {
                return res.status(404).json({
                    message: "Không tìm thấy nhận xét hoặc bạn không có quyền xóa."
                });
            }

            res.set("Cache-Control", "no-store");

            return res.json({
                success: true,
                message: "Đã xóa nhận xét của bạn."
            });
        } catch (error) {
            console.error("Delete course review error:", error);

            return res.status(500).json({
                message: "Không thể xóa nhận xét."
            });
        }
    }
);


// =====================================
// 12. API LẤY NGƯỜI DÙNG HIỆN TẠI
// GET /api/auth/me
// =====================================

app.get("/api/auth/me", function (req, res) {

    res.json({

        user: req.user
            ? publicUser(req.user)
            : null
    });
});

// =====================================
// KIỂM TRA ĐĂNG NHẬP KHI ĐĂNG CẢM NHẬN
// =====================================

function requireExperienceAuth(req, res, next) {

    if (
        typeof req.isAuthenticated === "function" &&
        req.isAuthenticated() &&
        req.user?.id
    ) {
        return next();
    }

    return res.status(401).json({
        message: "Vui lòng đăng nhập để sử dụng chức năng này."
    });
}

// =====================================
// GET /api/experiences
// LẤY DANH SÁCH CẢM NHẬN
// =====================================

app.get("/api/experiences", function (req, res) {

    try {

        const viewerId = req.user?.id ?? null;

        const comments = db.prepare(`
            SELECT
                c.id,
                c.user_id AS userId,
                c.content,
                c.created_at AS createdAt,
                c.updated_at AS updatedAt,

                u.fullname AS authorName,

                CASE
                    WHEN ? IS NOT NULL
                    AND c.user_id = ?
                    THEN 1
                    ELSE 0
                END AS isMine

            FROM experience_comments c

            JOIN users u
                ON u.id = c.user_id

            ORDER BY
                c.created_at DESC,
                c.id DESC

            LIMIT 50
        `).all(viewerId, viewerId);

        res.set("Cache-Control", "no-store");

        return res.json({
            comments
        });

    } catch (error) {

        console.error(
            "Get experiences error:",
            error
        );

        return res.status(500).json({
            message: "Không thể tải danh sách cảm nhận."
        });
    }
});

// =====================================
// POST /api/experiences
// ĐĂNG CẢM NHẬN
// =====================================

app.post(
    "/api/experiences",
    sameOrigin,
    requireExperienceAuth,
    function (req, res) {

        try {

            const content = req.body?.content;

            if (typeof content !== "string") {

                return res.status(400).json({
                    message: "Nội dung cảm nhận không hợp lệ."
                });
            }

            const normalizedContent = content.trim();

            if (!normalizedContent) {

                return res.status(400).json({
                    message: "Vui lòng nhập nội dung cảm nhận."
                });
            }

            if (normalizedContent.length > 500) {

                return res.status(400).json({
                    message: "Cảm nhận không được vượt quá 500 ký tự."
                });
            }

            const result = db.prepare(`
                INSERT INTO experience_comments (
                    user_id,
                    content
                )
                VALUES (?, ?)
            `).run(
                req.user.id,
                normalizedContent
            );

            res.set("Cache-Control", "no-store");

            return res.status(201).json({
                success: true,
                id: Number(result.lastInsertRowid),
                message: "Đăng cảm nhận thành công."
            });

        } catch (error) {

            console.error(
                "Create experience error:",
                error
            );

            return res.status(500).json({
                message: "Không thể đăng cảm nhận."
            });
        }
    }
);

// =====================================
// DELETE /api/experiences/:id
// XÓA CẢM NHẬN
// =====================================

app.delete(
    "/api/experiences/:id",
    sameOrigin,
    requireExperienceAuth,
    function (req, res) {

        try {

            const id = Number(req.params.id);

            if (!Number.isSafeInteger(id) || id <= 0) {

                return res.status(400).json({
                    message: "Mã cảm nhận không hợp lệ."
                });
            }

            const result = db.prepare(`
                DELETE FROM experience_comments

                WHERE
                    id = ?
                    AND user_id = ?
            `).run(
                id,
                req.user.id
            );

            if (result.changes === 0) {

                return res.status(404).json({
                    message: "Không tìm thấy cảm nhận hoặc bạn không có quyền xóa."
                });
            }

            return res.json({
                success: true,
                message: "Đã xóa cảm nhận."
            });

        } catch (error) {

            console.error(
                "Delete experience error:",
                error
            );

            return res.status(500).json({
                message: "Không thể xóa cảm nhận."
            });
        }
    }
);

// =====================================
// API PROFILE
// GET /api/profile
// =====================================

function requireProfileAuth(req, res, next) {

    if (
        req.isAuthenticated?.() &&
        req.user?.id
    ) {
        return next();
    }

    return res.status(401).json({
        message: "Vui lòng đăng nhập để xem hồ sơ."
    });
}

app.get(
    "/api/profile",
    requireProfileAuth,
    function (req, res) {

        try {

            const userId = req.user.id;

            // Tạo hồ sơ mặc định nếu tài khoản chưa có
            db.prepare(`
                INSERT INTO user_profiles (user_id)
                VALUES (?)
                ON CONFLICT(user_id) DO NOTHING
            `).run(userId);

            // Lấy thông tin tài khoản và hồ sơ
            const user = db.prepare(`
                SELECT
                    u.id,
                    u.fullname,
                    u.email,
                    u.google_id,
                    u.password_hash,

                    p.birth_date,
                    p.gender,
                    p.address,
                    p.major

                FROM users u

                LEFT JOIN user_profiles p
                    ON p.user_id = u.id

                WHERE u.id = ?
            `).get(userId);

            if (!user) {

                return res.status(404).json({
                    message: "Không tìm thấy tài khoản."
                });
            }

            // Tạo CSRF Token cho các yêu cầu cập nhật
            if (!req.session.profileCsrfToken) {

                req.session.profileCsrfToken =
                    crypto.randomBytes(32).toString("hex");
            }

            res.set("Cache-Control", "no-store");

            return res.json({

                profile: {

                    fullName: user.fullname,

                    birthDate: user.birth_date || "",

                    gender: user.gender || "",

                    email: user.email || "",

                    address: user.address || "",

                    major:
                        user.major ||
                        "Hệ thống thông tin quản lý",

                    authMethod:
                        user.google_id && !user.password_hash
                            ? "google"
                            : "password"
                },

                csrfToken: req.session.profileCsrfToken
            });

        } catch (error) {

            console.error(
                "Get profile error:",
                error
            );

            return res.status(500).json({

                message:
                    "Không thể tải thông tin hồ sơ."
            });
        }
    }
);


/* =====================================
   PUT /api/profile
   CẬP NHẬT THÔNG TIN CÁ NHÂN
===================================== */

app.put(
    "/api/profile",
    sameOrigin,
    requireProfileAuth,
    function (req, res) {
        try {
            // 1. KIỂM TRA CSRF TOKEN
            const sessionToken = req.session?.profileCsrfToken;
            const requestToken = req.get("X-CSRF-Token");

            if (
                !sessionToken ||
                !requestToken ||
                requestToken !== sessionToken
            ) {
                return res.status(403).json({
                    message: "Phiên cập nhật không hợp lệ. Vui lòng tải lại trang."
                });
            }

            // 2. LẤY DỮ LIỆU
            const {
                fullName,
                birthDate,
                gender,
                address
            } = req.body || {};

            // 3. KIỂM TRA HỌ TÊN
            if (!validName(fullName)) {
                return res.status(400).json({
                    message: "Họ và tên phải có từ 2 đến 50 ký tự."
                });
            }

            const normalizedName = fullName.trim();

            // 6. KIỂM TRA NGÀY SINH
            const birthDateInput =
                birthDate == null ? "" : birthDate;

            if (typeof birthDateInput !== "string") {
                return res.status(400).json({
                    message: "Ngày sinh không hợp lệ."
                });
            }

            const normalizedBirthDate = birthDateInput.trim();
            let birthDateValue = null;

            if (normalizedBirthDate) {
                const parts = /^(\d{4})-(\d{2})-(\d{2})$/
                    .exec(normalizedBirthDate);

                if (!parts) {
                    return res.status(400).json({
                        message: "Ngày sinh không hợp lệ."
                    });
                }

                const year = Number(parts[1]);
                const month = Number(parts[2]);
                const day = Number(parts[3]);

                const date = new Date(year, month - 1, day);

                if (
                    date.getFullYear() !== year ||
                    date.getMonth() !== month - 1 ||
                    date.getDate() !== day
                ) {
                    return res.status(400).json({
                        message: "Ngày sinh không hợp lệ."
                    });
                }

                const now = new Date();
                const today =
                    `${now.getFullYear()}-` +
                    `${String(now.getMonth() + 1).padStart(2, "0")}-` +
                    `${String(now.getDate()).padStart(2, "0")}`;

                if (normalizedBirthDate > today) {
                    return res.status(400).json({
                        message: "Ngày sinh không được lớn hơn ngày hiện tại."
                    });
                }

                birthDateValue = normalizedBirthDate;
            }

            // 7. KIỂM TRA GIỚI TÍNH
            const genderInput = gender == null ? "" : gender;

            if (typeof genderInput !== "string") {
                return res.status(400).json({
                    message: "Giới tính không hợp lệ."
                });
            }

            const genderValue = genderInput.trim();

            if (!["", "Nam", "Nữ"].includes(genderValue)) {
                return res.status(400).json({
                    message: "Giới tính không hợp lệ."
                });
            }

            // 8. KIỂM TRA ĐỊA CHỈ
            const addressInput = address == null ? "" : address;

            if (typeof addressInput !== "string") {
                return res.status(400).json({
                    message: "Địa chỉ không hợp lệ."
                });
            }

            const addressValue = addressInput.trim();

            if (addressValue.length > 255) {
                return res.status(400).json({
                    message: "Địa chỉ không được vượt quá 255 ký tự."
                });
            }

            // 9. LƯU ĐỒNG THỜI VÀO DATABASE
            // Họ tên, điện thoại: bảng users
            // Ngày sinh, giới tính, địa chỉ: bảng user_profiles

            const saveProfile = db.transaction(() => {

                // Đảm bảo người dùng có hồ sơ
                db.prepare(`
                    INSERT INTO user_profiles (user_id)
                    VALUES (?)
                    ON CONFLICT(user_id) DO NOTHING
                `).run(req.user.id);

                // Cập nhật tài khoản
                db.prepare(`
                    UPDATE users
                    SET fullname = ?
                    WHERE id = ?
                `).run(
                    normalizedName,
                    req.user.id
                );

                // Cập nhật thông tin hồ sơ
                db.prepare(`
                    UPDATE user_profiles
                    SET birth_date = ?,
                        gender = ?,
                        address = ?,
                        updated_at = datetime('now')
                    WHERE user_id = ?
                `).run(
                    birthDateValue,
                    genderValue || null,
                    addressValue || null,
                    req.user.id
                );

                // Lấy lại dữ liệu vừa lưu
                return db.prepare(`
                    SELECT
                        u.fullname,
                        u.email,
                        u.google_id,
                        u.password_hash,
                        p.birth_date,
                        p.gender,
                        p.address,
                        p.major
                    FROM users u
                    LEFT JOIN user_profiles p
                        ON p.user_id = u.id
                    WHERE u.id = ?
                `).get(req.user.id);
            });

            const saved = saveProfile();

            if (!saved) {
                return res.status(404).json({
                    message: "Không tìm thấy tài khoản."
                });
            }

            // 10. TRẢ DỮ LIỆU MỚI CHO FRONTEND
            res.set("Cache-Control", "no-store");

            return res.json({
                success: true,
                message: "Cập nhật thông tin thành công.",

                profile: {
                    fullName: saved.fullname,
                    birthDate: saved.birth_date || "",
                    gender: saved.gender || "",
                    email: saved.email || "",
                    address: saved.address || "",
                    major: saved.major ||
                        "Hệ thống thông tin quản lý",

                    authMethod:
                        saved.google_id && !saved.password_hash
                            ? "google"
                            : "password"
                },

                csrfToken: sessionToken
            });

        } catch (error) {

            console.error("Update profile error:", error);

            return res.status(500).json({
                message: "Không thể cập nhật thông tin hồ sơ."
            });
        }
    }
);


/* =====================================
   PUT /api/profile/password
   THAY ĐỔI MẬT KHẨU
===================================== */

app.put(
    "/api/profile/password",
    sameOrigin,
    requireProfileAuth,
    async function (req, res) {
        try {
            // 1. KIỂM TRA CSRF TOKEN
            const sessionToken = req.session?.profileCsrfToken;
            const requestToken = req.get("X-CSRF-Token");

            const csrfValid =
                typeof sessionToken === "string" &&
                typeof requestToken === "string" &&
                sessionToken.length === requestToken.length &&
                crypto.timingSafeEqual(
                    Buffer.from(sessionToken),
                    Buffer.from(requestToken)
                );

            if (!csrfValid) {
                return res.status(403).json({
                    message: "Phiên cập nhật không hợp lệ. Vui lòng tải lại trang."
                });
            }

            // 2. NHẬN DỮ LIỆU
            const {
                currentPassword,
                newPassword,
                confirmPassword
            } = req.body || {};

            // 3. KIỂM TRA DỮ LIỆU
            if (
                typeof currentPassword !== "string" ||
                typeof newPassword !== "string" ||
                typeof confirmPassword !== "string"
            ) {
                return res.status(400).json({
                    message: "Vui lòng nhập đầy đủ thông tin mật khẩu."
                });
            }

            // 4. KIỂM TRA ĐỘ DÀI MẬT KHẨU MỚI
            if (
                newPassword.length < 8 ||
                newPassword.length > 64
            ) {
                return res.status(400).json({
                    message: "Mật khẩu mới phải từ 8 đến 64 ký tự."
                });
            }

            // 5. KIỂM TRA XÁC NHẬN MẬT KHẨU
            if (newPassword !== confirmPassword) {
                return res.status(400).json({
                    message: "Mật khẩu xác nhận không trùng khớp."
                });
            }

            // 6. KHÔNG CHO PHÉP DÙNG LẠI MẬT KHẨU CŨ
            if (newPassword === currentPassword) {
                return res.status(400).json({
                    message: "Mật khẩu mới phải khác mật khẩu hiện tại."
                });
            }

            // 7. LẤY MẬT KHẨU ĐÃ MÃ HÓA TỪ DATABASE
            const user = db.prepare(`
                SELECT id, password_hash
                FROM users
                WHERE id = ?
            `).get(req.user.id);

            if (!user) {
                return res.status(404).json({
                    message: "Không tìm thấy tài khoản."
                });
            }

            // Tài khoản Google không có mật khẩu EduTrack
            if (!user.password_hash) {
                return res.status(400).json({
                    message: "Tài khoản này sử dụng Google để đăng nhập. Hãy thay đổi mật khẩu trong tài khoản Google."
                });
            }

            // 8. KIỂM TRA MẬT KHẨU HIỆN TẠI
            const isCurrentPasswordValid = await bcrypt.compare(
                currentPassword,
                user.password_hash
            );

            if (!isCurrentPasswordValid) {
                return res.status(400).json({
                    message: "Mật khẩu hiện tại không chính xác."
                });
            }

            // 9. MÃ HÓA MẬT KHẨU MỚI
            const newPasswordHash = await bcrypt.hash(
                newPassword,
                12
            );

            // 10. CẬP NHẬT DATABASE
            // Tăng auth_version để vô hiệu hóa các phiên cũ.
            // Xóa các token đặt lại mật khẩu còn tồn tại.

            const updatePassword = db.transaction(() => {

                const result = db.prepare(`
                    UPDATE users
                    SET password_hash = ?
                    WHERE id = ?
                      AND password_hash = ?
                `).run(
                    newPasswordHash,
                    req.user.id,
                    user.password_hash
                );

                if (result.changes !== 1) {
                    return false;
                }

                db.prepare(`
                    DELETE FROM password_reset_tokens
                    WHERE user_id = ?
                `).run(req.user.id);

                return true;
            });

            const updated = updatePassword();

            if (!updated) {
                return res.status(409).json({
                    message: "Thông tin tài khoản đã thay đổi. Vui lòng tải lại trang và thử lại."
                });
            }

            // 11. THÔNG BÁO THÀNH CÔNG
            res.set("Cache-Control", "no-store");

            return res.json({
                success: true,
                message: "Đổi mật khẩu thành công!"
            });

        } catch (error) {

            console.error(
                "Change profile password error:",
                error
            );

            return res.status(500).json({
                message: "Không thể thay đổi mật khẩu. Vui lòng thử lại."
            });
        }
    }
);

function requireAdvisingUser(req, res, next) {
    if (!req.isAuthenticated || !req.isAuthenticated()) {
        return res.status(401).json({ message: "Vui lòng đăng nhập để lưu dữ liệu tư vấn." });
    }
    next();
}

function requireMentor(req, res, next) {
    if (!req.isAuthenticated || !req.isAuthenticated()) return res.status(401).json({ message: "Vui lòng đăng nhập." });
    if (req.user.role !== "mentor") return res.status(403).json({ message: "Tài khoản này chưa được cấp quyền mentor." });
    next();
}

function sanitizeRoadmap(input) {
    if (!input || !Array.isArray(input.weeks) || input.weeks.length < 1 || input.weeks.length > 12) return null;
    const weeks = [];
    for (const week of input.weeks) {
        if (!week || !Array.isArray(week.tasks) || week.tasks.length < 1 || week.tasks.length > 40) return null;
        const tasks = [];
        for (const task of week.tasks) {
            const title = String(task?.title || task?.text || "").trim().slice(0, 180);
            const detail = String(task?.detail || "").trim().slice(0, 500);
            const duration = Number(task?.duration || 45);
            if (!title || !Number.isInteger(duration) || duration < 15 || duration > 360) return null;
            tasks.push({
                id: String(task.id || crypto.randomUUID()).slice(0, 80), title, detail,
                duration, priority: String(task.priority || "Học tập").slice(0, 40),
                day: String(task.day || "").slice(0, 40),
                resource: String(task.resource || "").slice(0, 240),
                courseCode: String(task.courseCode || "").trim().toUpperCase().slice(0, 40),
                topicName: String(task.topicName || "").trim().slice(0, 120),
                resourceKeys: [...new Set((Array.isArray(task.resourceKeys) ? task.resourceKeys : [])
                    .filter(key => typeof key === "string" && /^[A-Z0-9_-]+-C\d{2}-B\d{2}$/.test(key)))].slice(0, 8),
                done: false, completedAt: null
            });
        }
        weeks.push({
            title: String(week.title || "Tuần học").slice(0, 80),
            subtitle: String(week.subtitle || "").slice(0, 160),
            checkpoint: String(week.checkpoint || "").slice(0, 240), tasks
        });
    }
    return {
        title: String(input.title || "Lộ trình cá nhân hóa").slice(0, 160),
        goal: String(input.goal || "").slice(0, 500), weeks
    };
}

function buildFallbackRoadmap(data) {
    const ranked = [...(data.courses || [])].sort((a, b) => {
        const riskA = (100 - Number(a.testScore || 0)) + Math.max(0, Number(a.predictedScore || 0) - Number(a.testScore || 0)) * 0.5;
        const riskB = (100 - Number(b.testScore || 0)) + Math.max(0, Number(b.predictedScore || 0) - Number(b.testScore || 0)) * 0.5;
        return riskB - riskA;
    });
    const weeklyMinutes = Number(data.hoursPerWeek) * 60;
    const focusCourses = ranked.slice(0, 3);
    if (!focusCourses.length || weeklyMinutes < 30) return null;
    const weights = focusCourses.length === 1 ? [1] : focusCourses.length === 2 ? [0.6, 0.4] : [0.45, 0.35, 0.2];
    const allocations = weights.map(weight => Math.floor(weeklyMinutes * weight));
    allocations[0] += weeklyMinutes - allocations.reduce((sum, minutes) => sum + minutes, 0);
    const style = data.learningStyle;
    const weeks = Array.from({ length: data.weeks }, (_, weekIndex) => {
        const tasks = [];
        focusCourses.forEach((course, courseIndex) => {
            const topics = [...(course.topics || [])].sort((a, b) => Number(a.score) - Number(b.score));
            const weakTopics = topics.filter(topic => Number(topic.score) < 70);
            const completed = new Set((data.completedTopics || []).map(item => `${item.courseCode}::${normalizeAdvisingCourse(item.topicName)}`));
            const uncompletedWeakTopics = weakTopics.filter(topic => !completed.has(`${course.courseId}::${normalizeAdvisingCourse(topic.name)}`));
            const candidates = uncompletedWeakTopics.length ? uncompletedWeakTopics : topics.filter(topic => !completed.has(`${course.courseId}::${normalizeAdvisingCourse(topic.name)}`));
            const topicInfo = candidates.length
                ? candidates[weekIndex % candidates.length]
                : (weakTopics.length
                    ? weakTopics[weekIndex % weakTopics.length]
                    : topics[weekIndex % Math.max(topics.length, 1)]);
            const topic = topicInfo?.name
                || (weakTopics.length
                ? weakTopics[weekIndex % weakTopics.length].name
                : (topics[weekIndex % Math.max(topics.length, 1)]?.name || "kiến thức trọng tâm"));
            const revisitingCompletedTopic = completed.has(`${course.courseId}::${normalizeAdvisingCourse(topic)}`);
            let remaining = allocations[courseIndex];
            let part = 1;
            while (remaining >= 15) {
                const duration = Math.min(240, remaining);
                const activity = style === "reading"
                    ? "Đọc lại ghi chú/slide, tự tóm tắt rồi kiểm tra bằng câu hỏi ngắn"
                    : style === "practice"
                        ? "Làm bài tập hoặc tình huống thực hành, ghi lại lỗi và tự sửa"
                        : "Ôn lý thuyết ngắn, sau đó làm bài tập/tình huống và tự kiểm tra";
                tasks.push({
                    id: `fallback-w${weekIndex + 1}-c${courseIndex + 1}-p${part}`,
                    day: `Buổi ${tasks.length + 1}`,
                    title: `${course.name}: ${topic}${revisitingCompletedTopic ? " · bài vận dụng nâng cao" : ""}${part > 1 ? ` (phần ${part})` : ""}`,
                    detail: `${activity}. Mục tiêu: cải thiện chủ đề đang đạt ${Math.round(Number(weakTopics[weekIndex % Math.max(weakTopics.length, 1)]?.score ?? course.testScore))}% trong bài chẩn đoán.`,
                    duration,
                    priority: courseIndex === 0 ? "Ưu tiên cao" : courseIndex === 1 ? "Ưu tiên" : "Duy trì",
                    resource: "Tài liệu theo môn và chủ đề trong kho học liệu.",
                    courseCode: course.courseId,
                    topicName: topic,
                    resourceKeys: topicInfo?.resourceKeys || []
                });
                remaining -= duration;
                part += 1;
            }
        });
        return {
            title: `Tuần ${weekIndex + 1}: củng cố môn cần ưu tiên`,
            subtitle: `Phân bổ ${data.hoursPerWeek} giờ theo kết quả kiểm tra và cách học đã chọn.`,
            checkpoint: "Tự làm lại một nhóm câu hỏi của các chủ đề đã ôn và ghi nhận điểm tiến bộ.",
            tasks
        };
    });
    return sanitizeRoadmap({
        title: "Lộ trình học tập cá nhân hóa",
        goal: `Ưu tiên các môn/chủ đề có điểm chẩn đoán thấp, hướng tới GPA mục tiêu ${Number(data.targetGPA).toFixed(2)}/4.`,
        weeks
    });
}

const normalizeAdvisingCourse = value => String(value || "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]/g, "");

function advisingWords(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
}

function safeLearningUrl(value) {
    const raw = String(value || "").trim();
    if (/^\/assets\/mentor-materials\/[0-9a-f-]{36}\.(pdf|mp4|webm)$/i.test(raw)) return raw;
    if (/^\/assets\/(?:materials\/[A-Za-z0-9_-]+\.pdf|videos\/[A-Za-z0-9_-]+\.mp4)$/i.test(raw)) return raw;
    try {
        const parsed = new URL(raw);
        return ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : "";
    } catch (_) { return ""; }
}

function resourceKeysForTopic(courseCode, topicName) {
    const code = String(courseCode || "").trim().toUpperCase();
    const normalizedTopic = normalizeAdvisingCourse(topicName);
    const explicit = Object.entries(advisingResourceMap[code] || {}).find(([name]) =>
        normalizeAdvisingCourse(name) === normalizedTopic
    );
    if (explicit) return explicit[1].filter(key => learningResourceIndex.has(key));

    const course = courseDetails.find(item => String(item?.id || "").toUpperCase() === code);
    if (!course || !normalizedTopic) return [];
    const topicWords = new Set(advisingWords(topicName).filter(word => word.length > 2));
    const score = value => {
        const words = new Set(advisingWords(value).filter(word => word.length > 2));
        const overlap = [...topicWords].filter(word => words.has(word)).length;
        return topicWords.size ? overlap / topicWords.size : 0;
    };
    const lessonMatches = [];
    course.chapters.forEach((chapter, chapterIndex) => {
        (chapter.lessons || []).forEach((lesson, lessonIndex) => {
            const match = score(`${chapter.title} ${lesson.title}`);
            if (match >= 0.34) lessonMatches.push({ chapterIndex, lessonIndex, score: match });
        });
    });
    if (lessonMatches.length) return lessonMatches.sort((a, b) => b.score - a.score).slice(0, 3).map(item =>
        `${code}-C${String(item.chapterIndex + 1).padStart(2, "0")}-B${String(item.lessonIndex + 1).padStart(2, "0")}`
    ).filter(key => learningResourceIndex.has(key));

    let bestChapter = null;
    course.chapters.forEach((chapter, chapterIndex) => {
        const match = score(chapter.title);
        if (!bestChapter || match > bestChapter.score) bestChapter = { chapter, chapterIndex, score: match };
    });
    if (bestChapter?.score >= 0.5) return (bestChapter.chapter.lessons || []).map((_, lessonIndex) =>
        `${code}-C${String(bestChapter.chapterIndex + 1).padStart(2, "0")}-B${String(lessonIndex + 1).padStart(2, "0")}`
    ).filter(key => learningResourceIndex.has(key));
    // Môn đã có trong kho nhưng tên chủ đề của lộ trình không khớp hoàn toàn:
    // vẫn dùng bộ tài liệu nhập môn của chính môn đó thay vì hiện khung trống.
    const firstChapter = course.chapters[0];
    return (firstChapter?.lessons || []).slice(0, 3).map((_, lessonIndex) =>
        `${code}-C01-B${String(lessonIndex + 1).padStart(2, "0")}`
    ).filter(key => learningResourceIndex.has(key));
}

function hasAvailableCatalogResources(courseCode, topicName) {
    return resourceKeysForTopic(courseCode, topicName).some(key =>
        (learningResourceIndex.get(key)?.resources || []).length > 0
    );
}

function attachRoadmapResources(roadmap, diagnosticCourses = [], context = {}) {
    if (!roadmap || !Array.isArray(roadmap.weeks)) return roadmap;
    const courseMap = new Map(diagnosticCourses.map(course => [String(course.courseId || "").toUpperCase(), course]));
    const catalogCourses = courseDetails.filter(course => course?.id && Array.isArray(course.chapters)).map(course => ({
        courseId: course.id, courseName: course.name,
        topics: course.chapters.map(chapter => ({ name: chapter.title, percentage: 100 }))
    }));
    const weakestScore = course => Math.min(...(course.topics || []).map(topic => Number(topic.percentage ?? 100)), 100);
    const courseChoices = diagnosticCourses.length
        ? [...diagnosticCourses].sort((a, b) => weakestScore(a) - weakestScore(b))
        : catalogCourses;
    let inferredTaskIndex = 0;
    for (const week of roadmap.weeks) for (const task of week.tasks) {
        if (/^(hướng dẫn thực hiện nhiệm vụ|nhiệm vụ học tập|học tập theo lộ trình)$/i.test(String(task.topicName || "").trim())) task.topicName = "";
        let code = String(task.courseCode || "").trim().toUpperCase();
        let course = courseMap.get(code);
        if (!course) {
            const haystack = normalizeAdvisingCourse(`${task.title} ${task.topicName}`);
            course = diagnosticCourses.find(item => haystack.includes(normalizeAdvisingCourse(item.courseId))
                || haystack.includes(normalizeAdvisingCourse(item.courseName)));
            code = String(course?.courseId || "").toUpperCase();
        }
        if (!course && code) course = courseChoices.find(item => String(item.courseId).toUpperCase() === code);
        if (!course && !code) {
            const haystack = normalizeAdvisingCourse(`${task.title} ${task.topicName}`);
            course = courseChoices.find(item => haystack.includes(normalizeAdvisingCourse(item.courseId))
                || haystack.includes(normalizeAdvisingCourse(item.courseName)));
            if (!course && courseChoices.length) course = courseChoices[inferredTaskIndex % courseChoices.length];
            code = String(course?.courseId || "").toUpperCase();
        }
        task.courseCode = code;
        let diagnosticTopic = course?.topics?.find(topic =>
            normalizeAdvisingCourse(topic.name) === normalizeAdvisingCourse(task.topicName)
        );
        if (!diagnosticTopic && course?.topics?.length) {
            const titleWords = new Set(advisingWords(`${task.topicName} ${task.title}`).filter(word => word.length > 2));
            diagnosticTopic = course.topics.map(topic => {
                const words = new Set(advisingWords(topic.name).filter(word => word.length > 2));
                return { ...topic, match: words.size ? [...words].filter(word => titleWords.has(word)).length / words.size : 0 };
            }).sort((a, b) => b.match - a.match)[0];
            if (diagnosticTopic?.match < 0.5) diagnosticTopic = null;
        }
        if (!diagnosticTopic && !task.topicName && course?.topics?.length) {
            const rankedTopics = [...course.topics].sort((a, b) => Number(a.percentage ?? 100) - Number(b.percentage ?? 100));
            diagnosticTopic = rankedTopics[inferredTaskIndex % rankedTopics.length];
        }
        if (diagnosticTopic) task.topicName = diagnosticTopic.name;
        if (!task.topicName && code) task.topicName = courseDetails.find(item => String(item.id).toUpperCase() === code)?.chapters?.[0]?.title || "Kiến thức nền tảng";
        const keys = diagnosticTopic?.resourceKeys?.length ? diagnosticTopic.resourceKeys
            : resourceKeysForTopic(code, task.topicName || task.title);
        task.resourceKeys = [...new Set(keys)].filter(key => learningResourceIndex.get(key)?.courseCode === code);
        const catalog = task.resourceKeys.flatMap(key => learningResourceIndex.get(key)?.resources || [])
            .map(item => ({ ...item, source: "catalog" }));
        const legacyMentor = db.prepare(`SELECT id, title, kind, url, topic_name AS topicName,
                task_title AS taskTitle, stage_title AS stageTitle
            FROM mentor_learning_resources WHERE course_code = ? AND student_id = 0 AND task_id = ''`).all(code)
            .filter(item => normalizeAdvisingCourse(item.topicName) === normalizeAdvisingCourse(task.topicName));
        const scopedMentor = context.studentId
            ? db.prepare(`SELECT id, title, kind, url, topic_name AS topicName, roadmap_id AS roadmapId,
                    task_id AS taskId, task_title AS taskTitle, stage_title AS stageTitle
                FROM mentor_learning_resources WHERE course_code = ? AND student_id = ?`).all(code, Number(context.studentId))
                .filter(item => {
                    const exactTask = context.roadmapId && String(item.roadmapId) === String(context.roadmapId)
                        && String(item.taskId) === String(task.id);
                    const sameTask = normalizeAdvisingCourse(item.topicName) === normalizeAdvisingCourse(task.topicName)
                        && normalizeAdvisingCourse(item.taskTitle) === normalizeAdvisingCourse(task.title);
                    return exactTask || sameTask;
                })
            : [];
        const mentor = [...legacyMentor, ...scopedMentor]
            .map(item => ({ key: item.id, title: item.title, kind: item.kind, url: safeLearningUrl(item.url), source: "mentor",
                taskTitle: item.taskTitle || "", stageTitle: item.stageTitle || "" }))
            .filter(item => item.url);
        task.resources = [...mentor, ...catalog];
        inferredTaskIndex += 1;
    }
    return roadmap;
}

function diagnosticCoursesForForecast(userId, forecastId) {
    if (!forecastId) return [];
    const rows = db.prepare("SELECT course_key, result_json FROM advising_test_results WHERE user_id = ? AND forecast_id = ?")
        .all(userId, forecastId);
    const resultMap = new Map(rows.map(row => [String(row.course_key).toUpperCase(), JSON.parse(row.result_json)]));
    const forecastRow = db.prepare("SELECT forecast_json FROM student_forecasts WHERE id = ? AND user_id = ?").get(forecastId, userId);
    let forecast = null;
    try { forecast = forecastRow ? JSON.parse(forecastRow.forecast_json) : null; } catch (_) {}
    const selectedCourses = Array.isArray(forecast?.courses) ? forecast.courses : [];
    const courseCodes = new Set([...selectedCourses.map(course => String(course.code || course.courseId || "").toUpperCase()), ...resultMap.keys()]);
    return [...courseCodes].filter(Boolean).map(courseCode => {
        const result = resultMap.get(courseCode) || {};
        const catalogCourse = courseDetails.find(item => String(item.id).toUpperCase() === courseCode);
        const selectedCourse = selectedCourses.find(item => String(item.code || item.courseId || "").toUpperCase() === courseCode);
        return {
            courseId: courseCode,
            courseName: result.course?.name || selectedCourse?.name || catalogCourse?.name || courseCode,
            topics: (result.topics || catalogCourse?.chapters?.map(chapter => ({ name: chapter.title, percentage: 100 })) || [])
                .map(topic => ({ ...topic, resourceKeys: resourceKeysForTopic(courseCode, topic.name) }))
        };
    });
}

function preserveRoadmapTaskContext(roadmap, parentRoadmap, context = {}) {
    if (!roadmap || !parentRoadmap) return roadmap;
    const parentTasks = new Map((parentRoadmap.weeks || []).flatMap(week =>
        (week.tasks || []).map(task => [String(task.id), task])
    ));
    for (const week of roadmap.weeks || []) for (const task of week.tasks || []) {
        const prior = parentTasks.get(String(task.id));
        if (!prior) continue;
        if (!task.courseCode) task.courseCode = prior.courseCode || "";
        if (!task.topicName) task.topicName = prior.topicName || "";
        if (!task.resourceKeys?.length) task.resourceKeys = prior.resourceKeys || [];
    }
    return attachRoadmapResources(roadmap, [], context);
}

function completedTaskIdsForRoadmap(studentId, roadmapId) {
    const progressRow = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(studentId);
    let progress = null;
    try { progress = progressRow ? JSON.parse(progressRow.roadmap_json) : null; } catch (_) {}
    if (!progress || String(progress.roadmapId) !== String(roadmapId)) return [];
    return (progress.weeks || []).flatMap(week => (week.tasks || [])
        .filter(task => task.done === true).map(task => String(task.id)));
}

function preserveCompletedTasksForV2(roadmap, studentId, parentRoadmapId, parentRoadmap) {
    if (!roadmap?.weeks?.length || !parentRoadmap?.weeks?.length) return roadmap;
    const doneIds = new Set(completedTaskIdsForRoadmap(studentId, parentRoadmapId));
    if (!doneIds.size) return roadmap;

    const next = JSON.parse(JSON.stringify(roadmap));
    const usedCompleted = new Set();
    parentRoadmap.weeks.forEach((parentWeek, weekIndex) => {
        const completedTasks = (parentWeek.tasks || []).filter(task => doneIds.has(String(task.id)));
        if (!completedTasks.length) return;
        const originalTasks = parentWeek.tasks || [];
        const weekIsComplete = originalTasks.length > 0 && originalTasks.every(task => doneIds.has(String(task.id)));
        if (weekIsComplete) {
            next.weeks[weekIndex] = JSON.parse(JSON.stringify(parentWeek));
            completedTasks.forEach(task => usedCompleted.add(String(task.id)));
            return;
        }

        const targetWeek = next.weeks[weekIndex] || { title: parentWeek.title, subtitle: parentWeek.subtitle, tasks: [] };
        const proposedTasks = (targetWeek.tasks || []).filter(task => !doneIds.has(String(task.id)));
        completedTasks.forEach(completedTask => {
            const originalIndex = originalTasks.findIndex(task => String(task.id) === String(completedTask.id));
            proposedTasks.splice(Math.min(Math.max(originalIndex, 0), proposedTasks.length), 0,
                JSON.parse(JSON.stringify(completedTask)));
            usedCompleted.add(String(completedTask.id));
        });
        targetWeek.tasks = proposedTasks;
        next.weeks[weekIndex] = targetWeek;
    });

    // A completed task cannot be moved to another week or duplicated by a V2 draft.
    next.weeks.forEach((week, weekIndex) => {
        if (!week) return;
        week.tasks = (week.tasks || []).filter(task => !doneIds.has(String(task.id)) ||
            (weekIndex < parentRoadmap.weeks.length && (parentRoadmap.weeks[weekIndex].tasks || [])
                .some(original => String(original.id) === String(task.id))));
    });
    return next;
}

function completedTopicsForUser(userId) {
    const row = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(userId);
    if (!row) return [];
    let progress;
    try { progress = JSON.parse(row.roadmap_json); } catch (_) { return []; }
    const doneIds = new Set((progress.weeks || []).flatMap(week =>
        (week.tasks || []).filter(task => task.done).map(task => String(task.id))
    ));
    const completed = new Map();
    const source = progress.roadmapId
        ? db.prepare("SELECT roadmap_json FROM advising_roadmaps WHERE id = ? AND student_id = ?").get(progress.roadmapId, userId)
        : null;
    if (source) {
        try {
            const roadmap = JSON.parse(source.roadmap_json);
            for (const week of roadmap.weeks || []) for (const task of week.tasks || []) {
                if (!doneIds.has(String(task.id)) || !task.courseCode || !task.topicName) continue;
                const key = `${task.courseCode}::${normalizeAdvisingCourse(task.topicName)}`;
                completed.set(key, { courseCode: task.courseCode, topicName: task.topicName });
            }
        } catch (_) {}
    }
    for (const stage of progress.completedHistory || []) for (const task of stage.tasks || []) {
        if (!task.courseCode || !task.topicName) continue;
        const key = `${task.courseCode}::${normalizeAdvisingCourse(task.topicName)}`;
        completed.set(key, { courseCode: task.courseCode, topicName: task.topicName });
    }
    return [...completed.values()];
}

function buildProgressSnapshot(userId, roadmapId, canonicalRoadmap) {
    const savedRow = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(userId);
    let previous = null;
    try { previous = savedRow ? JSON.parse(savedRow.roadmap_json) : null; } catch (_) {}
    const sourceRow = previous?.roadmapId
        ? db.prepare("SELECT roadmap_json FROM advising_roadmaps WHERE id = ? AND student_id = ?").get(previous.roadmapId, userId)
        : null;
    let previousCanonical = null;
    try { previousCanonical = sourceRow ? sanitizeRoadmap(JSON.parse(sourceRow.roadmap_json)) : null; } catch (_) {}
    const previousSourceTasks = new Map((previousCanonical?.weeks || []).flatMap(week => week.tasks.map(task => [String(task.id), task])));
    const signature = task => [String(task.courseCode || "").toUpperCase(), normalizeAdvisingCourse(task.topicName), normalizeAdvisingCourse(task.title || task.text)].join("::");
    const previousDone = new Map((previous?.weeks || []).flatMap(week =>
        (week.tasks || []).filter(task => task.done).map(task => {
            const sourceTask = previousSourceTasks.get(String(task.id)) || task;
            return [signature(sourceTask), task];
        })
    ));
    const newSignatures = new Set(canonicalRoadmap.weeks.flatMap(week => week.tasks.map(signature)));
    const history = Array.isArray(previous?.completedHistory) ? previous.completedHistory : [];
    if (previous && Array.isArray(previous.weeks)) {
        const sourceWeeks = previousCanonical?.weeks || [];
        previous.weeks.forEach((oldWeek, index) => {
            const canonicalWeek = sourceWeeks[index] || {};
            const completedTasks = (oldWeek.tasks || []).filter(task => {
                if (!task.done) return false;
                const sourceTask = (canonicalWeek.tasks || []).find(item => String(item.id) === String(task.id)) || task;
                return !newSignatures.has(signature(sourceTask));
            }).map(task => {
                const sourceTask = (canonicalWeek.tasks || []).find(item => String(item.id) === String(task.id)) || {};
                return {
                    id: String(task.id), text: String(task.text || sourceTask.title || "Nhiệm vụ đã hoàn thành"),
                    courseCode: sourceTask.courseCode || task.courseCode || "",
                    topicName: sourceTask.topicName || task.topicName || "",
                    completedAt: task.completedAt || null
                };
            });
            if (!completedTasks.length) return;
            const historyId = `${previous.roadmapId || "legacy"}:stage:${index + 1}`;
            if (history.some(item => item.id === historyId)) return;
            history.push({
                id: historyId,
                title: String(canonicalWeek.title || oldWeek.title || `Giai đoạn ${index + 1}`),
                subtitle: String(canonicalWeek.subtitle || oldWeek.subtitle || "Lộ trình trước"),
                fullyCompleted: (oldWeek.tasks || []).length > 0 && (oldWeek.tasks || []).every(task => task.done),
                tasks: completedTasks
            });
        });
    }
    const snapshot = {
        version: 2,
        roadmapId,
        title: canonicalRoadmap.title,
        goal: canonicalRoadmap.goal,
        completedHistory: history.slice(-60),
        weeks: canonicalRoadmap.weeks.map(week => ({
            title: week.title, subtitle: week.subtitle, duration: "7 ngày",
            tasks: week.tasks.map(task => {
                const progress = previousDone.get(signature(task));
                const wasDone = Boolean(progress);
                return {
                    id: task.id, text: task.title, done: wasDone,
                    completedAt: wasDone ? (progress.completedAt || new Date().toISOString()) : null,
                    courseCode: task.courseCode || "", topicName: task.topicName || "",
                    resourceKeys: task.resourceKeys || [], resources: task.resources || []
                };
            })
        }))
    };
    return snapshot;
}

function saveProgressSnapshot(userId, roadmapId, canonicalRoadmap) {
    const snapshot = buildProgressSnapshot(userId, roadmapId, canonicalRoadmap);
    db.prepare(`INSERT INTO student_progress (user_id, roadmap_json, updated_at)
        VALUES (?, ?, datetime('now'))
        ON CONFLICT(user_id) DO UPDATE SET roadmap_json = excluded.roadmap_json, updated_at = datetime('now')`)
        .run(userId, JSON.stringify(snapshot));
    return snapshot;
}

async function makeQuestionBank(course) {
    const code = String(course.code || "").trim().toUpperCase();
    const normalizedName = normalizeAdvisingCourse(course.name);
    const curated = advisingQuestionBank.find(item =>
        (item.courseId && String(item.courseId).toUpperCase() === code) ||
        [item.name, ...(item.aliases || [])].map(normalizeAdvisingCourse).includes(normalizedName)
    );
    if (curated) {
        const bank = { ...curated, key: code, courseId: code, name: course.name };
        db.prepare(`INSERT INTO advising_generated_question_banks (course_code, course_name, bank_json)
            VALUES (?, ?, ?) ON CONFLICT(course_code) DO NOTHING`)
            .run(code, course.name, JSON.stringify(bank));
        return bank;
    }
    const cached = db.prepare("SELECT bank_json FROM advising_generated_question_banks WHERE course_code = ?").get(code);
    if (cached) {
        const bank = JSON.parse(cached.bank_json);
        bank.name = course.name;
        return bank;
    }
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Chưa cấu hình GEMINI_API_KEY để tạo câu hỏi cho môn chưa có ngân hàng mẫu.");
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const upstream = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
            systemInstruction: { parts: [{ text: "Bạn là người soạn bài kiểm tra đầu vào cho sinh viên đại học. Soạn câu hỏi trắc nghiệm tiếng Việt đúng kiến thức nền tảng của môn học được nêu. Trả lời chỉ bằng JSON hợp lệ có dạng {questions:[{id:string,topic:string,weight:number,level:string,text:string,choices:[string,string,string,string],correct:number,explain:string}]}. Tạo đúng 6 câu, chia đều ít nhất 3 chủ đề; correct là chỉ số từ 0 đến 3. Tránh câu mẹo, câu mơ hồ và nội dung phụ thuộc giáo trình riêng. Không tạo câu hỏi nếu không chắc kiến thức; khi đó tạo câu hỏi nhập môn khái quát nhất của môn." }] },
            contents: [{ role: "user", parts: [{ text: JSON.stringify({ courseCode: code, courseName: course.name, instruction: "Bài kiểm tra chẩn đoán, không phải đề thi chính thức." }) }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 3500 }
        }),
        signal: AbortSignal.timeout(60000)
    });
    if (!upstream.ok) throw new Error(`Gemini không tạo được câu hỏi cho ${course.name} (HTTP ${upstream.status}).`);
    const payload = await upstream.json();
    const raw = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!raw) throw new Error(`Gemini chưa tạo câu hỏi cho ${course.name}.`);
    const generated = JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
    const questions = generated.questions;
    const valid = Array.isArray(questions) && questions.length === 6 && questions.every((q, i) =>
        q && typeof q.topic === "string" && q.topic.trim().length <= 100 &&
        typeof q.text === "string" && q.text.trim().length <= 500 &&
        Array.isArray(q.choices) && q.choices.length === 4 && q.choices.every(c => typeof c === "string" && c.trim().length <= 240) &&
        Number.isInteger(q.correct) && q.correct >= 0 && q.correct <= 3 &&
        Number.isInteger(q.weight) && q.weight >= 1 && q.weight <= 3 &&
        typeof q.explain === "string" && q.explain.trim().length <= 500
    );
    if (!valid) throw new Error(`Bộ câu hỏi tạo cho ${course.name} chưa đạt cấu trúc hợp lệ.`);
    const bank = {
        key: code, courseId: code, name: course.name, aliases: [], description: "Bộ câu hỏi chẩn đoán được tạo riêng cho môn trong dự phóng.",
        generated: true,
        questions: questions.map((q, i) => ({ ...q, id: `${code.toLowerCase()}-${i + 1}`, level: String(q.level || "Vận dụng").slice(0, 30) }))
    };
    db.prepare(`INSERT INTO advising_generated_question_banks (course_code, course_name, bank_json)
        VALUES (?, ?, ?) ON CONFLICT(course_code) DO UPDATE SET course_name = excluded.course_name, bank_json = excluded.bank_json, created_at = datetime('now')`)
        .run(code, course.name, JSON.stringify(bank));
    return bank;
}

app.get("/api/advising/question-bank", requireAdvisingUser, async function (req, res) {
    try {
        const forecastRow = db.prepare("SELECT id, forecast_json FROM student_forecasts WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1").get(req.user.id);
        if (!forecastRow) return res.json({ forecastId: null, forecast: null, courses: [], generatedCount: 0 });
        const forecast = JSON.parse(forecastRow.forecast_json);
        if (!Array.isArray(forecast.courses) || !forecast.courses.length) return res.status(409).json({ message: "Dự phóng GPA chưa có môn học để kiểm tra." });
        if (forecast.courses.length > 12) return res.status(409).json({ message: "Trang tư vấn hỗ trợ tối đa 12 môn trong một lần dự phóng." });
        const courses = [];
        for (const course of forecast.courses) courses.push(await makeQuestionBank(course));
        res.set("Cache-Control", "no-store");
        // Never expose the answer key or explanations before the server grades a submission.
        const publicCourses = courses.map(course => ({
            key: course.key,
            courseId: course.courseId,
            name: course.name,
            aliases: course.aliases,
            description: course.description,
            generated: course.generated,
            questions: course.questions.map(({ id, topic, weight, level, text, choices }) => ({ id, topic, weight, level, text, choices }))
        }));
        return res.json({ forecastId: forecastRow.id, forecast, courses: publicCourses, generatedCount: courses.filter(item => item.generated).length });
    } catch (error) {
        console.error("Advising question generation failed:", error.message || error.name || "Error");
        return res.status(502).json({ message: error.message || "Không thể tải ngân hàng câu hỏi. Hãy thử lại." });
    }
});

app.post("/api/advising/tests/submit", sameOrigin, requireAdvisingUser, function (req, res) {
    const { forecastId, courseKey, answers } = req.body || {};
    const forecastRow = db.prepare("SELECT forecast_json FROM student_forecasts WHERE id = ? AND user_id = ?")
        .get(String(forecastId || ""), req.user.id);
    if (!forecastRow) return res.status(404).json({ message: "Không tìm thấy dự phóng của tài khoản này." });
    const bankRow = db.prepare("SELECT bank_json FROM advising_generated_question_banks WHERE course_code = ?").get(String(courseKey || "").toUpperCase());
    const course = bankRow ? JSON.parse(bankRow.bank_json) : null;
    if (!course) return res.status(404).json({ message: "Không tìm thấy bộ câu hỏi của môn này. Hãy tải lại trang tư vấn." });
    const forecast = JSON.parse(forecastRow.forecast_json);
    const forecastCourse = (forecast.courses || []).find(item => String(item.code || "").toUpperCase() === String(courseKey || "").toUpperCase());
    if (!forecastCourse) {
        return res.status(403).json({ message: "Môn này không thuộc dự phóng đã chọn." });
    }
    if (!answers || typeof answers !== "object" || Array.isArray(answers)
        || course.questions.some(question => answers[question.id] !== undefined &&
            (!Number.isInteger(answers[question.id]) || answers[question.id] < 0 || answers[question.id] >= question.choices.length))) {
        return res.status(400).json({ message: "Câu trả lời không hợp lệ." });
    }

    const topics = new Map();
    let earned = 0, possible = 0, correctCount = 0;
    for (const question of course.questions) {
        if (!topics.has(question.topic)) topics.set(question.topic, { name: question.topic, earned: 0, possible: 0, correct: 0, count: 0 });
        const topic = topics.get(question.topic);
        topic.possible += question.weight;
        topic.count += 1;
        possible += question.weight;
        if (answers[question.id] === question.correct) {
            topic.earned += question.weight;
            topic.correct += 1;
            earned += question.weight;
            correctCount += 1;
        }
    }
    const topicsResult = [...topics.values()].map(topic => ({
        ...topic, percentage: Math.round(topic.earned / topic.possible * 100)
    }));
    const result = {
        course, answers, earned, possible, correctCount,
        percentage: Math.round(earned / possible * 100), topics: topicsResult
    };
    const saveAttempt = db.prepare(`INSERT INTO advising_test_attempts (user_id, forecast_id, course_key, answers_json, result_json)
        VALUES (?, ?, ?, ?, ?)`);
    const saveLatest = db.prepare(`INSERT INTO advising_test_results (user_id, forecast_id, course_key, answers_json, result_json, submitted_at)
        VALUES (?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(user_id, forecast_id, course_key) DO UPDATE SET
            answers_json = excluded.answers_json, result_json = excluded.result_json, submitted_at = datetime('now')`);
    const save = db.transaction(() => {
        saveAttempt.run(req.user.id, forecastId, courseKey, JSON.stringify(answers), JSON.stringify(result));
        saveLatest.run(req.user.id, forecastId, courseKey, JSON.stringify(answers), JSON.stringify(result));
    });
    save();
    res.set("Cache-Control", "no-store");
    return res.json({ result });
});

app.get("/api/advising/tests/results", requireAdvisingUser, function (req, res) {
    const forecastId = String(req.query.forecastId || "");
    const ownsForecast = db.prepare("SELECT 1 FROM student_forecasts WHERE id = ? AND user_id = ?")
        .get(forecastId, req.user.id);
    if (!ownsForecast) return res.status(404).json({ message: "Không tìm thấy dự phóng." });
    const rows = db.prepare(`SELECT course_key, result_json FROM advising_test_results
        WHERE user_id = ? AND forecast_id = ?`).all(req.user.id, forecastId);
    const results = Object.fromEntries(rows.map(row => [row.course_key, JSON.parse(row.result_json)]));
    res.set("Cache-Control", "no-store");
    return res.json({ results });
});

app.post("/api/advising/tests/reset", sameOrigin, requireAdvisingUser, function (req, res) {
    const forecastId = String(req.body?.forecastId || "");
    const ownsForecast = db.prepare("SELECT 1 FROM student_forecasts WHERE id = ? AND user_id = ?")
        .get(forecastId, req.user.id);
    if (!ownsForecast) return res.status(404).json({ message: "Không tìm thấy dự phóng." });
    // Kết quả hiện tại được xóa để bắt đầu lần làm mới; bảng attempts vẫn giữ lịch sử.
    db.prepare("DELETE FROM advising_test_results WHERE user_id = ? AND forecast_id = ?")
        .run(req.user.id, forecastId);
    return res.json({ reset: true });
});

app.post("/api/advising/roadmaps/generate", sameOrigin, limiter, requireAdvisingUser, async function (req, res) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(503).json({ message: "Backend chưa được cấu hình GEMINI_API_KEY." });
    const forecastId = String(req.body?.forecastId || "");
    const forecastRow = db.prepare("SELECT forecast_json FROM student_forecasts WHERE id = ? AND user_id = ?")
        .get(forecastId, req.user.id);
    if (!forecastRow) return res.status(404).json({ message: "Không tìm thấy dự phóng." });
    const forecast = JSON.parse(forecastRow.forecast_json);
    const settings = req.body?.settings || {};
    const hoursPerWeek = Number(settings.hoursPerWeek);
    const weeks = Number(settings.weeks);
    const learningStyle = String(settings.learningStyle || "");
    if (!Number.isInteger(hoursPerWeek) || hoursPerWeek < 2 || hoursPerWeek > 40
        || !Number.isInteger(weeks) || weeks < 2 || weeks > 12
        || !["practice", "reading", "mixed"].includes(learningStyle)) {
        return res.status(400).json({ message: "Thời gian và phong cách học không hợp lệ." });
    }
    const supported = (forecast.courses || []).map(course => ({
        key: String(course.code || "").toUpperCase(),
        name: course.name
    }));
    const rows = db.prepare("SELECT course_key, result_json FROM advising_test_results WHERE user_id = ? AND forecast_id = ?")
        .all(req.user.id, forecastId);
    const resultMap = new Map(rows.map(row => [row.course_key, JSON.parse(row.result_json)]));
    if (supported.some(course => !resultMap.has(course.key))) {
        return res.status(409).json({ message: "Hãy hoàn thành bài kiểm tra cho tất cả môn trong dự phóng trước." });
    }
    const analysis = supported.map((course, index) => {
        const result = resultMap.get(course.key);
        return {
            courseId: course.key,
            courseName: course.name,
            credits: forecast.courses[index].credits,
            predictedScore: Math.round(Number(forecast.courses[index].targetScore) * 10),
            testScore: Math.round(result.earned / result.possible * 100),
            scoreGap: Math.round(result.earned / result.possible * 100) - Math.round(Number(forecast.courses[index].targetScore) * 10),
            topics: result.topics.map(topic => ({
                name: topic.name, score: topic.percentage, priority: topic.percentage < 70 ? "high" : "normal",
                resourceKeys: resourceKeysForTopic(course.key, topic.name)
            }))
        };
    });
    const completedTopics = completedTopicsForUser(req.user.id);
    const promptData = {
        currentGPA: forecast.currentGPA, targetGPA: forecast.targetGPA, forecastGPA: forecast.forecastGPA,
        hoursPerWeek, weeks, learningStyle, courses: analysis, completedTopics
    };
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    try {
        let roadmap = null;
        let generationMethod = "gemini";
        try {
            const upstream = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: "Bạn là cố vấn học tập. Dựa vào JSON đầu vào để cá nhân hóa môn ưu tiên, nội dung nhiệm vụ, thời lượng và lịch học. Chỉ chọn courseCode và topicName đúng từ courses[].topics; ưu tiên điểm thấp. Nếu completedTopics có môn/chủ đề, xem đó là kiến thức đã học: không xếp lại nhiệm vụ nhập môn giống hệt; chỉ quay lại khi điểm chẩn đoán hiện tại cho thấy cần ôn, và khi đó hãy giao bài vận dụng/nâng cao. Không tự bịa tài liệu/URL. resourceKeys chỉ lấy từ danh sách của chủ đề đã chọn, nếu không có thì để []. Trả đúng số tuần; mỗi tuần có tasks không rỗng; duration 15-240 phút; tổng mỗi tuần không vượt hoursPerWeek*60. Giữ nguyên id khi tạo lại hoặc điều chỉnh một nhiệm vụ đã có. Chỉ trả JSON {title,goal,weeks:[{title,subtitle,checkpoint,tasks:[{id,day,title,detail,duration,priority,resource,courseCode,topicName,resourceKeys}]}]}." }] },
                    contents: [{ role: "user", parts: [{ text: JSON.stringify(promptData) }] }],
                    generationConfig: { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 5000 }
                }),
                signal: AbortSignal.timeout(45000)
            });
            if (!upstream.ok) {
                console.error("Gemini roadmap API returned HTTP", upstream.status);
            } else {
                const payload = await upstream.json();
                const generated = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
                if (generated) {
                    const cleaned = generated.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
                    roadmap = sanitizeRoadmap(JSON.parse(cleaned));
                }
            }
        } catch (generationError) {
            console.error("Gemini roadmap generation failed; using personalized fallback:", generationError.name || "Error");
        }
        if (!roadmap || roadmap.weeks.length !== weeks
            || roadmap.weeks.some(week => week.tasks.reduce((sum, task) => sum + task.duration, 0) > hoursPerWeek * 60)) {
            roadmap = buildFallbackRoadmap(promptData);
            generationMethod = "personalized-fallback";
        }
        if (!roadmap || roadmap.weeks.length !== weeks) {
            return res.status(500).json({ message: "Không thể tạo lộ trình từ dữ liệu hiện có. Hãy kiểm tra số giờ và số tuần." });
        }
        roadmap = attachRoadmapResources(roadmap, analysis);
        const existing = db.prepare("SELECT id FROM advising_roadmaps WHERE student_id = ? AND forecast_id = ? ORDER BY version DESC LIMIT 1")
            .get(req.user.id, forecastId);
        const pending = db.prepare("SELECT 1 FROM advising_roadmaps WHERE student_id = ? AND forecast_id = ? AND status = 'offered'")
            .get(req.user.id, forecastId);
        if (pending) return res.status(409).json({ message: "Đang có đề xuất V2 chờ bạn phản hồi. Hãy chọn chấp nhận hoặc từ chối trước." });
        const version = db.prepare("SELECT COALESCE(MAX(version), 0) + 1 AS version FROM advising_roadmaps WHERE student_id = ? AND forecast_id = ?")
            .get(req.user.id, forecastId).version;
        const id = crypto.randomUUID();
        const saveRoadmap = db.transaction(() => {
            if (existing) db.prepare("UPDATE advising_roadmaps SET status = 'archived' WHERE id = ?").run(existing.id);
            db.prepare(`INSERT INTO advising_roadmaps (id, student_id, forecast_id, version, parent_id, status, roadmap_json)
                VALUES (?, ?, ?, ?, ?, 'active', ?)`)
                .run(id, req.user.id, forecastId, version, existing?.id || null, JSON.stringify(roadmap));
        });
        saveRoadmap();
        res.set("Cache-Control", "no-store");
        return res.status(201).json({ roadmapId: id, version, status: "active", roadmap, generationMethod });
    } catch (error) {
        console.error("Roadmap generation failed:", error.name || "Error");
        return res.status(502).json({ message: "Không thể tạo lộ trình hợp lệ. Vui lòng thử lại." });
    }
});

app.post("/api/advising/roadmaps", sameOrigin, requireAdvisingUser, function (req, res) {
    const forecastId = String(req.body?.forecastId || "");
    const ownsForecast = db.prepare("SELECT 1 FROM student_forecasts WHERE id = ? AND user_id = ?")
        .get(forecastId, req.user.id);
    if (!ownsForecast) return res.status(404).json({ message: "Không tìm thấy dự phóng." });
    const roadmap = sanitizeRoadmap(req.body?.roadmap);
    if (!roadmap) return res.status(400).json({ message: "Nội dung lộ trình không hợp lệ." });
    const existing = db.prepare("SELECT id FROM advising_roadmaps WHERE student_id = ? AND forecast_id = ? ORDER BY version DESC LIMIT 1")
        .get(req.user.id, forecastId);
    if (existing) return res.status(409).json({ message: "Lộ trình cho dự phóng này đã được tạo." });
    const id = crypto.randomUUID();
    db.prepare(`INSERT INTO advising_roadmaps (id, student_id, forecast_id, version, status, roadmap_json)
        VALUES (?, ?, ?, 1, 'active', ?)`)
        .run(id, req.user.id, forecastId, JSON.stringify(roadmap));
    res.set("Cache-Control", "no-store");
    return res.status(201).json({ roadmapId: id, version: 1, status: "active", roadmap });
});

app.post("/api/advising/roadmaps/:id/revise", sameOrigin, requireAdvisingUser, function (req, res) {
    const parent = db.prepare(`SELECT * FROM advising_roadmaps WHERE id = ? AND student_id = ?
        AND status IN ('active', 'accepted')`).get(req.params.id, req.user.id);
    if (!parent) return res.status(404).json({ message: "Không tìm thấy lộ trình đang áp dụng." });
    const roadmap = sanitizeRoadmap(req.body?.roadmap);
    if (!roadmap) return res.status(400).json({ message: "Nội dung lộ trình không hợp lệ." });
    const version = db.prepare("SELECT COALESCE(MAX(version), 0) + 1 AS version FROM advising_roadmaps WHERE student_id = ? AND forecast_id = ?")
        .get(req.user.id, parent.forecast_id).version;
    const id = crypto.randomUUID();
    const tx = db.transaction(() => {
        db.prepare("UPDATE advising_roadmaps SET status = 'archived' WHERE id = ?").run(parent.id);
        db.prepare(`INSERT INTO advising_roadmaps
            (id, student_id, forecast_id, version, parent_id, status, roadmap_json)
            VALUES (?, ?, ?, ?, ?, 'active', ?)`)
            .run(id, req.user.id, parent.forecast_id, version, parent.id, JSON.stringify(roadmap));
    });
    tx();
    return res.status(201).json({ roadmapId: id, version, status: "active", roadmap });
});

app.get("/api/advising/roadmaps", requireAdvisingUser, function (req, res) {
    const rows = db.prepare(`SELECT id, forecast_id AS forecastId, version, parent_id AS parentId,
        status, roadmap_json, mentor_note AS mentorNote, created_at AS createdAt, reviewed_at AS reviewedAt
        FROM advising_roadmaps WHERE student_id = ? ORDER BY version`).all(req.user.id);
    res.set("Cache-Control", "no-store");
    return res.json({ roadmaps: rows.map(row => ({ ...row, roadmap: JSON.parse(row.roadmap_json) })) });
});

app.post("/api/advising/roadmaps/:id/decision", sameOrigin, requireAdvisingUser, function (req, res) {
    const decision = req.body?.decision;
    if (!["accept", "reject"].includes(decision)) return res.status(400).json({ message: "Lựa chọn không hợp lệ." });
    const proposal = db.prepare("SELECT * FROM advising_roadmaps WHERE id = ? AND student_id = ? AND status = 'offered'")
        .get(req.params.id, req.user.id);
    if (!proposal) return res.status(404).json({ message: "Không tìm thấy đề xuất V2 đang chờ." });
    const tx = db.transaction(() => {
        db.prepare("UPDATE advising_roadmaps SET status = ? WHERE id = ?")
            .run(decision === "accept" ? "accepted" : "rejected", proposal.id);
        if (decision === "accept") {
            const assessment = db.prepare(`SELECT recommendation, proposed_target_gpa AS proposedTargetGpa
                FROM mentor_goal_assessments WHERE roadmap_id = ?`).get(proposal.id);
            if (assessment?.recommendation === "lower_target" && Number.isFinite(Number(assessment.proposedTargetGpa))) {
                const forecast = db.prepare("SELECT forecast_json FROM student_forecasts WHERE id = ? AND user_id = ?")
                    .get(proposal.forecast_id, req.user.id);
                if (forecast) {
                    const data = JSON.parse(forecast.forecast_json);
                    data.targetGPA = Number(assessment.proposedTargetGpa);
                    db.prepare("UPDATE student_forecasts SET forecast_json = ? WHERE id = ? AND user_id = ?")
                        .run(JSON.stringify(data), proposal.forecast_id, req.user.id);
                }
            }
        }
        if (decision === "accept" && proposal.parent_id) {
            db.prepare("UPDATE advising_roadmaps SET status = 'archived' WHERE id = ? AND student_id = ?")
                .run(proposal.parent_id, req.user.id);
        }
    });
    tx();
    if (decision === "accept") {
        const canonical = attachRoadmapResources(sanitizeRoadmap(JSON.parse(proposal.roadmap_json)), [],
            { studentId: req.user.id, roadmapId: proposal.id });
        if (!canonical) return res.status(500).json({ message: "V2 đã được chấp nhận nhưng không thể tạo bản Tiến độ." });
        saveProgressSnapshot(req.user.id, proposal.id, canonical);
    }
    return res.json({ decision, roadmapId: proposal.id, progressUpdated: decision === "accept" });
});

function mentorTopicAssignment(mentorId, studentId, courseCode, topicName, taskId = "") {
    const assigned = db.prepare("SELECT 1 FROM mentor_assignments WHERE student_id = ? AND mentor_id = ?")
        .get(studentId, mentorId);
    if (!assigned) return { error: "Sinh viên này chưa được phân công cho bạn.", status: 404 };
    const row = db.prepare(`SELECT id, roadmap_json FROM advising_roadmaps
        WHERE student_id = ? AND status IN ('active', 'accepted') ORDER BY version DESC LIMIT 1`).get(studentId);
    const roadmap = row ? sanitizeRoadmap(JSON.parse(row.roadmap_json)) : null;
    if (roadmap && !courseCode && !topicName && !taskId) return { roadmap, roadmapId: row.id };
    const task = roadmap?.weeks.flatMap(week => (week.tasks || []).map(item => ({ ...item, stageTitle: week.title || week.name || week.label || "Giai đoạn học tập" })))
        .find(item => String(item.id) === String(taskId)
            && String(item.courseCode || "").toUpperCase() === courseCode
            && normalizeAdvisingCourse(item.topicName) === normalizeAdvisingCourse(topicName));
    if (task && completedTaskIdsForRoadmap(studentId, row.id).includes(String(task.id))) {
        return { error: "Nhiệm vụ này đã hoàn thành. Tài liệu chỉ có thể gắn vào nhiệm vụ chưa hoàn thành.", status: 409 };
    }
    return task ? { roadmap, roadmapId: row.id, task } : { error: "Nhiệm vụ này không còn nằm trong lộ trình đang áp dụng.", status: 400 };
}

app.get("/api/mentor/students/:studentId/resources", requireMentor, function (req, res) {
    const studentId = Number(req.params.studentId);
    const assignment = mentorTopicAssignment(req.user.id, studentId, "", "");
    if (assignment.error && assignment.status === 404) return res.status(404).json({ message: assignment.error });
    const tasks = (assignment.roadmap?.weeks || []).flatMap(week => (week.tasks || []).map(task => ({
        taskId: String(task.id), taskTitle: task.title || "", stageTitle: week.title || week.name || week.label || "Giai đoạn học tập",
        courseCode: String(task.courseCode || "").toUpperCase(), topicName: task.topicName || ""
    })));
    const pairs = new Set(tasks.map(task => `${task.courseCode}::${normalizeAdvisingCourse(task.topicName)}`));
    const scopedIds = new Set(tasks.map(task => task.taskId));
    const resources = db.prepare(`SELECT id, course_code AS courseCode, topic_name AS topicName,
        title, kind, url, student_id AS studentId, roadmap_id AS roadmapId, task_id AS taskId,
        task_title AS taskTitle, stage_title AS stageTitle, created_at AS createdAt
        FROM mentor_learning_resources ORDER BY created_at DESC`).all()
        .filter(item => item.studentId === studentId && item.roadmapId === assignment.roadmapId && scopedIds.has(item.taskId)
            || item.studentId === 0 && pairs.has(`${item.courseCode.toUpperCase()}::${normalizeAdvisingCourse(item.topicName)}`))
        .map(item => ({ ...item, url: safeLearningUrl(item.url) }));
    return res.json({ resources });
});

app.post("/api/mentor/students/:studentId/resources", sameOrigin, requireMentor, function (req, res) {
    const studentId = Number(req.params.studentId);
    const courseCode = String(req.body?.courseCode || "").trim().toUpperCase().slice(0, 40);
    const topicName = String(req.body?.topicName || "").trim().slice(0, 120);
    const taskId = String(req.body?.taskId || "").trim().slice(0, 100);
    const title = String(req.body?.title || "").trim().slice(0, 160);
    const kind = String(req.body?.kind || "").trim().toLowerCase();
    const url = safeLearningUrl(req.body?.url);
    if (!courseCode || !topicName || !taskId || title.length < 2 || !["pdf", "video", "link"].includes(kind) || !url) {
        return res.status(400).json({ message: "Nhập tên, loại tài liệu và URL http/https hợp lệ." });
    }
    const assignment = mentorTopicAssignment(req.user.id, studentId, courseCode, topicName, taskId);
    if (assignment.error) return res.status(assignment.status).json({ message: assignment.error });
    const id = crypto.randomUUID();
    db.prepare(`INSERT INTO mentor_learning_resources
        (id, mentor_id, course_code, topic_name, title, kind, url, student_id, roadmap_id, task_id, task_title, stage_title)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, req.user.id, courseCode, topicName, title, kind, url, studentId, assignment.roadmapId, taskId,
            assignment.task.title || "", assignment.task.stageTitle || "");
    return res.status(201).json({ resource: { id, courseCode, topicName, taskId, taskTitle: assignment.task.title || "",
        stageTitle: assignment.task.stageTitle || "", title, kind, url } });
});

app.post("/api/mentor/students/:studentId/resources/upload", sameOrigin, requireMentor,
    express.raw({ type: ["application/pdf", "video/mp4", "video/webm"], limit: "100mb" }),
    function (req, res) {
        const studentId = Number(req.params.studentId);
        const courseCode = String(req.query.courseCode || "").trim().toUpperCase().slice(0, 40);
        const topicName = String(req.query.topicName || "").trim().slice(0, 120);
        const taskId = String(req.query.taskId || "").trim().slice(0, 100);
        const title = String(req.query.title || "").trim().slice(0, 160);
        const mime = String(req.headers["content-type"] || "").split(";")[0].toLowerCase();
        const extension = { "application/pdf": "pdf", "video/mp4": "mp4", "video/webm": "webm" }[mime];
        if (!extension || !Buffer.isBuffer(req.body) || !req.body.length || title.length < 2) {
            return res.status(400).json({ message: "Chỉ tải được file PDF, MP4 hoặc WebM hợp lệ (tối đa 100 MB)." });
        }
        const assignment = mentorTopicAssignment(req.user.id, studentId, courseCode, topicName, taskId);
        if (assignment.error) return res.status(assignment.status).json({ message: assignment.error });
        if (!taskId) return res.status(400).json({ message: "Chọn đúng giai đoạn và nhiệm vụ trước khi thêm tài liệu." });
        const id = crypto.randomUUID();
        const filename = `${id}.${extension}`;
        const uploadDir = path.join(root, "assets", "mentor-materials");
        const url = `/assets/mentor-materials/${filename}`;
        fs.mkdirSync(uploadDir, { recursive: true });
        try {
            fs.writeFileSync(path.join(uploadDir, filename), req.body, { flag: "wx" });
            db.prepare(`INSERT INTO mentor_learning_resources
                (id, mentor_id, course_code, topic_name, title, kind, url, student_id, roadmap_id, task_id, task_title, stage_title)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
                .run(id, req.user.id, courseCode, topicName, title, extension === "pdf" ? "pdf" : "video", url,
                    studentId, assignment.roadmapId, taskId, assignment.task.title || "", assignment.task.stageTitle || "");
        } catch (error) {
            try { fs.unlinkSync(path.join(uploadDir, filename)); } catch (_) {}
            console.error("Mentor learning resource save failed:", error.name || "Error");
            return res.status(500).json({ message: "Không lưu được tài liệu trên máy chủ." });
        }
        return res.status(201).json({ resource: { id, courseCode, topicName, taskId, taskTitle: assignment.task.title || "",
            stageTitle: assignment.task.stageTitle || "", title, kind: extension === "pdf" ? "pdf" : "video", url } });
    }
);

app.delete("/api/mentor/resources/:id", sameOrigin, requireMentor, function (req, res) {
    const resource = db.prepare("SELECT url FROM mentor_learning_resources WHERE id = ? AND mentor_id = ?")
        .get(req.params.id, req.user.id);
    if (!resource) return res.status(404).json({ message: "Không tìm thấy tài liệu hoặc bạn không có quyền gỡ." });
    db.prepare("DELETE FROM mentor_learning_resources WHERE id = ? AND mentor_id = ?").run(req.params.id, req.user.id);
    const uploaded = resource.url.match(/^\/assets\/mentor-materials\/([0-9a-f-]{36}\.(?:pdf|mp4|webm))$/i);
    if (uploaded) try { fs.unlinkSync(path.join(root, "assets", "mentor-materials", uploaded[1])); } catch (_) {}
    return res.json({ deleted: true });
});

app.get("/api/mentor/queue", requireMentor, function (req, res) {
    const rows = db.prepare(`SELECT u.id AS studentId, u.fullname AS studentName,
        r.id AS roadmapId, r.forecast_id AS forecastId, r.version, r.status,
        EXISTS(SELECT 1 FROM advising_roadmaps pending WHERE pending.student_id = u.id
            AND pending.forecast_id = r.forecast_id AND pending.status = 'offered') AS pendingProposal,
        r.roadmap_json AS roadmap, r.created_at AS createdAt
        FROM mentor_assignments a JOIN users u ON u.id = a.student_id
        LEFT JOIN advising_roadmaps r ON r.id = (
            SELECT id FROM advising_roadmaps r2 WHERE r2.student_id = u.id
                AND r2.status IN ('active', 'accepted')
            ORDER BY r2.version DESC LIMIT 1
        )
        WHERE a.mentor_id = ? ORDER BY r.created_at DESC, u.fullname COLLATE NOCASE`).all(req.user.id);
    res.set("Cache-Control", "no-store");
    return res.json({ students: rows.map(row => {
        const progressRow = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(row.studentId);
        let progressRoadmapId = ""; try { progressRoadmapId = progressRow ? JSON.parse(progressRow.roadmap_json).roadmapId : ""; } catch (_) {}
        const pendingLearningAlerts = progressRoadmapId ? latestLearningAlerts(row.studentId, progressRoadmapId).length : 0;
        return { ...row, pendingLearningAlerts, roadmap: row.roadmap ? JSON.parse(row.roadmap) : null };
    }) });
});

app.get("/api/mentor/students/:studentId/analysis", requireMentor, function (req, res) {
    const studentId = Number(req.params.studentId);
    const assigned = db.prepare("SELECT 1 FROM mentor_assignments WHERE student_id = ? AND mentor_id = ?")
        .get(studentId, req.user.id);
    if (!assigned) return res.status(404).json({ message: "Sinh viên này chưa được phân công cho bạn." });
    const roadmapForecast = db.prepare(`SELECT forecast_id AS id FROM advising_roadmaps
        WHERE student_id = ? AND status IN ('active', 'accepted', 'offered')
        ORDER BY version DESC LIMIT 1`).get(studentId);
    const forecast = roadmapForecast ? db.prepare(`SELECT id, forecast_json, created_at FROM student_forecasts
        WHERE id = ? AND user_id = ?`).get(roadmapForecast.id, studentId) : null;
    const results = forecast ? db.prepare(`SELECT course_key, result_json FROM advising_test_results
        WHERE user_id = ? AND forecast_id = ?`).all(studentId, forecast.id) : [];
    const roadmaps = db.prepare(`SELECT id, version, status, roadmap_json, mentor_note, created_at
        FROM advising_roadmaps WHERE student_id = ? ORDER BY version`).all(studentId);
    const progressRow = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(studentId);
    let progress = null; try { progress = progressRow ? JSON.parse(progressRow.roadmap_json) : null; } catch (_) {}
    const analysis = Object.fromEntries(results.map(row => [row.course_key, JSON.parse(row.result_json)]));
    const diagnosticCourses = Object.entries(analysis).map(([courseId, result]) => ({
        courseId, courseName: result.course?.name || courseId,
        topics: (result.topics || []).map(topic => ({ ...topic, resourceKeys: resourceKeysForTopic(courseId, topic.name) }))
    }));
    return res.json({
        forecast: forecast ? JSON.parse(forecast.forecast_json) : null,
        analysis,
        roadmaps: roadmaps.map(row => {
            const roadmap = attachRoadmapResources(sanitizeRoadmap(JSON.parse(row.roadmap_json)),
                diagnosticCourses.length ? diagnosticCourses : (forecast ? JSON.parse(forecast.forecast_json).courses : []).map(course => ({ courseId: course.code, courseName: course.name, topics: [] })),
                { studentId, roadmapId: row.id });
            const doneIds = new Set(String(progress?.roadmapId) === String(row.id) ? completedTaskIdsForRoadmap(studentId, row.id) : []);
            for (const week of roadmap?.weeks || []) for (const task of week.tasks || []) task.done = doneIds.has(String(task.id));
            const goalAssessment = db.prepare(`SELECT feasibility, recommendation, rationale,
                proposed_target_gpa AS proposedTargetGpa, updated_at AS updatedAt
                FROM mentor_goal_assessments WHERE roadmap_id = ?`).get(row.id) || null;
            return { ...row, completedTaskIds: [...doneIds], goalAssessment, roadmap };
        })
    });
});

app.post("/api/mentor/roadmaps/:id/goal-assessment", sameOrigin, requireMentor, function (req, res) {
    const roadmap = db.prepare(`SELECT r.id, r.student_id AS studentId, r.forecast_id AS forecastId
        FROM advising_roadmaps r JOIN mentor_assignments a ON a.student_id = r.student_id
        WHERE r.id = ? AND a.mentor_id = ? AND r.status IN ('active', 'accepted')`)
        .get(req.params.id, req.user.id);
    if (!roadmap) return res.status(404).json({ message: "Không tìm thấy lộ trình đang áp dụng được phân công." });
    const feasibility = String(req.body?.feasibility || "");
    const recommendation = String(req.body?.recommendation || "");
    const rationale = String(req.body?.rationale || "").trim().slice(0, 2000);
    const target = req.body?.proposedTargetGpa === "" || req.body?.proposedTargetGpa == null
        ? null : Number(req.body.proposedTargetGpa);
    if (!["on_track", "at_risk", "unlikely"].includes(feasibility)
        || !["adjust_future", "lower_target"].includes(recommendation)
        || rationale.length < 8) {
        return res.status(400).json({ message: "Chọn mức khả thi, hướng xử lý và ghi lý do tối thiểu 8 ký tự." });
    }
    if (recommendation === "lower_target") {
        const forecast = db.prepare("SELECT forecast_json FROM student_forecasts WHERE id = ? AND user_id = ?")
            .get(roadmap.forecastId, roadmap.studentId);
        const current = forecast ? JSON.parse(forecast.forecast_json) : null;
        if (!Number.isFinite(target) || target < Number(current?.currentGPA || 0) || target >= Number(current?.targetGPA || 0) || target > 4) {
            return res.status(400).json({ message: "Mục tiêu đề xuất phải thấp hơn mục tiêu hiện tại và không thấp hơn GPA hiện tại." });
        }
    } else if (target !== null) {
        return res.status(400).json({ message: "Chỉ nhập GPA đề xuất khi chọn hướng hạ mục tiêu." });
    }
    db.prepare(`INSERT INTO mentor_goal_assessments
        (roadmap_id, student_id, mentor_id, feasibility, recommendation, rationale, proposed_target_gpa, updated_at, dismissed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), NULL)
        ON CONFLICT(roadmap_id) DO UPDATE SET mentor_id = excluded.mentor_id,
            feasibility = excluded.feasibility, recommendation = excluded.recommendation,
            rationale = excluded.rationale, proposed_target_gpa = excluded.proposed_target_gpa,
            updated_at = datetime('now'), dismissed_at = NULL`)
        .run(roadmap.id, roadmap.studentId, req.user.id, feasibility, recommendation, rationale, target);
    return res.json({ saved: true, assessment: { feasibility, recommendation, rationale, proposedTargetGpa: target } });
});

app.post("/api/mentor/roadmaps/:id/suggest-v2", sameOrigin, limiter, requireMentor, async function (req, res) {
    const parent = db.prepare(`SELECT r.* FROM advising_roadmaps r
        JOIN mentor_assignments a ON a.student_id = r.student_id
        WHERE r.id = ? AND a.mentor_id = ? AND r.status IN ('active', 'accepted')`)
        .get(req.params.id, req.user.id);
    if (!parent) return res.status(404).json({ message: "Không tìm thấy lộ trình được phân công." });
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(503).json({ message: "Backend chưa được cấu hình Gemini." });
    const note = String(req.body?.note || "").trim().slice(0, 2000);
    const goalAssessment = db.prepare(`SELECT feasibility, recommendation, rationale,
        proposed_target_gpa AS proposedTargetGpa, dismissed_at AS dismissedAt
        FROM mentor_goal_assessments WHERE roadmap_id = ?`).get(parent.id) || null;
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    try {
        const upstream = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: "Bạn là trợ lý cho mentor. Đề xuất phiên bản V2 dựa trên V1, nhận xét và đánh giá tính khả thi của mục tiêu do mentor cung cấp. Nếu mentor đề nghị hạ mục tiêu GPA, cập nhật trường goal để nêu rõ mục tiêu đề xuất; sinh viên chỉ áp dụng khi chấp nhận V2. Nhiệm vụ đã hoàn thành hoặc thuộc tuần đã hoàn thành là bất biến: giữ nguyên tuần, nhiệm vụ, nội dung, mã môn, chủ đề và tài liệu; chỉ điều chỉnh nhiệm vụ chưa hoàn thành. Giữ nguyên id của nhiệm vụ chưa hoàn thành nếu vẫn giữ nguyên; nếu thay đổi hẳn nhiệm vụ, tạo id mới. Giữ đúng courseCode và topicName của nhiệm vụ nếu vẫn dạy cùng chủ đề; nếu đổi chủ đề, chọn code/topicName phù hợp từ lộ trình V1. Giữ nguyên các dữ kiện kiểm tra, không bịa điểm số hoặc tài liệu URL. Chia đúng số tuần V1, tôn trọng giờ/tuần ghi trong kế hoạch. Chỉ trả JSON hợp lệ có dạng {title,goal,weeks:[{title,subtitle,checkpoint,tasks:[{id,courseCode,topicName,day,title,detail,duration,priority,resource}]}]}." }] },
                contents: [{ role: "user", parts: [{ text: JSON.stringify({ v1: JSON.parse(parent.roadmap_json), mentorNote: note,
                    goalAssessment, completedTaskIds: completedTaskIdsForRoadmap(parent.student_id, parent.id) }) }] }],
                generationConfig: { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 5000 }
            }),
            signal: AbortSignal.timeout(60000)
        });
        if (!upstream.ok) return res.status(502).json({ message: `Gemini chưa tạo được đề xuất V2 (HTTP ${upstream.status}).` });
        const payload = await upstream.json();
        const raw = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
        if (!raw) return res.status(502).json({ message: "Gemini chưa trả về V2." });
        const parentRoadmap = JSON.parse(parent.roadmap_json);
        let roadmap = preserveRoadmapTaskContext(sanitizeRoadmap(JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""))),
            parentRoadmap, { studentId: parent.student_id, roadmapId: parent.id });
        if (!roadmap || roadmap.weeks.length !== parentRoadmap.weeks.length) return res.status(502).json({ message: "V2 chưa đúng cấu trúc hoặc số tuần của V1." });
        roadmap = preserveCompletedTasksForV2(roadmap, parent.student_id, parent.id, parentRoadmap);
        roadmap = attachRoadmapResources(roadmap, [], { studentId: parent.student_id, roadmapId: parent.id });
        return res.json({ roadmap });
    } catch (error) {
        console.error("Mentor V2 suggestion failed:", error.name || "Error");
        return res.status(502).json({ message: "Không thể tạo đề xuất V2. Hãy thử lại." });
    }
});

app.post("/api/mentor/roadmaps/:id/proposal", sameOrigin, requireMentor, function (req, res) {
    const parent = db.prepare(`SELECT r.* FROM advising_roadmaps r
        JOIN mentor_assignments a ON a.student_id = r.student_id
        WHERE r.id = ? AND a.mentor_id = ? AND r.status IN ('active', 'accepted')`)
        .get(req.params.id, req.user.id);
    if (!parent) return res.status(404).json({ message: "Không tìm thấy lộ trình đang áp dụng được phân công." });
    const pending = db.prepare("SELECT 1 FROM advising_roadmaps WHERE student_id = ? AND forecast_id = ? AND status = 'offered'")
        .get(parent.student_id, parent.forecast_id);
    if (pending) return res.status(409).json({ message: "Đã có đề xuất đang chờ sinh viên phản hồi." });
    const parentRoadmap = JSON.parse(parent.roadmap_json);
    let roadmap = preserveRoadmapTaskContext(sanitizeRoadmap(req.body?.roadmap), parentRoadmap,
        { studentId: parent.student_id, roadmapId: parent.id });
    const note = String(req.body?.note || "").trim().slice(0, 2000);
    if (!roadmap || note.length < 5) return res.status(400).json({ message: "Cần lộ trình hợp lệ và nhận xét mentor tối thiểu 5 ký tự." });
    if (roadmap.weeks.length !== parentRoadmap.weeks.length) return res.status(400).json({ message: "V2 cần giữ nguyên số tuần để bảo vệ phần đã hoàn thành." });
    roadmap = preserveCompletedTasksForV2(roadmap, parent.student_id, parent.id, parentRoadmap);
    roadmap = attachRoadmapResources(roadmap, [], { studentId: parent.student_id, roadmapId: parent.id });
    const goalAssessment = db.prepare(`SELECT feasibility, recommendation, rationale,
        proposed_target_gpa AS proposedTargetGpa FROM mentor_goal_assessments WHERE roadmap_id = ?`).get(parent.id) || null;
    if (goalAssessment?.recommendation === "lower_target") {
        roadmap.goal = `Mục tiêu GPA đề xuất: ${Number(goalAssessment.proposedTargetGpa).toFixed(2)}/4. ${roadmap.goal || ""}`.trim();
    }
    const version = db.prepare("SELECT COALESCE(MAX(version), 0) + 1 AS version FROM advising_roadmaps WHERE student_id = ? AND forecast_id = ?")
        .get(parent.student_id, parent.forecast_id).version;
    const id = crypto.randomUUID();
    db.prepare(`INSERT INTO advising_roadmaps
        (id, student_id, forecast_id, version, parent_id, status, roadmap_json, mentor_id, mentor_note)
        VALUES (?, ?, ?, ?, ?, 'offered', ?, ?, ?)`)
        .run(id, parent.student_id, parent.forecast_id, version, parent.id, JSON.stringify(roadmap), req.user.id, note);
    if (goalAssessment) {
        db.prepare(`INSERT INTO mentor_goal_assessments
            (roadmap_id, student_id, mentor_id, feasibility, recommendation, rationale, proposed_target_gpa, dismissed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(id, parent.student_id, req.user.id, goalAssessment.feasibility, goalAssessment.recommendation,
                goalAssessment.rationale, goalAssessment.proposedTargetGpa, goalAssessment.dismissedAt);
    }
    return res.status(201).json({ roadmapId: id, version, status: "offered" });
});

// Dự phóng và phiên tư vấn gắn với req.user.id; user_id từ trình duyệt không được nhận.
app.get("/api/forecasts/latest", requireAdvisingUser, function (req, res) {
    const row = db.prepare(`
        SELECT id, forecast_json, created_at
        FROM student_forecasts WHERE user_id = ?
        ORDER BY created_at DESC, rowid DESC LIMIT 1
    `).get(req.user.id);
    if (!row) return res.json({ forecast: null });
    return res.json({ forecast: { forecastId: row.id, ...JSON.parse(row.forecast_json), savedAt: row.created_at } });
});

app.post("/api/forecasts", sameOrigin, limiter, requireAdvisingUser, function (req, res) {
    const input = req.body || {};
    const numeric = [input.currentGPA, input.targetGPA, input.forecastGPA, input.semesterCredits];
    if (numeric.some(value => !Number.isFinite(Number(value)))
        || Number(input.currentGPA) < 0 || Number(input.currentGPA) > 4
        || Number(input.targetGPA) < 0 || Number(input.targetGPA) > 4
        || Number(input.forecastGPA) < 0 || Number(input.forecastGPA) > 4
        || !Number.isInteger(Number(input.semesterCredits)) || Number(input.semesterCredits) < 1 || Number(input.semesterCredits) > 100
        || !Array.isArray(input.courses) || input.courses.length < 1 || input.courses.length > 30) {
        return res.status(400).json({ message: "Dữ liệu dự phóng không hợp lệ." });
    }
    const courses = input.courses.map(course => ({
        code: String(course?.code || "").trim().slice(0, 24),
        name: String(course?.name || "").trim().slice(0, 160),
        credits: Number(course?.credits),
        referenceScore: Number(course?.referenceScore),
        targetScore: Number(course?.targetScore),
        targetGPA: Number(course?.targetGPA),
        targetLetter: String(course?.targetLetter || "").slice(0, 4)
    }));
    if (courses.some(course => !course.code || !course.name
        || !Number.isInteger(course.credits) || course.credits < 1 || course.credits > 10
        || !Number.isFinite(course.targetScore) || course.targetScore < 0 || course.targetScore > 10
        || !Number.isFinite(course.targetGPA) || course.targetGPA < 0 || course.targetGPA > 4
        || !Number.isFinite(course.referenceScore) || course.referenceScore < 0 || course.referenceScore > 10)
        || new Set(courses.map(course => course.code)).size !== courses.length
        || courses.reduce((sum, course) => sum + course.credits, 0) !== Number(input.semesterCredits)) {
        return res.status(400).json({ message: "Danh sách môn dự phóng không hợp lệ." });
    }
    const forecastId = crypto.randomUUID();
    const forecast = {
        currentGPA: Number(input.currentGPA), targetGPA: Number(input.targetGPA),
        forecastGPA: Number(input.forecastGPA), semesterCredits: Number(input.semesterCredits), courses
    };
    db.prepare("INSERT INTO student_forecasts (id, user_id, forecast_json) VALUES (?, ?, ?)")
        .run(forecastId, req.user.id, JSON.stringify(forecast));
    res.set("Cache-Control", "no-store");
    return res.status(201).json({ forecastId, forecast });
});

app.delete("/api/forecasts", sameOrigin, requireAdvisingUser, function (req, res) {
    db.prepare("DELETE FROM student_forecasts WHERE user_id = ?").run(req.user.id);
    return res.json({ success: true });
});

app.get("/api/advising/session", requireAdvisingUser, function (req, res) {
    const row = db.prepare("SELECT state_json, updated_at FROM advising_sessions WHERE user_id = ?")
        .get(req.user.id);
    res.set("Cache-Control", "no-store");
    return res.json({ state: row ? JSON.parse(row.state_json) : null, updatedAt: row?.updated_at || null });
});

app.put("/api/advising/session", sameOrigin, requireAdvisingUser, function (req, res) {
    const state = req.body?.state;
    if (!state || typeof state !== "object" || Array.isArray(state)) {
        return res.status(400).json({ message: "Phiên tư vấn không hợp lệ." });
    }
    const serialized = JSON.stringify(state);
    if (serialized.length > 120000) return res.status(413).json({ message: "Dữ liệu phiên tư vấn quá lớn." });
    db.prepare(`INSERT INTO advising_sessions (user_id, state_json, updated_at)
        VALUES (?, ?, datetime('now'))
        ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, updated_at = datetime('now')`)
        .run(req.user.id, serialized);
    res.set("Cache-Control", "no-store");
    return res.json({ saved: true });
});

app.get("/api/progress/roadmap", requireAdvisingUser, function (req, res) {
    const row = db.prepare("SELECT roadmap_json, updated_at FROM student_progress WHERE user_id = ?")
        .get(req.user.id);
    let roadmap = row ? JSON.parse(row.roadmap_json) : null;
    if (roadmap?.roadmapId) {
        const acceptedChild = db.prepare(`SELECT id, roadmap_json FROM advising_roadmaps
            WHERE student_id = ? AND parent_id = ? AND status = 'accepted' ORDER BY version DESC LIMIT 1`)
            .get(req.user.id, roadmap.roadmapId);
        if (acceptedChild) {
            const canonical = attachRoadmapResources(sanitizeRoadmap(JSON.parse(acceptedChild.roadmap_json)), [],
                { studentId: req.user.id, roadmapId: acceptedChild.id });
            if (canonical) roadmap = saveProgressSnapshot(req.user.id, acceptedChild.id, canonical);
        }
        const source = db.prepare(`SELECT roadmap_json, forecast_id AS forecastId FROM advising_roadmaps
            WHERE id = ? AND student_id = ?`).get(roadmap.roadmapId, req.user.id);
        const goalAssessment = db.prepare(`SELECT feasibility, recommendation, rationale,
            roadmap_id AS roadmapId, proposed_target_gpa AS proposedTargetGpa, updated_at AS updatedAt
            FROM mentor_goal_assessments WHERE roadmap_id = ? AND dismissed_at IS NULL`).get(roadmap.roadmapId)
            || db.prepare(`SELECT a.roadmap_id AS roadmapId, a.feasibility, a.recommendation, a.rationale,
                a.proposed_target_gpa AS proposedTargetGpa, a.updated_at AS updatedAt
                FROM mentor_goal_assessments a JOIN advising_roadmaps r ON r.id = a.roadmap_id
                WHERE r.student_id = ? AND r.status IN ('accepted', 'active') AND a.dismissed_at IS NULL
                ORDER BY r.version DESC LIMIT 1`).get(req.user.id) || null;
        roadmap.goalAssessment = goalAssessment;
        const diagnostics = source ? diagnosticCoursesForForecast(req.user.id, source.forecastId) : [];
        const canonical = source ? attachRoadmapResources(sanitizeRoadmap(JSON.parse(source.roadmap_json)), diagnostics,
            { studentId: req.user.id, roadmapId: source.id }) : null;
        if (canonical && Array.isArray(roadmap.weeks)) {
            const progressById = new Map(roadmap.weeks.flatMap(week =>
                (week.tasks || []).map(task => [String(task.id), task])
            ));
            const canonicalTasks = new Map(canonical.weeks.flatMap(week => week.tasks.map(task => [String(task.id), task])));
            const taskSignature = task => [String(task.courseCode || "").toUpperCase(),
                normalizeAdvisingCourse(task.topicName), normalizeAdvisingCourse(task.title || task.text)].join("::");
            const canonicalTasksBySignature = new Map(canonical.weeks.flatMap(week => week.tasks.map(task => [taskSignature(task), task])));
            roadmap.weeks = roadmap.weeks.map(week => ({
                ...week,
                tasks: (week.tasks || []).map(task => {
                    const current = canonicalTasks.get(String(task.id)) || canonicalTasksBySignature.get(taskSignature(task));
                    const saved = progressById.get(String(task.id));
                    return current ? {
                        ...task, courseCode: current.courseCode, topicName: current.topicName,
                        resourceKeys: current.resourceKeys, resources: current.resources,
                        done: Boolean(saved?.done)
                    } : task;
                })
            }));
        }
    }
    res.set("Cache-Control", "no-store");
    return res.json({ roadmap, updatedAt: db.prepare("SELECT updated_at FROM student_progress WHERE user_id = ?").get(req.user.id)?.updated_at || row?.updated_at || null });
});

app.post("/api/progress/roadmap/:roadmapId/goal-assessment/dismiss", sameOrigin, requireAdvisingUser, function (req, res) {
    const result = db.prepare(`UPDATE mentor_goal_assessments SET dismissed_at = datetime('now')
        WHERE roadmap_id = ? AND student_id = ?`).run(String(req.params.roadmapId || ""), req.user.id);
    if (!result.changes) return res.status(404).json({ message: "Không tìm thấy cảnh báo của lộ trình này." });
    return res.json({ dismissed: true });
});

app.put("/api/progress/roadmap", sameOrigin, requireAdvisingUser, function (req, res) {
    const roadmapId = String(req.body?.roadmapId || "");
    const source = db.prepare(`SELECT roadmap_json, forecast_id AS forecastId FROM advising_roadmaps
        WHERE id = ? AND student_id = ? AND status IN ('active', 'accepted')`).get(roadmapId, req.user.id);
    if (!source) return res.status(403).json({ message: "Chỉ lộ trình V1 hoặc V2 đang áp dụng mới được đồng bộ tiến độ." });
    const diagnostics = diagnosticCoursesForForecast(req.user.id, source.forecastId);
    const canonical = attachRoadmapResources(sanitizeRoadmap(JSON.parse(source.roadmap_json)), diagnostics,
        { studentId: req.user.id, roadmapId: source.id });
    const progressInput = req.body?.progress;
    if (!progressInput || !Array.isArray(progressInput.weeks)) {
        return res.status(400).json({ message: "Dữ liệu tiến độ không hợp lệ." });
    }
    const roadmap = saveProgressSnapshot(req.user.id, roadmapId, canonical);
    if (req.body?.replace !== true) {
        const submitted = new Map(progressInput.weeks.flatMap(week => Array.isArray(week?.tasks)
            ? week.tasks.filter(task => task && typeof task.id === "string").map(task => [task.id, task]) : []));
        for (const week of roadmap.weeks) for (const task of week.tasks) {
            const saved = submitted.get(task.id);
            if (!saved) continue;
            task.done = saved.done === true;
            task.completedAt = task.done ? (String(saved.completedAt || "").slice(0, 40) || new Date().toISOString()) : null;
        }
    }
    db.prepare("UPDATE student_progress SET roadmap_json = ?, updated_at = datetime('now') WHERE user_id = ?")
        .run(JSON.stringify(roadmap), req.user.id);
    return res.json({ saved: true, preservedHistory: roadmap.completedHistory.length });
});

function currentProgressTask(userId, taskId) {
    const row = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(userId);
    if (!row) return null;
    try {
        const progress = JSON.parse(row.roadmap_json);
        const task = (progress.weeks || []).flatMap(week => week.tasks || []).find(item => String(item.id) === String(taskId));
        if (!task) return null;
        const sourceRow = progress.roadmapId ? db.prepare("SELECT roadmap_json, forecast_id AS forecastId FROM advising_roadmaps WHERE id = ? AND student_id = ?").get(progress.roadmapId, userId) : null;
        let canonicalTask = null;
        try {
            const diagnostics = sourceRow ? diagnosticCoursesForForecast(userId, sourceRow.forecastId) : [];
            const canonical = sourceRow ? attachRoadmapResources(sanitizeRoadmap(JSON.parse(sourceRow.roadmap_json)), diagnostics,
                { studentId: userId, roadmapId: progress.roadmapId }) : null;
            canonicalTask = canonical?.weeks.flatMap(week => week.tasks).find(item => String(item.id) === String(taskId)) || null;
        } catch (_) {}
        return { roadmapId: progress.roadmapId, task: {
            ...task, courseCode: task.courseCode || canonicalTask?.courseCode || "",
            topicName: task.topicName || canonicalTask?.topicName || ""
        } };
    } catch (_) { return null; }
}

function safeProgressQuiz(input) {
    const questions = input?.questions;
    if (!Array.isArray(questions) || questions.length !== 5) return null;
    const normalized = questions.map((question, index) => ({
        id: String(question?.id || `q${index + 1}`).slice(0, 40),
        skill: String(question?.skill || "Kiến thức trọng tâm").trim().slice(0, 80),
        prompt: String(question?.prompt || "").trim().slice(0, 500),
        options: Array.isArray(question?.options) ? question.options.map(value => String(value).trim().slice(0, 240)) : [],
        answerIndex: Number(question?.answerIndex),
        explanation: String(question?.explanation || "").trim().slice(0, 500)
    }));
    if (normalized.some(question => !question.prompt || question.options.length !== 4 || question.options.some(option => !option)
        || !Number.isInteger(question.answerIndex) || question.answerIndex < 0 || question.answerIndex > 3 || !question.explanation)) return null;
    if (new Set(normalized.map(question => question.id)).size !== normalized.length) return null;
    return { questions: normalized };
}

async function ensureProgressQuiz(task) {
    const courseCode = String(task.courseCode || "").trim().toUpperCase().slice(0, 40);
    const topicName = String(task.topicName || task.text || "").trim().slice(0, 120);
    const topicKey = normalizeAdvisingCourse(topicName);
    if (!topicKey) throw new Error("Nhiệm vụ chưa có mã chủ đề để tạo bài kiểm tra.");
    const cached = courseCode ? db.prepare("SELECT id, questions_json FROM progress_learning_quizzes WHERE course_code = ? AND topic_key = ?").get(courseCode, topicKey) : null;
    if (cached) return { quizId: cached.id, questions: JSON.parse(cached.questions_json).questions };
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Backend chưa được cấu hình GEMINI_API_KEY để tạo bài kiểm tra.");
    const course = courseDetails.find(item => String(item.id).toUpperCase() === courseCode);
    const keys = resourceKeysForTopic(courseCode, topicName);
    const lessons = keys.map(key => learningResourceIndex.get(key)).filter(Boolean).map(item => `${item.chapterTitle} · ${item.lessonTitle}`);
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const upstream = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
            systemInstruction: { parts: [{ text: "Bạn soạn bài tự kiểm tra sau khi học một chủ đề đại học. Viết chính xác, tiếng Việt, 5 câu trắc nghiệm 4 lựa chọn, một đáp án đúng mỗi câu, không dùng câu mơ hồ. Câu hỏi phải kiểm tra kiến thức/vận dụng vừa học; không hỏi thông tin ngoài chủ đề. Trả lời duy nhất JSON {questions:[{id,skill,prompt,options:[a,b,c,d],answerIndex,explanation}]}. Đáp án và giải thích được chấm ở backend, không ghi gợi ý lộ đáp án vào prompt/options." }] },
            contents: [{ role: "user", parts: [{ text: JSON.stringify({ courseCode, courseName: course?.name || task.text, topicName, lessonTitles: lessons, taskTitle: task.text, taskDetail: task.detail || "", instruction: "Tạo bài luyện tập chẩn đoán ngắn, dùng được sau khi xem tài liệu." }) }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.15, maxOutputTokens: 4500 }
        }),
        signal: AbortSignal.timeout(60000)
    });
    if (!upstream.ok) throw new Error(`Gemini chưa tạo được bài tự kiểm tra (HTTP ${upstream.status}).`);
    const payload = await upstream.json();
    const raw = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!raw) throw new Error("Gemini chưa trả bài tự kiểm tra.");
    const quiz = safeProgressQuiz(JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")));
    if (!quiz) throw new Error("Bài Gemini tạo chưa đủ 5 câu hoặc sai cấu trúc. Thử tạo lại sau.");
    const quizId = crypto.randomUUID();
    db.prepare(`INSERT INTO progress_learning_quizzes (id, course_code, topic_key, topic_name, questions_json)
        VALUES (?, ?, ?, ?, ?) ON CONFLICT(course_code, topic_key) DO NOTHING`)
        .run(quizId, courseCode, topicKey, topicName, JSON.stringify(quiz));
    const saved = db.prepare("SELECT id, questions_json FROM progress_learning_quizzes WHERE course_code = ? AND topic_key = ?").get(courseCode, topicKey);
    return { quizId: saved.id, questions: JSON.parse(saved.questions_json).questions };
}

app.get("/api/progress/tasks/:taskId/check", requireAdvisingUser, async function (req, res) {
    const current = currentProgressTask(req.user.id, req.params.taskId);
    if (!current) return res.status(404).json({ message: "Nhiệm vụ không thuộc lộ trình đang áp dụng." });
    try {
        const quiz = await ensureProgressQuiz(current.task);
        return res.json({ quizId: quiz.quizId, taskId: String(req.params.taskId),
            questions: quiz.questions.map(({ id, skill, prompt, options }) => ({ id, skill, prompt, options })) });
    } catch (error) {
        console.error("Progress learning quiz generation failed:", error.message || error.name || "Error");
        return res.status(502).json({ message: error.message || "Không thể tạo bài kiểm tra." });
    }
});

app.post("/api/progress/tasks/:taskId/check", sameOrigin, requireAdvisingUser, function (req, res) {
    const current = currentProgressTask(req.user.id, req.params.taskId);
    if (!current) return res.status(404).json({ message: "Nhiệm vụ không thuộc lộ trình đang áp dụng." });
    const quiz = db.prepare("SELECT id, course_code AS courseCode, topic_key AS topicKey, questions_json FROM progress_learning_quizzes WHERE id = ?").get(String(req.body?.quizId || ""));
    if (!quiz) return res.status(404).json({ message: "Không tìm thấy bài kiểm tra. Hãy tải lại câu hỏi." });
    const currentCourse = String(current.task.courseCode || "").toUpperCase();
    const currentTopic = normalizeAdvisingCourse(current.task.topicName || current.task.text);
    if (quiz.courseCode !== currentCourse || quiz.topicKey !== currentTopic) return res.status(403).json({ message: "Bài kiểm tra này không thuộc môn/chủ đề của nhiệm vụ." });
    const questions = JSON.parse(quiz.questions_json).questions;
    const answers = req.body?.answers;
    if (!answers || typeof answers !== "object" || Array.isArray(answers)
        || questions.some(question => !Number.isInteger(answers[question.id]) || answers[question.id] < 0 || answers[question.id] > 3)) {
        return res.status(400).json({ message: "Hãy chọn đáp án cho đủ 5 câu." });
    }
    const correct = questions.filter(question => answers[question.id] === question.answerIndex);
    const score = Math.round(correct.length / questions.length * 100);
    const weakAreas = [...new Set(questions.filter(question => answers[question.id] !== question.answerIndex).map(question => question.skill))];
    const attemptId = crypto.randomUUID();
    db.prepare(`INSERT INTO progress_learning_attempts
        (id, quiz_id, user_id, roadmap_id, task_id, score, correct_count, total_count, answers_json, weak_areas_json, alert_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(attemptId, quiz.id, req.user.id, current.roadmapId, String(req.params.taskId), score, correct.length,
            questions.length, JSON.stringify(answers), JSON.stringify(weakAreas), score < 70 ? "pending" : "not_required");
    return res.json({ attemptId, score, correctCount: correct.length, totalCount: questions.length,
        mentorAlert: score < 70, weakAreas,
        review: questions.map(question => ({ id: question.id, skill: question.skill, prompt: question.prompt,
            options: question.options, selectedIndex: answers[question.id], correctIndex: question.answerIndex,
            explanation: question.explanation })) });
});

app.get("/api/progress/learning-attempts", requireAdvisingUser, function (req, res) {
    const row = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(req.user.id);
    let roadmapId = ""; try { roadmapId = row ? JSON.parse(row.roadmap_json).roadmapId : ""; } catch (_) {}
    if (!roadmapId) return res.json({ attempts: [] });
    const rows = db.prepare(`SELECT a.id, a.task_id AS taskId, a.score, a.correct_count AS correctCount,
        a.total_count AS totalCount, a.answers_json AS answers, a.weak_areas_json AS weakAreas,
        a.alert_status AS alertStatus, a.submitted_at AS submittedAt, q.questions_json AS quiz
        FROM progress_learning_attempts a JOIN progress_learning_quizzes q ON q.id = a.quiz_id
        WHERE a.user_id = ? AND a.roadmap_id = ? ORDER BY a.submitted_at DESC, a.rowid DESC`).all(req.user.id, roadmapId);
    const latest = new Map();
    rows.forEach(row => { if (!latest.has(row.taskId)) {
        const questions = JSON.parse(row.quiz).questions; const answers = JSON.parse(row.answers);
        latest.set(row.taskId, { id: row.id, taskId: row.taskId, score: row.score, correctCount: row.correctCount,
            totalCount: row.totalCount, weakAreas: JSON.parse(row.weakAreas), alertStatus: row.alertStatus,
            submittedAt: row.submittedAt, review: questions.map(question => ({ id: question.id, skill: question.skill,
                prompt: question.prompt, options: question.options, selectedIndex: answers[question.id],
                correctIndex: question.answerIndex, explanation: question.explanation })) });
    } });
    return res.json({ attempts: [...latest.values()] });
});

function latestLearningAlerts(userId, roadmapId) {
    const rows = db.prepare(`SELECT a.id, a.task_id AS taskId, a.score, a.correct_count AS correctCount,
        a.total_count AS totalCount, a.weak_areas_json AS weakAreas, a.submitted_at AS submittedAt,
        a.alert_status AS alertStatus, q.course_code AS courseCode, q.topic_name AS topicName
        FROM progress_learning_attempts a JOIN progress_learning_quizzes q ON q.id = a.quiz_id
        WHERE a.user_id = ? AND a.roadmap_id = ? ORDER BY a.submitted_at DESC, a.rowid DESC`).all(userId, roadmapId);
    const latest = new Map();
    rows.forEach(row => { if (!latest.has(row.taskId)) latest.set(row.taskId, row); });
    const progressRow = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(userId);
    let taskMap = new Map();
    try {
        const progress = progressRow ? JSON.parse(progressRow.roadmap_json) : null;
        if (progress?.roadmapId === roadmapId) taskMap = new Map((progress.weeks || []).flatMap(week => (week.tasks || []).map(task => [String(task.id), task])));
    } catch (_) {}
    return [...latest.values()].filter(row => row.alertStatus === "pending" && row.score < 70).map(row => ({
        ...row, weakAreas: JSON.parse(row.weakAreas), taskTitle: taskMap.get(String(row.taskId))?.text || row.topicName
    }));
}

app.get("/api/mentor/students/:studentId/learning-alerts", requireMentor, function (req, res) {
    const studentId = Number(req.params.studentId);
    const assigned = db.prepare("SELECT 1 FROM mentor_assignments WHERE student_id = ? AND mentor_id = ?").get(studentId, req.user.id);
    if (!assigned) return res.status(404).json({ message: "Sinh viên này chưa được phân công cho bạn." });
    const row = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(studentId);
    let roadmapId = ""; try { roadmapId = row ? JSON.parse(row.roadmap_json).roadmapId : ""; } catch (_) {}
    return res.json({ alerts: roadmapId ? latestLearningAlerts(studentId, roadmapId) : [] });
});

app.post("/api/mentor/learning-alerts/:id/review", sameOrigin, requireMentor, function (req, res) {
    const attempt = db.prepare("SELECT user_id AS userId, roadmap_id AS roadmapId FROM progress_learning_attempts WHERE id = ? AND alert_status = 'pending'").get(req.params.id);
    if (!attempt) return res.status(404).json({ message: "Cảnh báo không còn chờ xử lý." });
    const assigned = db.prepare("SELECT 1 FROM mentor_assignments WHERE student_id = ? AND mentor_id = ?").get(attempt.userId, req.user.id);
    if (!assigned) return res.status(403).json({ message: "Bạn không được phân công hướng dẫn sinh viên này." });
    const note = String(req.body?.note || "").trim().slice(0, 2000);
    db.prepare("UPDATE progress_learning_attempts SET alert_status = 'reviewed', mentor_note = ?, reviewed_at = datetime('now') WHERE id = ?")
        .run(note, req.params.id);
    return res.json({ reviewed: true });
});

function safeSubmissionArtifactUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try {
        const url = new URL(raw);
        return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
    } catch (_) { return ""; }
}

function makeProgressSubmission(userId, taskId, body, fileMeta = null) {
    const current = currentProgressTask(userId, taskId);
    if (!current) return { error: "Nhiệm vụ không thuộc lộ trình Tiến độ đang áp dụng.", status: 404 };
    const responseText = String(body.responseText || "").trim().slice(0, 5000);
    const artifactUrl = safeSubmissionArtifactUrl(body.artifactUrl);
    if (!responseText && !artifactUrl && !fileMeta) return { error: "Hãy ghi kết quả/nhận xét hoặc đính kèm đường dẫn hay tệp bài làm.", status: 400 };
    if (body.artifactUrl && !artifactUrl) return { error: "Đường dẫn bài làm phải là liên kết http/https hợp lệ.", status: 400 };
    const id = fileMeta?.id || crypto.randomUUID();
    const mentorAssignment = db.prepare("SELECT mentor_id FROM mentor_assignments WHERE student_id = ?").get(userId);
    const fileData = fileMeta ? fileMeta.data : null;
    const fileName = fileMeta ? fileMeta.name : "";
    const fileMime = fileMeta ? fileMeta.mime : "";
    db.prepare(`INSERT INTO progress_task_submissions
        (id, user_id, roadmap_id, task_id, task_title, course_code, topic_name, response_text, artifact_url, file_data, file_name, file_mime)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, userId, current.roadmapId, String(taskId), String(current.task.text || "Nhiệm vụ").slice(0, 180),
            String(current.task.courseCode || "").slice(0, 40), String(current.task.topicName || "").slice(0, 120),
            responseText, artifactUrl, fileData, fileName, fileMime);
    return { submission: {
        id, taskId: String(taskId), taskTitle: String(current.task.text || "Nhiệm vụ"),
        courseCode: current.task.courseCode || "", topicName: current.task.topicName || "",
        responseText, artifactUrl, fileName, status: "submitted", score: null, mentorFeedback: "", submittedAt: new Date().toISOString(),
        mentorAssigned: Boolean(mentorAssignment)
    } };
}

app.get("/api/progress/submissions", requireAdvisingUser, function (req, res) {
    const mentorAssigned = Boolean(db.prepare("SELECT 1 FROM mentor_assignments WHERE student_id = ?").get(req.user.id));
    const progress = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(req.user.id);
    const roadmapId = progress ? (() => { try { return JSON.parse(progress.roadmap_json).roadmapId; } catch (_) { return ""; } })() : "";
    if (!roadmapId) return res.json({ submissions: [], mentorAssigned });
    const rows = db.prepare(`SELECT id, task_id AS taskId, task_title AS taskTitle, course_code AS courseCode,
        topic_name AS topicName, response_text AS responseText, artifact_url AS artifactUrl, file_name AS fileName,
        file_mime AS fileMime, status, score, mentor_feedback AS mentorFeedback, submitted_at AS submittedAt,
        reviewed_at AS reviewedAt FROM progress_task_submissions WHERE user_id = ? AND roadmap_id = ?
        ORDER BY submitted_at DESC, rowid DESC`).all(req.user.id, roadmapId);
    const latest = new Map();
    rows.forEach(row => { if (!latest.has(row.taskId)) latest.set(row.taskId, {
        ...row, fileUrl: row.fileName ? `/api/progress/submissions/${encodeURIComponent(row.id)}/file` : ""
    }); });
    return res.json({ submissions: [...latest.values()], mentorAssigned });
});

app.post("/api/progress/tasks/:taskId/submissions", sameOrigin, requireAdvisingUser, function (req, res) {
    const result = makeProgressSubmission(req.user.id, req.params.taskId, req.body || {});
    if (result.error) return res.status(result.status).json({ message: result.error });
    return res.status(201).json(result);
});

app.post("/api/progress/tasks/:taskId/submissions/file", sameOrigin, requireAdvisingUser,
    express.raw({ type: ["application/pdf", "image/png", "image/jpeg", "text/plain"], limit: "10mb" }),
    function (req, res) {
        const mime = String(req.headers["content-type"] || "").split(";")[0].toLowerCase();
        const extension = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "text/plain": "txt" }[mime];
        if (!extension || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ message: "Chỉ nhận PDF, ảnh PNG/JPG hoặc tệp TXT tối đa 10 MB." });
        const filenameInput = String(req.query.fileName || "bai-lam").split(/[\\/]/).pop();
        const fileName = filenameInput.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120) || `bai-lam.${extension}`;
        const id = crypto.randomUUID();
        const result = makeProgressSubmission(req.user.id, req.params.taskId, req.query, { id, data: req.body, name: fileName, mime });
        if (result.error) return res.status(result.status).json({ message: result.error });
        result.submission.fileUrl = `/api/progress/submissions/${encodeURIComponent(id)}/file`;
        return res.status(201).json(result);
    }
);

app.get("/api/progress/submissions/:id/file", requireAdvisingUser, function (req, res) {
    const submission = db.prepare("SELECT user_id AS userId, file_data AS fileData, file_name AS fileName, file_mime AS fileMime FROM progress_task_submissions WHERE id = ?").get(req.params.id);
    if (!submission || !submission.fileData) return res.status(404).json({ message: "Không tìm thấy tệp bài làm." });
    if (submission.userId !== req.user.id) {
        const assigned = req.user.role === "mentor" && db.prepare("SELECT 1 FROM mentor_assignments WHERE student_id = ? AND mentor_id = ?").get(submission.userId, req.user.id);
        if (!assigned) return res.status(403).json({ message: "Bạn không có quyền xem tệp này." });
    }
    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.type(submission.fileMime || "application/octet-stream");
    res.set("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(submission.fileName || "bai-lam")}`);
    return res.send(submission.fileData);
});

app.get("/api/mentor/students/:studentId/submissions", requireMentor, function (req, res) {
    const studentId = Number(req.params.studentId);
    const assigned = db.prepare("SELECT 1 FROM mentor_assignments WHERE student_id = ? AND mentor_id = ?").get(studentId, req.user.id);
    if (!assigned) return res.status(404).json({ message: "Sinh viên này chưa được phân công cho bạn." });
    const progress = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(studentId);
    let roadmapId = ""; try { roadmapId = progress ? JSON.parse(progress.roadmap_json).roadmapId : ""; } catch (_) {}
    if (!roadmapId) return res.json({ submissions: [] });
    const rows = db.prepare(`SELECT id, task_id AS taskId, task_title AS taskTitle, course_code AS courseCode,
        topic_name AS topicName, response_text AS responseText, artifact_url AS artifactUrl, file_name AS fileName,
        status, score, mentor_feedback AS mentorFeedback, submitted_at AS submittedAt, reviewed_at AS reviewedAt
        FROM progress_task_submissions WHERE user_id = ? AND roadmap_id = ? ORDER BY submitted_at DESC, rowid DESC`).all(studentId, roadmapId);
    const latest = new Map();
    rows.forEach(row => { if (!latest.has(row.taskId)) latest.set(row.taskId, {
        ...row, fileUrl: row.fileName ? `/api/progress/submissions/${encodeURIComponent(row.id)}/file` : ""
    }); });
    return res.json({ submissions: [...latest.values()] });
});

app.post("/api/mentor/submissions/:id/review", sameOrigin, requireMentor, function (req, res) {
    const submission = db.prepare("SELECT * FROM progress_task_submissions WHERE id = ?").get(req.params.id);
    if (!submission) return res.status(404).json({ message: "Không tìm thấy bài nộp." });
    const assigned = db.prepare("SELECT 1 FROM mentor_assignments WHERE student_id = ? AND mentor_id = ?").get(submission.user_id, req.user.id);
    if (!assigned) return res.status(403).json({ message: "Bạn không được phân công hướng dẫn sinh viên này." });
    const currentProgressRow = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(submission.user_id);
    let currentRoadmapId = "";
    try { currentRoadmapId = currentProgressRow ? JSON.parse(currentProgressRow.roadmap_json).roadmapId : ""; } catch (_) {}
    if (currentRoadmapId !== submission.roadmap_id) return res.status(409).json({ message: "Bài nộp thuộc lộ trình cũ. Hãy tải lại hàng đợi bài nộp hiện tại." });
    const decision = String(req.body?.decision || "");
    const score = Number(req.body?.score);
    const feedback = String(req.body?.feedback || "").trim().slice(0, 2000);
    if (!["accepted", "revision_requested"].includes(decision) || !Number.isInteger(score) || score < 1 || score > 5 || feedback.length < 3) {
        return res.status(400).json({ message: "Chọn kết quả, đánh giá 1–5 và ghi nhận xét ít nhất 3 ký tự." });
    }
    const tx = db.transaction(() => {
        db.prepare(`UPDATE progress_task_submissions SET status = ?, score = ?, mentor_feedback = ?, reviewed_at = datetime('now') WHERE id = ?`)
            .run(decision, score, feedback, submission.id);
        if (decision === "accepted") {
            const row = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(submission.user_id);
            if (row) {
                const progress = JSON.parse(row.roadmap_json);
                if (progress.roadmapId === submission.roadmap_id) {
                    for (const week of progress.weeks || []) for (const task of week.tasks || []) if (String(task.id) === submission.task_id) {
                        task.done = true; task.completedAt = new Date().toISOString();
                    }
                    db.prepare("UPDATE student_progress SET roadmap_json = ?, updated_at = datetime('now') WHERE user_id = ?")
                        .run(JSON.stringify(progress), submission.user_id);
                }
            }
        } else if (decision === "revision_requested") {
            const row = db.prepare("SELECT roadmap_json FROM student_progress WHERE user_id = ?").get(submission.user_id);
            if (row) {
                const progress = JSON.parse(row.roadmap_json);
                if (progress.roadmapId === submission.roadmap_id) {
                    for (const week of progress.weeks || []) for (const task of week.tasks || []) if (String(task.id) === submission.task_id) {
                        task.done = false; task.completedAt = null;
                    }
                    db.prepare("UPDATE student_progress SET roadmap_json = ?, updated_at = datetime('now') WHERE user_id = ?")
                        .run(JSON.stringify(progress), submission.user_id);
                }
            }
        }
    });
    tx();
    return res.json({ reviewed: true, status: decision, score });
});

app.get("/api/advising/chat/history", requireAdvisingUser, function (req, res) {
    const rows = db.prepare(`SELECT role, message AS text FROM (
        SELECT id, role, message FROM advising_chat_messages WHERE user_id = ?
        ORDER BY id DESC LIMIT 50
    ) ORDER BY id ASC`).all(req.user.id);
    res.set("Cache-Control", "no-store");
    return res.json({ messages: rows });
});

app.delete("/api/advising/chat/history", sameOrigin, requireAdvisingUser, function (req, res) {
    db.prepare("DELETE FROM advising_chat_messages WHERE user_id = ?").run(req.user.id);
    return res.json({ cleared: true });
});

// =====================================
// API TRỢ LÝ TƯ VẤN GEMINI
// POST /api/advising/chat
// API key chỉ được đọc ở backend, không gửi xuống trình duyệt.
// =====================================
app.post("/api/advising/chat", sameOrigin, limiter, async function (req, res) {
    if (!req.isAuthenticated || !req.isAuthenticated()) return res.status(401).json({ message: "Vui lòng đăng nhập để sử dụng tư vấn AI." });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return res.status(503).json({ message: "Backend chưa được cấu hình GEMINI_API_KEY." });
    }

    const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
    if (!question || question.length > 500) {
        return res.status(400).json({ message: "Câu hỏi bắt buộc và tối đa 500 ký tự." });
    }

    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-12) : [];
    const contents = history
        .filter(item => item && ["user", "assistant"].includes(item.role)
            && typeof item.text === "string" && item.text.trim().length > 0
            && item.text.length <= 3000)
        .map(item => ({
            role: item.role === "assistant" ? "model" : "user",
            parts: [{ text: item.text.trim() }]
        }));
    contents.push({ role: "user", parts: [{ text: question }] });

    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    try {
        const upstream = await fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey
            },
            body: JSON.stringify({
                systemInstruction: {
                    parts: [{ text: "Bạn là trợ lý tư vấn học tập EduTrack. Trả lời bằng tiếng Việt, rõ ràng, thực tế và có cấu trúc. Không khẳng định biết dữ liệu GPA hay hồ sơ của sinh viên nếu dữ liệu đó chưa được cung cấp. Không bịa chính sách hoặc tài liệu của trường; hãy nói rõ khi chưa đủ thông tin. Đưa gợi ý học tập an toàn, có thể thực hiện." }]
                },
                contents,
                generationConfig: { temperature: 0.6, maxOutputTokens: 700 }
            }),
            signal: AbortSignal.timeout(30000)
        });

        if (!upstream.ok) {
            console.error("Gemini advising API returned HTTP", upstream.status);
            return res.status(502).json({ message: "Trợ lý AI tạm thời không phản hồi. Vui lòng thử lại." });
        }

        const payload = await upstream.json();
        const reply = payload?.candidates?.[0]?.content?.parts
            ?.map(part => typeof part.text === "string" ? part.text : "")
            .join("").trim();
        if (!reply) {
            return res.status(502).json({ message: "AI chưa tạo được câu trả lời. Vui lòng thử lại." });
        }
        const saveChat = db.prepare("INSERT INTO advising_chat_messages (user_id, role, message) VALUES (?, ?, ?)");
        const saveTurn = db.transaction(() => {
            saveChat.run(req.user.id, "user", question);
            saveChat.run(req.user.id, "assistant", reply.slice(0, 6000));
            db.prepare(`DELETE FROM advising_chat_messages WHERE user_id = ? AND id NOT IN (
                SELECT id FROM advising_chat_messages WHERE user_id = ? ORDER BY id DESC LIMIT 50
            )`).run(req.user.id, req.user.id);
        });
        saveTurn();
        res.set("Cache-Control", "no-store");
        return res.json({ reply });
    } catch (error) {
        console.error("Gemini advising request failed:", error.name || "Error");
        return res.status(502).json({ message: "Không kết nối được trợ lý AI. Vui lòng thử lại sau." });
    }
});

// =====================================
// 13. API ĐĂNG XUẤT
// POST /api/auth/logout
// =====================================

app.post(
    "/api/auth/logout",
    sameOrigin,
    function (req, res) {

        req.logout(function (error) {

            if (error) {

                return res.status(500).json({
                    message: "Không thể đăng xuất."
                });
            }

            req.session.destroy(function (destroyError) {

                if (destroyError) {

                    return res.status(500).json({
                        message:
                            "Không thể kết thúc phiên."
                    });
                }

                res.clearCookie("edutrack.sid", {
                    path: "/"
                });

                return res.json({
                    message: "Đã đăng xuất."
                });
            });
        });
    }
);

// =====================================
// FORGOT PASSWORD - CONFIGURATION
// =====================================

const resetTokenLifetime = 15 * 60 * 1000;
const resetCooldown = 10 * 60 * 1000;

const resetSuccessMessage =
    "Nếu email phù hợp với tài khoản EduTrack, bạn sẽ nhận được liên kết đặt lại mật khẩu.";

const smtpPort = Number(
    process.env.SMTP_PORT || 587
);

const smtpConfigured = Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS &&
    process.env.SMTP_FROM &&
    process.env.APP_BASE_URL
);

const transporter = smtpConfigured
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: smtpPort,
        secure: smtpPort === 465,
        requireTLS: smtpPort !== 465,
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
        }
    })
    : null;

function hashToken(token) {

    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
}

const passwordResetLimiter = rateLimit({

    windowMs: 60 * 60 * 1000,

    limit: 10,

    standardHeaders: "draft-7",

    legacyHeaders: false,

    message: {
        message:
            "Quá nhiều yêu cầu. Vui lòng thử lại sau."
    }
});

// =====================================
// API 1: YÊU CẦU QUÊN MẬT KHẨU
// =====================================

app.post(
    "/api/auth/forgot-password",
    sameOrigin,
    passwordResetLimiter,
    async function (req, res) {

        const email = typeof req.body?.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        const emailPattern =
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (
            email.length > 254 ||
            !emailPattern.test(email)
        ) {

            return res.status(400).json({
                message:
                    "Địa chỉ email không hợp lệ."
            });
        }

        if (!smtpConfigured) {

            return res.status(503).json({
                message:
                    "Dịch vụ gửi email chưa được cấu hình."
            });
        }

        try {

            const user = db.prepare(`
                SELECT id, email
                FROM users
                WHERE email = ?
                AND password_hash IS NOT NULL
            `).get(email);

            // Không cho biết email có tài khoản hay không
            if (!user) {

                return res.json({
                    message: resetSuccessMessage
                });
            }

            const now = Date.now();

            // Hạn chế gửi nhiều email cho cùng tài khoản
            const latest = db.prepare(`
                SELECT created_at
                FROM password_reset_tokens
                WHERE user_id = ?
                ORDER BY created_at DESC
                LIMIT 1
            `).get(user.id);

            if (
                latest &&
                now - latest.created_at < resetCooldown
            ) {

                return res.json({
                    message: resetSuccessMessage
                });
            }

            const token = crypto
                .randomBytes(32)
                .toString("hex");

            const tokenHash = hashToken(token);

            const baseUrl = new URL(
                process.env.APP_BASE_URL
            );

            if (
                baseUrl.protocol !== "https:" &&
                !(
                    baseUrl.protocol === "http:" &&
                    baseUrl.hostname === "localhost"
                )
            ) {
                throw new Error(
                    "Cần HTTPS nếu website không chạy trên localhost"
                );
            }

            const resetUrl = new URL(
                "/pages/reset-password.html",
                baseUrl
            );

            resetUrl.searchParams.set("token", token);

            // Xóa token cũ của tài khoản
            db.prepare(`
                DELETE FROM password_reset_tokens
                WHERE user_id = ?
            `).run(user.id);

            db.prepare(`
                INSERT INTO password_reset_tokens (
                    user_id,
                    token_hash,
                    expires_at,
                    created_at
                )
                VALUES (?, ?, ?, ?)
            `).run(
                user.id,
                tokenHash,
                now + resetTokenLifetime,
                now
            );

            try {

                await transporter.sendMail({

                    from: process.env.SMTP_FROM,

                    to: user.email,

                    subject:
                        "EduTrack - Đặt lại mật khẩu",

                    text:
                        "Bạn đã yêu cầu đặt lại mật khẩu EduTrack.\n\n" +
                        "Truy cập liên kết sau:\n" +
                        resetUrl.toString() +
                        "\n\nLiên kết có hiệu lực 15 phút và chỉ dùng một lần.\n" +
                        "Nếu không yêu cầu, bạn có thể bỏ qua email này."
                });

            } catch (mailError) {

                db.prepare(`
                    DELETE FROM password_reset_tokens
                    WHERE token_hash = ?
                `).run(tokenHash);

                console.error(
                    "Send reset email failed:",
                    mailError
                );
            }

        } catch (error) {

            console.error("Forgot password error:", error);
        }

        return res.json({
            message: resetSuccessMessage
        });
    }
);

// =====================================
// API 2: ĐẶT LẠI MẬT KHẨU
// =====================================

app.post(
    "/api/auth/reset-password",
    sameOrigin,
    passwordResetLimiter,
    async function (req, res) {

        try {

            const {
                token,
                password,
                confirmPassword
            } = req.body || {};

            if (
                typeof token !== "string" ||
                !/^[a-f0-9]{64}$/.test(token)
            ) {

                return res.status(400).json({
                    message:
                        "Liên kết đặt lại mật khẩu không hợp lệ."
                });
            }

            if (
                typeof password !== "string" ||
                password.length < 8 ||
                password.length > 64
            ) {

                return res.status(400).json({
                    message:
                        "Mật khẩu phải từ 8 đến 64 ký tự."
                });
            }

            if (password !== confirmPassword) {

                return res.status(400).json({
                    message:
                        "Mật khẩu xác nhận không trùng khớp."
                });
            }

            const tokenHash = hashToken(token);

            // Băm mật khẩu trước khi cập nhật
            const newHash = await bcrypt.hash(
                password,
                12
            );

            // Transaction để token chỉ được sử dụng một lần
            const transaction = db.transaction(function () {

                const record = db.prepare(`
                    SELECT user_id, expires_at
                    FROM password_reset_tokens
                    WHERE token_hash = ?
                `).get(tokenHash);

                if (
                    !record ||
                    record.expires_at <= Date.now()
                ) {
                    return false;
                }

                const updated = db.prepare(`
                    UPDATE users
                    SET password_hash = ?
                    WHERE id = ?
                    AND password_hash IS NOT NULL
                `).run(
                    newHash,
                    record.user_id
                );

                if (updated.changes !== 1) {
                    return false;
                }

                // Token đã sử dụng sẽ bị xóa
                db.prepare(`
                    DELETE FROM password_reset_tokens
                    WHERE user_id = ?
                `).run(record.user_id);

                return true;
            });

            const success = transaction();

            if (!success) {

                return res.status(400).json({
                    message:
                        "Liên kết đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu liên kết mới."
                });
            }

            return res.json({
                message:
                    "Đặt lại mật khẩu thành công."
            });

        } catch (error) {

            console.error("Reset password error:", error);

            return res.status(500).json({
                message:
                    "Không thể đặt lại mật khẩu. Vui lòng thử lại."
            });
        }
    }
);

// =====================================
// 14. GOOGLE OAUTH - REGISTER / LOGIN
// =====================================

// Tạo địa chỉ trả lỗi theo đúng trang
function googleErrorPage(mode, code) {

    const page = mode === "register"
        ? "/pages/register.html"
        : "/pages/login.html";

    return page + "?error=" +
        encodeURIComponent(code);
}

// Xóa trạng thái OAuth sau khi có lỗi
function finishGoogleWithError(req, res, mode, code) {

    if (req.session) {

        delete req.session.googleAuthMode;

        return req.session.save(function () {

            return res.redirect(
                googleErrorPage(mode, code)
            );
        });
    }

    return res.redirect(
        googleErrorPage(mode, code)
    );
}

// =====================================
// BẮT ĐẦU QUÁ TRÌNH GOOGLE OAUTH
// =====================================

function startGoogleAuth(mode) {

    return function (req, res, next) {

        // Kiểm tra Google OAuth đã được cấu hình
        if (!googleConfigured) {

            return res.redirect(
                googleErrorPage(
                    mode,
                    "google_unavailable"
                )
            );
        }

        // Ghi lại mục đích xác thực
        req.session.googleAuthMode = mode;

        // Lưu session trước khi chuyển đến Google
        req.session.save(function (error) {

            if (error) {

                console.error(
                    "Google session error:",
                    error
                );

                return res.redirect(
                    googleErrorPage(
                        mode,
                        "google_failed"
                    )
                );
            }

            // Chuyển người dùng sang Google
            passport.authenticate(
                "google",
                {
                    scope: ["profile", "email"],

                    // Bảo vệ quá trình OAuth
                    state: true
                }
            )(req, res, next);
        });
    };
}

// =====================================
// ĐĂNG KÝ GOOGLE
// =====================================

app.get(
    "/api/auth/google/register",
    limiter,
    startGoogleAuth("register")
);

// =====================================
// ĐĂNG NHẬP GOOGLE
// =====================================

app.get(
    "/api/auth/google/login",
    limiter,
    startGoogleAuth("login")
);

// Đường dẫn cũ không còn được sử dụng
app.get("/api/auth/google", function (req, res) {

    return res.redirect("/pages/login.html");
});

// =====================================
// 15. GOOGLE OAUTH CALLBACK
// =====================================

app.get(
    "/api/auth/google/callback",
    function (req, res, next) {

        // Xác định trang bắt đầu xác thực
        const mode =
            req.session?.googleAuthMode;

        if (
            mode !== "register" &&
            mode !== "login"
        ) {

            return res.redirect(
                googleErrorPage(
                    "login",
                    "google_failed"
                )
            );
        }

        // Kiểm tra Google đã được cấu hình
        if (!googleConfigured) {

            return finishGoogleWithError(
                req,
                res,
                mode,
                "google_unavailable"
            );
        }

        // Thực hiện xác thực Google
        passport.authenticate(
            "google",

            function (error, user, info) {

                // =====================================
                // 1. LỖI XÁC THỰC
                // =====================================

                if (error) {

                    console.error(
                        "Google callback error:",
                        error
                    );

                    return finishGoogleWithError(
                        req,
                        res,
                        mode,
                        "google_failed"
                    );
                }

                // =====================================
                // 2. GOOGLE TỪ CHỐI ĐĂNG NHẬP
                // =====================================

                if (!user) {

                    const allowedErrors = [
                        "google_failed",
                        "google_conflict",
                        "google_not_registered",
                        "google_already_registered"
                    ];

                    const code =
                        allowedErrors.includes(info?.message)
                            ? info.message
                            : "google_failed";

                    return finishGoogleWithError(
                        req,
                        res,
                        mode,
                        code
                    );
                }

                // =====================================
                // 3. XÁC THỰC THÀNH CÔNG
                // =====================================

                // Tạo session mới để tránh session fixation
                req.session.regenerate(function (sessionError) {

                    if (sessionError) {

                        console.error(
                            "Regenerate session error:",
                            sessionError
                        );

                        return res.redirect(
                            googleErrorPage(
                                mode,
                                "google_failed"
                            )
                        );
                    }

                    // =====================================
                    // 4. TẠO PHIÊN ĐĂNG NHẬP
                    // =====================================

                    req.login(
                        user,
                        function (loginError) {

                            if (loginError) {

                                console.error(
                                    "Google login error:",
                                    loginError
                                );

                                return res.redirect(
                                    googleErrorPage(
                                        mode,
                                        "google_failed"
                                    )
                                );
                            }

                            // =====================================
                            // 5. LƯU SESSION
                            // =====================================

                            req.session.save(function (saveError) {

                                if (saveError) {

                                    console.error(
                                        "Save session error:",
                                        saveError
                                    );

                                    return res.redirect(
                                        googleErrorPage(
                                            mode,
                                            "google_failed"
                                        )
                                    );
                                }

                                // =====================================
                                // 6. CHUYỂN VỀ TRANG CHỦ
                                // =====================================

                                return res.redirect(
                                    "/index.html"
                                );
                            });
                        }
                    );
                });
            }
        )(req, res, next);
    }
);

// =====================================
// 16. PHỤC VỤ FRONTEND
// =====================================

app.get("/", function (req, res) {

    res.redirect("/pages/register.html");
});

app.use(
    "/assets",
    express.static(
        path.join(root, "assets"),
        { dotfiles: "deny" }
    )
);

app.use(
    "/pages",
    express.static(
        path.join(root, "pages"),
        { dotfiles: "deny" }
    )
);

app.get("/index.html", function (req, res) {

    const home = path.join(root, "index.html");

    if (!fs.existsSync(home)) {

        return res.redirect("/pages/register.html");
    }

    res.sendFile(home);
});

// =====================================
// 17. XỬ LÝ LỖI SERVER
// =====================================

app.use(function (error, req, res, next) {

    if (
        error instanceof SyntaxError &&
        "body" in error
    ) {

        return res.status(400).json({
            message: "JSON không hợp lệ."
        });
    }

    console.error(error);

    return res.status(500).json({
        message: "Lỗi máy chủ."
    });
});

// =====================================
// 18. KHỞI ĐỘNG SERVER
// =====================================

app.listen(port, function () {

    console.log(
        `EduTrack running at http://localhost:${port}/pages/register.html`
    );
    console.log(`Mentor: http://localhost:${port}/pages/mentor-dashboard.html`);
});