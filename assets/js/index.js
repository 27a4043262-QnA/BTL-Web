"use strict";

(function () {

    let authEventRegistered = false;

    // Đánh dấu lần tải tin tức hiện tại
    let homeNewsRequest = 0;
    // Đánh dấu lần tải GPA hiện tại
    let homeGpaRequest = 0;
    // Đánh dấu lần tải lộ trình hiện tại
    let homeRoadmapRequest = 0;
    // Quản lý mục cảm nhận
    let experienceEventRegistered = false;
    let homeExperienceRequest = 0;
    /* ==========================================
       1. KHỞI TẠO TRANG CHỦ
    ========================================== */

    function etInitHome() {

        const homeNews = document.querySelector(
            "#main-content #et-home-news-list"
        );

        if (!homeNews) return;

        etInitHomeAuth();
        etInitHomeNews();
        etInitHomeExperiences();
    }

    /* ==========================================
       2. TRẠNG THÁI ĐĂNG NHẬP
    ========================================== */

    function etInitHomeAuth() {

        // Đăng ký sự kiện một lần
        if (!authEventRegistered) {

            window.addEventListener(
                "et:auth-changed",
                etUpdateHomeUI
            );

            authEventRegistered = true;
        }

        etUpdateHomeUI();
    }

    function etUpdateHomeUI() {

        const gpaIntro = document.querySelector(
            "#main-content .gpa.et-section"
        );

        const gpaDashboard = document.querySelector(
            "#main-content .gpa-dashboard"
        );

        const ctaSection = document.querySelector(
            "#main-content .cta"
        );

        if (!gpaIntro || !gpaDashboard) return;

        // Lấy trạng thái đăng nhập
        const auth = window.EduTrackAuth;

        const isLoggedIn =
            typeof auth?.isLoggedIn === "function" &&
            auth.isLoggedIn() === true;

        // Chưa đăng nhập: hiển thị phần giới thiệu
        // Đã đăng nhập: hiển thị GPA cá nhân
        gpaIntro.hidden = isLoggedIn;
        gpaDashboard.hidden = !isLoggedIn;

        // CTA chỉ hiện khi chưa đăng nhập
        if (ctaSection) {
            ctaSection.hidden = isLoggedIn;
        }

        if (isLoggedIn) {

            // Tải dữ liệu GPA & lộ trình riêng của tài khoản
            etLoadHomeGpa();
            etLoadHomeRoadmap();

        } else {

            // Xóa dữ liệu tài khoản trước đó khỏi giao diện
            etRenderHomeGpa(null);
            etRenderHomeRoadmap(null);
        }
    }


/* ==========================================
   3. HIỂN THỊ KẾT QUẢ GPA TRÊN TRANG CHỦ
========================================== */

function etRenderHomeGpa(result, emptyMessage) {

    const dashboard = document.querySelector(
        "#main-content #gpa-dashboard"
    );

    if (!dashboard) return;

    const gpaValue = dashboard.querySelector(
        ".gpa-value"
    );

    const gpaChart = dashboard.querySelector(
        ".gpa-chart"
    );

    const summaryValues = dashboard.querySelectorAll(
        ".gpa-summary strong"
    );

    const tableBody = dashboard.querySelector(
        "#et-home-gpa-courses"
    );

    const courseHint = dashboard.querySelector(
        "#et-home-course-hint"
    );

    if (
        !gpaValue ||
        !gpaChart ||
        summaryValues.length < 4 ||
        !tableBody
    ) {
        return;
    }

    const failedCell = summaryValues[3].closest(".et-sum-cell");

    // Trạng thái chưa có dữ liệu
    if (
        !result ||
        !Array.isArray(result.results) ||
        result.results.length === 0
    ) {

        gpaValue.textContent = "--";

        gpaChart.style.setProperty(
            "--percent",
            "0%"
        );

        gpaChart.setAttribute(
            "aria-label",
            "Chưa có dữ liệu GPA"
        );

        summaryValues.forEach(item => {
            item.textContent = "0";
        });

        failedCell?.classList.remove("is-warn");

        if (courseHint) {
            courseHint.textContent = "";
        }

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 6;

        cell.textContent =
            emptyMessage ||
            "Bạn chưa có kết quả GPA được lưu. Hãy tính GPA để xem tại đây.";

        row.appendChild(cell);
        tableBody.replaceChildren(row);

        return;
    }

    // =====================================
    // GPA HỆ 4
    // =====================================

    const average4 = Number(result.average4);

    gpaValue.textContent = Number.isFinite(average4)
        ? average4.toFixed(2)
        : "--";

    const percentage = Number.isFinite(average4)
        ? Math.max(0, Math.min(100, average4 / 4 * 100))
        : 0;

    gpaChart.style.setProperty(
        "--percent",
        percentage + "%"
    );

    gpaChart.setAttribute(
        "aria-label",
        `GPA hiện tại: ${Number.isFinite(average4) ? average4.toFixed(2) : "chưa có"} trên 4.0`
    );

    // =====================================
    // THỐNG KÊ
    // =====================================

    const totalCredits = Number(result.totalCredits) || 0;

    const passed = result.passed ??
        result.results.filter(course => course.passed).length;

    const failed = result.failed ??
        result.results.length - passed;

    summaryValues[0].textContent = totalCredits;

    summaryValues[1].textContent =
        result.results.length;

    summaryValues[2].textContent = passed;

    summaryValues[3].textContent = failed;

    failedCell?.classList.toggle("is-warn", failed > 0);

    if (courseHint) {
        courseHint.textContent =
            `${result.results.length} môn · ${totalCredits} tín chỉ`;
    }

    // =====================================
    // DANH SÁCH MÔN HỌC
    // =====================================

    const fragment = document.createDocumentFragment();

    result.results.forEach((course, index) => {

        const row = document.createElement("tr");
        if (!course.passed) {
            row.classList.add("is-fail");
        }

        const code = String(course.code || "--").trim();
        let displayName = String(course.name || "--").trim();
        if (code && code !== "--") {
            const suffix = ` (${code})`;
            if (displayName.endsWith(suffix)) {
                displayName = displayName.slice(0, -suffix.length).trim();
            }
        }

        const values = [
            index + 1,
            code,
            displayName || "--",
            course.credits ?? 0,
            Number.isFinite(Number(course.score))
                ? Number(course.score).toFixed(2)
                : "--"
        ];

        values.forEach(value => {

            const cell = document.createElement("td");

            cell.textContent = value;

            row.appendChild(cell);
        });

        // Cột xếp loại
        const gradeCell = document.createElement("td");

        const gradeTag = document.createElement("span");

        gradeTag.className = "grade-tag";

        const letter = String(course.letter || "--");

        if (!course.passed) {
            gradeTag.classList.add("fail");
        } else if (letter.includes("+")) {
            gradeTag.classList.add("plus");
        }

        gradeTag.textContent = letter;

        gradeCell.appendChild(gradeTag);
        row.appendChild(gradeCell);

        fragment.appendChild(row);
    });

    tableBody.replaceChildren(fragment);
}

function etRenderHomeRoadmap(roadmap) {

    const strip = document.querySelector(
        "#main-content #et-home-roadmap-strip"
    );

    if (!strip) return;

    const labelEl = strip.querySelector("#et-home-roadmap-label");
    const pctEl = strip.querySelector("#et-home-roadmap-pct");
    const fillEl = strip.querySelector("#et-home-roadmap-fill");
    const trackEl = strip.querySelector("#et-home-roadmap-track");
    const linkEl = strip.querySelector("#et-home-roadmap-link");

    if (!labelEl || !pctEl || !fillEl || !trackEl || !linkEl) return;

    const weeks = Array.isArray(roadmap?.weeks) ? roadmap.weeks : [];
    const allTasks = weeks.flatMap(week => Array.isArray(week.tasks) ? week.tasks : []);

    if (allTasks.length === 0) {
        labelEl.textContent =
            "Chưa có lộ trình học tập · Tạo lộ trình cá nhân hóa từ Tư vấn";
        pctEl.textContent = "0%";
        fillEl.style.width = "0%";
        trackEl.setAttribute("aria-valuenow", "0");
        linkEl.href = "pages/advising-contact.html";
        linkEl.textContent = "Tạo lộ trình ngay →";
        return;
    }

    const doneCount = allTasks.filter(task => Boolean(task.done)).length;
    const pct = Math.round((doneCount / allTasks.length) * 100);

    let activeIndex = weeks.findIndex(week =>
        (week.tasks || []).some(task => !task.done)
    );
    if (activeIndex < 0) {
        activeIndex = weeks.length - 1;
    }

    const activeWeek = weeks[activeIndex];
    const activeTasks = Array.isArray(activeWeek?.tasks) ? activeWeek.tasks : [];
    const activeDone = activeTasks.filter(task => Boolean(task.done)).length;
    const nextTask = activeTasks.find(task => !task.done) || null;

    labelEl.textContent =
        `Tiến độ lộ trình hiện tại · Giai đoạn ${activeIndex + 1} ` +
        `(${activeDone}/${activeTasks.length} nhiệm vụ)`;
    pctEl.textContent = `${pct}%`;
    fillEl.style.width = `${pct}%`;
    trackEl.setAttribute("aria-valuenow", String(pct));

    if (nextTask && activeWeek?.id != null && nextTask.id != null) {
        linkEl.href =
            `pages/progress-detail.html?phase=${encodeURIComponent(activeWeek.id)}&task=${encodeURIComponent(nextTask.id)}`;
        linkEl.textContent = "Học nhiệm vụ tiếp →";
    } else {
        linkEl.href = "pages/progress.html";
        linkEl.textContent = "Xem lộ trình →";
    }
}

async function etLoadHomeRoadmap() {

    const strip = document.querySelector(
        "#main-content #et-home-roadmap-strip"
    );

    if (!strip) return;

    const requestNumber = ++homeRoadmapRequest;

    try {
        const response = await fetch("/api/progress/roadmap", {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
            headers: { Accept: "application/json" }
        });

        const data = await response.json().catch(() => null);
        if (requestNumber !== homeRoadmapRequest || !strip.isConnected) {
            return;
        }

        if (!response.ok) {
            etRenderHomeRoadmap(null);
            return;
        }

        etRenderHomeRoadmap(data?.roadmap || null);
    } catch (_) {
        if (requestNumber === homeRoadmapRequest && strip.isConnected) {
            etRenderHomeRoadmap(null);
        }
    }
}


/* ==========================================
   4. TẢI GPA ĐÃ LƯU TỪ BACKEND
========================================== */

async function etLoadHomeGpa() {

    const dashboard = document.querySelector(
        "#main-content #gpa-dashboard"
    );

    if (!dashboard || dashboard.hidden) return;

    const tableBody = dashboard.querySelector(
        "#et-home-gpa-courses"
    );

    if (!tableBody) return;

    // Đánh dấu request mới nhất
    const requestNumber = ++homeGpaRequest;

    // Hiển thị trạng thái đang tải
    const loadingRow = document.createElement("tr");
    const loadingCell = document.createElement("td");

    loadingCell.colSpan = 6;
    loadingCell.textContent = "Đang tải kết quả GPA...";

    loadingRow.appendChild(loadingCell);
    tableBody.replaceChildren(loadingRow);

    try {

        // API chỉ trả kết quả của tài khoản đang đăng nhập
        const response = await fetch(
            "/api/learning/gpa",
            {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store",
                headers: {
                    "Accept": "application/json"
                }
            }
        );

        const data = await response.json().catch(() => null);

        if (!response.ok) {

            const error = new Error(
                data?.message ||
                `Không thể tải GPA (HTTP ${response.status}).`
            );

            error.status = response.status;

            throw error;
        }

        // Bỏ qua phản hồi cũ nếu đã có request mới
        if (
            requestNumber !== homeGpaRequest ||
            !dashboard.isConnected
        ) {
            return;
        }

        // Chưa có kết quả nào được lưu
        if (!data?.record?.result) {

            etRenderHomeGpa(null);

            return;
        }

        // Hiển thị kết quả GPA đã lưu
        etRenderHomeGpa(data.record.result);

    } catch (error) {

        if (
            requestNumber !== homeGpaRequest ||
            !dashboard.isConnected
        ) {
            return;
        }

        console.error(
            "Lỗi tải GPA trang chủ:",
            error
        );

        const message = error.status === 401
            ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
            : "Không thể tải kết quả GPA. Vui lòng thử lại.";

        etRenderHomeGpa(null, message);
    }
}

    /* ==========================================
       5. ĐƯỜNG DẪN GỐC WEBSITE
    ========================================== */

    function etGetRootURL() {

        // Ưu tiên đường dẫn gốc do main.js cung cấp
        if (window.EduTrackRouter?.rootURL) {

            return window.EduTrackRouter.rootURL;

        }

        // Khi mở trực tiếp index.html
        const script = document.querySelector(
            'script[src$="index.js"]'
        );

        if (script) {

            return new URL("../../", script.src).href;

        }

        return new URL("./", window.location.href).href;
    }

    /* ==========================================
       6. TẠO THẺ TIN TỨC
    ========================================== */

    function etCreateHomeNewsCard(article, rootURL) {

        // Thẻ article
        const card = document.createElement("article");

        card.className = "news-card et-card";

        // Hình ảnh
        const image = document.createElement("img");

        // Đường dẫn ảnh trong JSON được khai báo
        // tương đối với pages/news.html
        const newsPageURL = new URL(
            "pages/news.html",
            rootURL
        );

        image.src = new URL(
            article.image,
            newsPageURL
        ).href;

        image.alt = article.title;
        image.width = 400;
        image.height = 170;
        image.loading = "lazy";

        // Tiêu đề
        const title = document.createElement("h3");

        title.textContent = article.title;

        // Mô tả
        const description = document.createElement("p");

        description.textContent = article.summary;

        // Liên kết đọc thêm
        const link = document.createElement("a");

        link.className = "read-more";
        link.textContent = "Đọc thêm →";

        link.href = new URL(
            "pages/news-detail.html?id=" +
                encodeURIComponent(article.id),
            rootURL
        ).href;

        link.setAttribute(
            "aria-label",
            "Đọc thêm: " + article.title
        );

        // Ghép thẻ
        card.append(
            image,
            title,
            description,
            link
        );

        return card;
    }

    /* ==========================================
       7. TẢI TIN TỨC TỪ JSON
    ========================================== */

    async function etInitHomeNews() {

        const newsList = document.querySelector(
            "#et-home-news-list"
        );

        const newsStatus = document.querySelector(
            "#et-home-news-status"
        );

        if (!newsList || !newsStatus) return;

        // Không khởi tạo lặp trên cùng nội dung
        if (
            newsList.dataset.initialized === "true"
        ) {
            return;
        }

        newsList.dataset.initialized = "true";

        const requestNumber = ++homeNewsRequest;

        const rootURL = etGetRootURL();

        // Trạng thái loading
        newsStatus.hidden = false;

        newsStatus.textContent =
            "Đang tải tin tức nổi bật...";

        newsList.replaceChildren();

        try {

            // Đường dẫn tới JSON có sẵn
            const jsonURL = new URL(
                "assets/data/news.json",
                rootURL
            );

            // Tải dữ liệu bằng fetch (AJAX)
            const response = await fetch(jsonURL);

            if (!response.ok) {

                throw new Error(
                    "HTTP " + response.status
                );

            }

            const data = await response.json();

            // Kiểm tra định dạng JSON
            if (!Array.isArray(data)) {

                throw new Error(
                    "Dữ liệu JSON phải là một mảng"
                );

            }

            // Kiểm tra còn ở đúng trang chủ không
            if (
                requestNumber !== homeNewsRequest ||
                document.querySelector(
                    "#et-home-news-list"
                ) !== newsList
            ) {
                return;
            }

            // Lọc các bản ghi hợp lệ
            const validArticles = data.filter(function (item) {

                return (
                    item &&
                    Number.isInteger(item.id) &&
                    typeof item.title === "string" &&
                    typeof item.summary === "string" &&
                    typeof item.date === "string" &&
                    typeof item.image === "string"
                );

            });

            // Sắp xếp mới nhất trước
            validArticles.sort(function (a, b) {

                return b.date.localeCompare(a.date);

            });

            // Lấy tối đa 3 bài
            const featuredArticles = validArticles.slice(
                0,
                3
            );

            // Trạng thái không có dữ liệu
            if (featuredArticles.length === 0) {

                newsStatus.textContent =
                    "Hiện chưa có tin tức nổi bật.";

                return;
            }

            // Tạo danh sách bằng DOM
            const fragment = document.createDocumentFragment();

            featuredArticles.forEach(function (article) {

                const card = etCreateHomeNewsCard(
                    article,
                    rootURL
                );

                fragment.appendChild(card);

            });

            // Cập nhật giao diện
            newsList.replaceChildren(fragment);

            // Ẩn trạng thái loading
            newsStatus.hidden = true;

        } catch (error) {

            console.error(
                "Lỗi tải tin tức trang chủ:",
                error
            );

            // Không cập nhật nếu đã chuyển trang
            if (
                requestNumber !== homeNewsRequest ||
                document.querySelector(
                    "#et-home-news-list"
                ) !== newsList
            ) {
                return;
            }

            newsStatus.hidden = false;

            newsStatus.textContent =
                "Không thể tải tin tức. Vui lòng thử lại.";

        }

    }


/* ==========================================
   8. CẢM NHẬN TỪ SINH VIÊN
========================================== */

// Hiển thị thông báo
function etShowExperienceMessage(text, isError = false) {

    const message = document.querySelector(
        "#et-experience-message"
    );

    if (!message) return;

    message.textContent = text || "";
    message.hidden = !text;

    message.classList.toggle(
        "is-error",
        isError
    );

    message.classList.toggle(
        "is-success",
        Boolean(text) && !isError
    );
}

// Gọi API cảm nhận
async function etExperienceRequest(url, options = {}) {

    const response = await fetch(url, {

        credentials: "same-origin",
        cache: "no-store",

        ...options,

        headers: {
            Accept: "application/json",
            ...(options.body !== undefined
                ? { "Content-Type": "application/json" }
                : {}),
            ...(options.headers || {})
        }

    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {

        const error = new Error(
            data?.message ||
            `Yêu cầu không thành công (HTTP ${response.status}).`
        );

        error.status = response.status;

        throw error;
    }

    return data;
}

// Định dạng thời gian
function etFormatExperienceTime(value) {

    if (!value) return "Vừa xong";

    // SQLite datetime('now') lưu theo UTC
    const date = new Date(
        String(value).replace(" ", "T") + "Z"
    );

    if (Number.isNaN(date.getTime())) {
        return "Vừa xong";
    }

    return new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "short",
        timeStyle: "short"
    }).format(date);
}

// Cập nhật thông tin người dùng trong khung đăng
async function etUpdateExperienceComposer() {

    const section = document.querySelector(
        "#main-content #et-home-experiences"
    );

    if (!section) return;

    const composer = section.querySelector(
        "#et-experience-composer"
    );

    const guest = section.querySelector(
        "#et-experience-guest"
    );

    const nameElement = section.querySelector(
        "#et-experience-current-name"
    );

    const avatarElement = section.querySelector(
        "#et-experience-current-avatar"
    );

    try {

        const data = await etExperienceRequest(
            "/api/auth/me"
        );

        if (!section.isConnected) return;

        const user = data.user;

        composer.hidden = !user;
        guest.hidden = Boolean(user);

        if (user) {

            const fullname =
                user.fullname || "Tài khoản EduTrack";

            nameElement.textContent = fullname;
        }

    } catch (error) {

        console.error(
            "Không thể lấy thông tin người dùng:",
            error
        );

        composer.hidden = true;
        guest.hidden = false;
    }
}

// Tạo giao diện một cảm nhận
function etCreateExperienceCard(comment) {

    const card = document.createElement("article");

    card.className = "et-experience-card";

    // =====================================
    // HEADER
    // =====================================

    const header = document.createElement("div");

    header.className = "et-experience-card-header";

    const avatar = document.createElement("div");

    avatar.className = "et-experience-avatar";

    avatar.setAttribute("aria-hidden", "true");

    const avatarIcon = document.createElement("i");

    avatarIcon.className = "fas fa-user";

    avatarIcon.setAttribute("aria-hidden", "true");

    avatar.appendChild(avatarIcon);

    const author = document.createElement("div");

    author.className = "et-experience-author";

    const authorName = document.createElement("strong");

    authorName.textContent =
        comment.authorName || "Người dùng EduTrack";

    const time = document.createElement("span");

    time.className = "et-experience-time";

    time.textContent = etFormatExperienceTime(
        comment.createdAt
    );

    if (comment.updatedAt) {

        time.textContent += " · Đã chỉnh sửa";
    }

    author.append(authorName, time);

    header.append(avatar, author);

    // =====================================
    // NỘI DUNG
    // =====================================

    const content = document.createElement("p");

    content.className = "et-experience-content";

    content.textContent = comment.content;

    card.append(header, content);


// NÚT XÓA Chỉ chủ sở hữu mới nhìn thấy
// =====================================

if (comment.isMine) {

    const deleteButton = document.createElement("button");

    deleteButton.type = "button";

    deleteButton.className = "et-experience-delete-btn";

    deleteButton.setAttribute(
        "aria-label",
        "Xóa cảm nhận"
    );

    deleteButton.setAttribute(
        "title",
        "Xóa cảm nhận"
    );

    // Icon thùng rác Font Awesome
    const deleteIcon = document.createElement("i");

    deleteIcon.className = "fas fa-trash-alt";

    deleteIcon.setAttribute(
        "aria-hidden",
        "true"
    );

    deleteButton.appendChild(deleteIcon);

    // Xử lý xóa
    deleteButton.addEventListener("click", async function () {

        const confirmed = await etConfirmExperienceDelete();

        if (!confirmed) return;

        deleteButton.disabled = true;

        try {

            await etExperienceRequest(
                `/api/experiences/${comment.id}`,
                {
                    method: "DELETE"
                }
            );

            etShowExperienceMessage(
                "Đã xóa cảm nhận thành công."
            );

            await etLoadHomeExperiences();

        } catch (error) {

            etShowExperienceMessage(
                error.message ||
                "Không thể xóa cảm nhận.",
                true
            );

            deleteButton.disabled = false;
        }
    });

    // Đưa biểu tượng lên góc phải phần thông tin người đăng
    header.appendChild(deleteButton);
}

    return card;
}

// =====================================
// MODAL XÁC NHẬN XÓA CẢM NHẬN
// =====================================

function etConfirmExperienceDelete() {

    const modal = document.querySelector(
        "#et-experience-confirm"
    );

    const cancelButton = document.querySelector(
        "#et-confirm-cancel"
    );

    const deleteButton = document.querySelector(
        "#et-confirm-delete"
    );

    if (!modal || !cancelButton || !deleteButton) {
        console.error("Không tìm thấy modal xác nhận xóa.");
        return Promise.resolve(false);
    }

    return new Promise(resolve => {

        const previousFocus = document.activeElement;

        const previousOverflow = document.body.style.overflow;

        let finished = false;

        function closeModal(confirmed) {

            if (finished) return;

            finished = true;

            modal.hidden = true;

            document.body.style.overflow =
                previousOverflow;

            modal.onclick = null;

            cancelButton.onclick = null;
            deleteButton.onclick = null;

            document.removeEventListener(
                "keydown",
                handleKeydown
            );

            if (previousFocus?.isConnected) {
                previousFocus.focus();
            }

            resolve(confirmed);
        }

        // Nhấn Escape để đóng
        function handleKeydown(event) {

            if (event.key === "Escape") {
                closeModal(false);
            }

            // Giữ focus trong hộp thoại
            if (event.key === "Tab") {

                event.preventDefault();

                cancelButton.focus();
            }
        }

        // Nhấn Hủy
        cancelButton.onclick = function () {
            closeModal(false);
        };

        // Nhấn Xóa cảm nhận
        deleteButton.onclick = function () {
            closeModal(true);
        };

        // Nhấn ra ngoài khung thì đóng
        modal.onclick = function (event) {

            if (event.target === modal) {
                closeModal(false);
            }
        };

        document.addEventListener(
            "keydown",
            handleKeydown
        );

        // Hiển thị modal
        document.body.style.overflow = "hidden";

        modal.hidden = false;

        cancelButton.focus();

    });
}

// Tải danh sách cảm nhận từ backend
async function etLoadHomeExperiences() {

    const section = document.querySelector(
        "#main-content #et-home-experiences"
    );

    if (!section) return;

    const list = section.querySelector(
        "#et-experience-list"
    );

    if (!list) return;

    const requestNumber = ++homeExperienceRequest;

    const loading = document.createElement("p");

    loading.className = "et-experience-loading";

    loading.textContent = "Đang tải cảm nhận...";

    list.replaceChildren(loading);

    try {

        const data = await etExperienceRequest(
            "/api/experiences"
        );

        // Bỏ qua phản hồi của lần tải cũ
        if (
            requestNumber !== homeExperienceRequest ||
            !section.isConnected
        ) {
            return;
        }

        const comments = Array.isArray(data.comments)
            ? data.comments
            : [];

        if (comments.length === 0) {

            const empty = document.createElement("p");

            empty.className = "et-experience-empty";

            empty.textContent =
                "Chưa có cảm nhận nào. Hãy là người đầu tiên chia sẻ!";

            list.replaceChildren(empty);

            return;
        }

        const fragment = document.createDocumentFragment();

        comments.forEach(comment => {

            fragment.appendChild(
                etCreateExperienceCard(comment)
            );
        });

        list.replaceChildren(fragment);

    } catch (error) {

        if (
            requestNumber !== homeExperienceRequest ||
            !section.isConnected
        ) {
            return;
        }

        console.error(
            "Load experiences error:",
            error
        );

        const status = document.createElement("p");

        status.className = "et-experience-empty";

        status.textContent =
            "Không thể tải cảm nhận. Vui lòng thử lại.";

        list.replaceChildren(status);
    }
}

// Khởi tạo khu vực cảm nhận
function etInitHomeExperiences() {

    const section = document.querySelector(
        "#main-content #et-home-experiences"
    );

    if (!section) return;

    const form = section.querySelector(
        "#et-experience-form"
    );

    const textarea = section.querySelector(
        "#et-experience-input"
    );

    const counter = section.querySelector(
        "#et-experience-counter"
    );

    const submitButton = form?.querySelector(
        'button[type="submit"]'
    );

    if (!form || !textarea || !counter || !submitButton) {
        return;
    }

    // Chỉ gắn sự kiện một lần trên cùng form
    if (form.dataset.initialized !== "true") {

        form.dataset.initialized = "true";

        // Đếm ký tự
        textarea.addEventListener("input", function () {

            counter.textContent =
                `${textarea.value.length}/500 ký tự`;

            submitButton.disabled =
                !textarea.value.trim();
        });

        // Đăng cảm nhận
        form.addEventListener("submit", async function (event) {

            event.preventDefault();

            const content = textarea.value.trim();

            if (!content) {

                etShowExperienceMessage(
                    "Vui lòng nhập nội dung cảm nhận.",
                    true
                );

                return;
            }

            if (content.length > 500) {

                etShowExperienceMessage(
                    "Cảm nhận không được vượt quá 500 ký tự.",
                    true
                );

                return;
            }

            submitButton.disabled = true;

            submitButton.textContent = "Đang đăng...";

            try {

                await etExperienceRequest(
                    "/api/experiences",
                    {
                        method: "POST",

                        body: JSON.stringify({
                            content
                        })
                    }
                );

                textarea.value = "";

                counter.textContent = "0/500 ký tự";

                etShowExperienceMessage(
                    "Cảm nhận của bạn đã được đăng thành công."
                );

                await etLoadHomeExperiences();

            } catch (error) {

                console.error(
                    "Post experience error:",
                    error
                );

                etShowExperienceMessage(
                    error.message ||
                    "Không thể đăng cảm nhận. Vui lòng thử lại.",
                    true
                );

            } finally {

                if (form.isConnected) {

                    submitButton.disabled =
                        !textarea.value.trim();

                    submitButton.textContent = "Đăng";
                }
            }
        });
    }

    // Cập nhật thông tin đăng nhập
    etUpdateExperienceComposer();

    // Tải cảm nhận
    etLoadHomeExperiences();

    // Cập nhật giao diện khi đăng nhập hoặc đăng xuất
    if (!experienceEventRegistered) {

        window.addEventListener(
            "et:auth-changed",
            function () {

                etUpdateExperienceComposer();

                etLoadHomeExperiences();
            }
        );

        experienceEventRegistered = true;
    }
}
    /* ==========================================
       8. KHỞI TẠO TRANG
    ========================================== */

    // Mở trang chủ trực tiếp hoặc reload
    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            etInitHome,
            { once: true }
        );

    } else {

        etInitHome();

    }

    // Khi main.js chuyển trang bằng SPA
    document.addEventListener(
        "edutrack:page-loaded",
        etInitHome
    );

})();