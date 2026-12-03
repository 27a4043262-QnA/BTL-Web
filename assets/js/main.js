/* === Header / Sidebar === */
(() => {
    "use strict";

    // Đường dẫn gốc website
    const ROOT = new URL("../../", document.currentScript.src);

    const PAGES = {
        "index.html": ["Trang chủ", "home"],
        "courses.html": ["Môn học", "courses"],
        "course-detail.html": ["Chi tiết môn học", "courses"],
        "gpa-calculator.html": ["Tính GPA", "gpa"],
        "gpa-projection.html": ["Dự phóng GPA", "projection"],
        "advising.html": ["Tư vấn", "advising"],
        "advising-contact.html": ["Tư vấn lộ trình", "advising"],
        "mentor-dashboard.html": ["Không gian Mentor", "mentor"],
        "about.html": ["Giới thiệu", "about"],
        "profile.html": ["Thông tin cá nhân", "profile"],
        "progress.html": ["Tiến độ học tập", "progress"],
        "progress-detail.html": ["Chi tiết nhiệm vụ", "progress"],
        "progress-subject.html": ["Tiến độ theo môn", "progress"],
        "progress-material.html": ["Tài liệu học tập", "progress"],
        "csbm.html": ["Chính sách bảo mật", "privacy"],
        "DieuKhoanSuDung.html": ["Điều khoản sử dụng", "terms"],
        "bqtl.html": ["Bản quyền tài liệu", "copyright"],
        "login.html": ["Đăng nhập", ""],
        "register.html": ["Đăng ký", ""],
        "news.html": ["Tin tức & Sự kiện", "news"],
        "news-detail.html": ["Chi tiết tin tức", "news"]
    };

    const CATEGORIES = {
        "dai-cuong": "Đại cương",
        "co-so-nganh": "Cơ sở ngành",
        "chuyen-nganh": "Chuyên ngành"
    };

    const SHARED_CSS = new Set([
        "bootstrap.min.css",
        "main.css",
        "chatbot.css"
    ]);

    let navRoot;
    let mainContent;
    let controller;
    let requestId = 0;

    const loadedScripts = new Map();

    const getURL = path => new URL(path, ROOT).href;

    /* ==========================================
       1. TRANG HIỆN TẠI
    ========================================== */

    function getCurrentPage() {
        const url = new URL(location.href);

        const file =
            url.pathname.split("/").pop() || "index.html";

        const category = url.searchParams.get("category");

        const config = PAGES[file] || ["EduTrack", ""];

        const title =
            file === "courses.html" && CATEGORIES[category]
                ? CATEGORIES[category]
                : config[0];

        return {
            file,
            category,
            title,
            key: config[1]
        };
    }

    /* ==========================================
       2. CHUẨN HÓA ĐƯỜNG DẪN
    ========================================== */

    function fixNavigationLinks() {
        navRoot.querySelectorAll(
            "[data-et-href]"
        ).forEach(link => {
            const url = new URL(
                link.dataset.etHref,
                ROOT
            );

            if (link.dataset.etCategory) {
                url.searchParams.set(
                    "category",
                    link.dataset.etCategory
                );
            }

            link.href = url.href;
        });

        navRoot.querySelectorAll(
            "[data-et-src]"
        ).forEach(img => {
            img.src = getURL(img.dataset.etSrc);
        });
    }

    function fixContentPaths(container, pageURL) {
        container.querySelectorAll("*").forEach(el => {
            ["href", "src", "poster", "action"].forEach(attr => {
                const value = el.getAttribute(attr);

                if (
                    !value ||
                    value.startsWith("#") ||
                    /^(data:|javascript:|mailto:|tel:)/i.test(value)
                ) {
                    return;
                }

                try {
                    el.setAttribute(
                        attr,
                        new URL(value, pageURL).href
                    );
                } catch (error) {
                    console.warn("Đường dẫn lỗi:", value);
                }
            });

            // Ảnh responsive
            const srcset = el.getAttribute("srcset");

            if (srcset && !srcset.includes("data:")) {
                const fixed = srcset.split(",").map(item => {
                    const parts = item.trim().split(/\s+/);

                    if (!parts[0]) return "";

                    try {
                        parts[0] = new URL(
                            parts[0],
                            pageURL
                        ).href;
                    } catch (error) {
                        console.warn(
                            "Đường dẫn srcset lỗi:",
                            parts[0]
                        );
                    }

                    return parts.join(" ");
                });

                el.setAttribute("srcset", fixed.join(", "));
            }
        });
    }

    /* ==========================================
       3. TẢI HEADER + SIDEBAR MỘT LẦN
    ========================================== */

    async function loadNavigation() {
        const [response] = await Promise.all([
            fetch(getURL("pages/navigation.html")),
            loadFontAwesome()
        ]);

        if (!response.ok) {
            throw new Error(
                "Không tải được navigation.html"
            );
        }

        navRoot.innerHTML = await response.text();

        fixNavigationLinks();
        initSidebar();
        initAccount();
        initNotifications();
        updateRoleNavigation();
        window.addEventListener("et:auth-changed", updateRoleNavigation);

        document.body.classList.add(
            "et-has-navigation"
        );
    }

    function updateRoleNavigation() {
        if (!navRoot) return;

        const user = window.EduTrackAuth?.getUser?.();
        const isMentor = user?.role === "mentor";

        // Ẩn/hiện các nhóm chức năng theo vai trò
        navRoot.querySelectorAll("[data-et-role]").forEach(element => {
            const role = element.dataset.etRole;

            const visible = isMentor
                ? role !== "student"
                : role !== "mentor";

            element.hidden = !visible;
            element.style.display = visible ? "" : "none";
        });

        // Thay mục Trang chủ bằng Quản lý sinh viên đối với Mentor
        const homeEntries = navRoot.querySelectorAll(
            '.et-sidebar [data-et-page="home"], ' +
            '.et-sidebar [data-et-mentor-home="true"]'
        );

        homeEntries.forEach(entry => {
            const link = entry.matches("a[href]")
                ? entry
                : entry.querySelector("a[href]");

            const labelRoot = link || entry;
            const label = isMentor
                ? "Không gian Mentor"
                : "Trang chủ";

            // Thay nội dung chữ nhưng giữ nguyên biểu tượng
            const walker = document.createTreeWalker(
                labelRoot,
                NodeFilter.SHOW_TEXT
            );

            while (walker.nextNode()) {
                const node = walker.currentNode;

                if (
                    node.nodeValue.includes("Trang chủ") ||
                    node.nodeValue.includes("Quản lý sinh viên")
                ) {
                    node.nodeValue = node.nodeValue.replace(
                        /Trang chủ|Quản lý sinh viên/g,
                        label
                    );
                }
            }

            // Cập nhật đường dẫn và trạng thái menu
            entry.dataset.etPage = isMentor ? "mentor" : "home";
            entry.dataset.etMentorHome = "true";

            entry.hidden = false;
            entry.style.display = "";

            if (link) {
                const target = isMentor
                    ? "pages/mentor-dashboard.html"
                    : "index.html";

                link.href = getURL(target);
                link.dataset.etHref = target;
                link.setAttribute("aria-label", label);
                link.title = label;
            }
        });

        // Tiêu đề nhóm chức năng
        const heading = navRoot.querySelector("[data-et-role-heading]");

        if (heading) {
            heading.textContent = isMentor
                ? "KHÔNG GIAN MENTOR"
                : "QUẢN LÝ CÁ NHÂN";
        }

        navRoot.classList.toggle("et-mentor-navigation", isMentor);
    }

    /* ==========================================
       4. QUẢN LÝ CSS RIÊNG TỪNG TRANG
    ========================================== */

    function isPageCSS(url) {
        const parsed = new URL(url);
        const name = parsed.pathname.split("/").pop();

        return (
            parsed.origin === ROOT.origin &&
            !SHARED_CSS.has(name)
        );
    }

    function registerInitialAssets() {
        document.querySelectorAll(
            'link[rel~="stylesheet"][href]'
        ).forEach(link => {
            const absoluteURL = link.href;

            // Cố định đường dẫn trước khi pushState
            link.setAttribute("href", absoluteURL);

            if (isPageCSS(absoluteURL)) {
                link.dataset.etPageCss = "true";
            }
        });

        document.querySelectorAll(
            "script[src]"
        ).forEach(script => {
            loadedScripts.set(
                script.src,
                Promise.resolve()
            );
        });
    }

    async function updatePageCSS(doc, pageURL, id) {
        const desired = new Set(
            [...doc.querySelectorAll(
                'link[rel~="stylesheet"][href]'
            )]
                .map(link => new URL(
                    link.getAttribute("href"),
                    pageURL
                ).href)
                .filter(isPageCSS)
        );

        const loading = [];

        for (const href of desired) {
            const exists = [
                ...document.querySelectorAll(
                    'link[rel~="stylesheet"][href]'
                )
            ].some(link => link.href === href);

            if (exists) continue;

            const link = document.createElement("link");

            link.rel = "stylesheet";
            link.href = href;
            link.dataset.etPageCss = "true";

            loading.push(new Promise(resolve => {
                link.onload = resolve;

                link.onerror = () => {
                    console.warn("Không tải được CSS:", href);
                    resolve();
                };
            }));

            document.head.appendChild(link);
        }

        await Promise.all(loading);

        if (id !== requestId) return;

        document.querySelectorAll(
            '[data-et-page-css="true"]'
        ).forEach(link => {
            if (!desired.has(link.href)) {
                link.remove();
            }
        });
    }

    
    /* ==========================================
       5. TẢI JAVASCRIPT RIÊNG TỪNG TRANG
    ========================================== */

    async function loadPageScripts(doc, pageURL, id) {
        const scripts = [
            ...doc.querySelectorAll("script[src]")
        ];

        for (const item of scripts) {
            if (id !== requestId) return;

            const src = new URL(
                item.getAttribute("src"),
                pageURL
            ).href;

            if (loadedScripts.has(src)) {
                await loadedScripts.get(src);
                continue;
            }

            const promise = new Promise(resolve => {
                const script = document.createElement(
                    "script"
                );

                script.src = src;
                script.async = false;

                if (item.type) {
                    script.type = item.type;
                }

                script.onload = resolve;

                script.onerror = () => {
                    console.error(
                        "Không tải được JavaScript:",
                        src
                    );
                    resolve();
                };

                document.body.appendChild(script);
            });

            loadedScripts.set(src, promise);
            await promise;
        }
    }

    /* ==========================================
       6. CHUYỂN TRANG - CHỈ THAY CONTENT
    ========================================== */

    async function navigate(url, addHistory = true) {
        const target = new URL(url, location.href);

        // Hủy yêu cầu tải trang trước nếu có
        if (controller) {
            controller.abort();
        }

        controller = new AbortController();

        const id = ++requestId;

        mainContent.setAttribute("aria-busy", "true");

        try {
            const response = await fetch(target.href, {
                signal: controller.signal
            });

            if (!response.ok) {
                throw new Error(
                    `Không tải được trang: ${response.status}`
                );
            }

            const html = await response.text();

            if (id !== requestId) return;

            const doc = new DOMParser().parseFromString(
                html,
                "text/html"
            );

            const newMain =
                doc.querySelector("#main-content") ||
                doc.querySelector("main");

            if (!newMain) {
                throw new Error(
                    "Trang HTML không có thẻ <main>"
                );
            }

            const content = newMain.cloneNode(true);

            // Script trong nội dung được xử lý riêng
            content.querySelectorAll("script").forEach(
                script => script.remove()
            );

            fixContentPaths(content, target.href);

            await updatePageCSS(doc, target.href, id);

            if (id !== requestId) return;

            // CHỈ THAY NỘI DUNG BÊN PHẢI
            mainContent.innerHTML = content.innerHTML;
            mainContent.className = newMain.className;

            // Giữ dấu nhận diện trang Mentor khi điều hướng SPA.
            // Nếu thiếu thuộc tính này, mentor-dashboard.js không tìm thấy
            // vùng trang để khởi tạo lại danh sách khi quay lại.
            if (newMain.hasAttribute("data-mentor-dashboard")) {
                mainContent.setAttribute("data-mentor-dashboard", "");
                // #main-content được tái sử dụng giữa các trang SPA. Xóa cờ
                // cũ để mentor-dashboard.js khởi tạo lại trên DOM mới.
                mainContent.removeAttribute("data-initialized");
            } else {
                mainContent.removeAttribute("data-mentor-dashboard");
            }

            // =============================================
            // ĐỒNG BỘ LOẠI TRANG CHO PROGRESS.JS
            // =============================================

            // Giúp progress.js nhận diện đúng:
            // dashboard, detail, subject, material
            if (newMain.hasAttribute("data-progress-page")) {
                mainContent.setAttribute(
                    "data-progress-page",
                    newMain.getAttribute("data-progress-page")
                );
            } else {
                mainContent.removeAttribute("data-progress-page");
            }

            // Cập nhật URL không reload website
            if (addHistory) {
                history.pushState(
                    { edutrack: true },
                    "",
                    target.href
                );
            }

            document.title = doc.title || "EduTrack";

            updateActiveMenu();
            updateBreadcrumb();

            await loadPageScripts(doc, target.href, id);

            if (id !== requestId) return;
if (window.lucide) {
    window.lucide.createIcons();
}
            // Thông báo cho JS riêng của từng trang
            document.dispatchEvent(
                new CustomEvent("edutrack:page-loaded", {
                    detail: {
                        ...getCurrentPage(),
                        url: target.href
                    }
                })
            );

            syncCourseFilter();

            mainContent.scrollTop = 0;

            window.scrollTo(0, 0);

        } catch (error) {
            if (
                error.name === "AbortError" ||
                id !== requestId
            ) {
                return;
            }

            console.error("Lỗi điều hướng:", error);

            const oldMessage = mainContent.querySelector(
                ".et-router-error"
            );

            oldMessage?.remove();

            const message = document.createElement("p");

            message.className = "et-router-error";
            message.setAttribute("role", "alert");
            message.textContent =
                "Không thể tải nội dung. Vui lòng thử lại.";

            mainContent.prepend(message);

        } finally {
            if (id === requestId) {
                mainContent.removeAttribute("aria-busy");
            }
        }
    }

    /* ==========================================
       7. BẮT SỰ KIỆN CLICK LINK
    ========================================== */

    function handleLinkClick(event) {
        if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.metaKey
        ) {
            return;
        }

        if (!(event.target instanceof Element)) return;

        const link = event.target.closest("a[href]");

        if (!link) return;

        if (
            link.hasAttribute("download") ||
            link.hasAttribute("data-et-no-spa") ||
            (link.target && link.target !== "_self")
        ) {
            return;
        }

        const href = link.getAttribute("href");

        if (!href || href.startsWith("#")) return;

        const url = new URL(link.href, location.href);
        if (
            link.dataset.etCategory &&
            getCurrentPage().file === "courses.html"
            ) {
            event.preventDefault();

            // Đang ở đúng danh mục thì không xử lý lại
            if (url.href === location.href) {
                return;
            }

            history.pushState(
                { edutrack: true },
                "",
                url.href
            );

            syncCourseFilter();
            updateActiveMenu();
            updateBreadcrumb();

            return;
        }

        // Không xử lý link ngoài website
        if (url.origin !== ROOT.origin) return;

        // Chỉ xử lý file HTML thuộc dự án
        if (!url.pathname.startsWith(ROOT.pathname)) return;
        if (!/\.html?$/i.test(url.pathname)) return;

        const current = new URL(location.href);
        const destination = new URL(url.href);

        // Cùng trang, cùng URL: không làm gì
        if (current.href === destination.href) {
            event.preventDefault();
            return;
        }

        // Cùng trang, chỉ khác hash: cho phép chuyển đến mục neo
        if (
            current.origin === destination.origin &&
            current.pathname === destination.pathname &&
            current.search === destination.search
        ) {
            return;
        }

        // Chuyển sang trang khác mà không tải lại Header + Sidebar
        event.preventDefault();
        navigate(url.href);
    }

    /* ==========================================
       8. ĐÁNH DẤU MENU ĐANG CHỌN
    ========================================== */

    function updateActiveMenu() {
        const page = getCurrentPage();

        navRoot.querySelectorAll(
            ".et-active"
        ).forEach(el => {
            el.classList.remove("et-active");
        });

        navRoot.querySelectorAll(
            '.et-sidebar [aria-current="page"]'
        ).forEach(el => {
            el.removeAttribute("aria-current");
        });

        navRoot.querySelectorAll(
            "[data-et-page]"
        ).forEach(link => {
            if (link.dataset.etPage === page.key) {
                link.classList.add("et-active");
                link.setAttribute(
                    "aria-current",
                    "page"
                );
            }
        });

        // Active mục Môn học
        if (
            page.file === "courses.html" ||
            page.file === "course-detail.html"
        ) {
            navRoot.querySelector(
                ".et-courses-link"
            )?.classList.add("et-active");
        }

        // Active danh mục Môn học
        if (
            page.file === "courses.html" &&
            page.category
        ) {
            navRoot.querySelectorAll(
                "[data-et-category]"
            ).forEach(link => {
                if (
                    link.dataset.etCategory === page.category
                ) {
                    link.classList.add("et-active");
                    link.setAttribute(
                        "aria-current",
                        "page"
                    );
                }
            });
        }
    }

    /* ==========================================
       9. BREADCRUMB TRÊN HEADER
    ========================================== */

    
/* ==========================================
   9. BREADCRUMB TRÊN HEADER
   Dùng chung cho toàn bộ website
========================================== */

function updateBreadcrumb() {

    const container = navRoot.querySelector(
        ".et-topbar-history"
    );

    if (!container) return;

    const page = getCurrentPage();

    const params = new URLSearchParams(
        location.search
    );

    // Tài khoản Mentor không hiển thị Trang chủ trong breadcrumb
    const isMentor = window.EduTrackAuth?.getUser?.()?.role === "mentor";

    const items = isMentor ? [] : [
        {
            title: "Trang chủ",
            href: getURL("index.html")
        }
    ];

    /* ======================================
       1. CÁC TRANG TIẾN ĐỘ HỌC TẬP
    ====================================== */

    const progressPages = [
        "progress.html",
        "progress-detail.html",
        "progress-subject.html",
        "progress-material.html"
    ];

    if (progressPages.includes(page.file)) {

        const dashboardURL = new URL(
            "pages/progress.html",
            ROOT
        );

        // Giữ chế độ demo khi quay lại Dashboard
        if (params.get("view") === "demo") {
            dashboardURL.searchParams.set(
                "view",
                "demo"
            );
        }

        // Trang Dashboard
        if (page.file === "progress.html") {

            items.push({
                title: "Tiến độ học tập",
                href: location.href
            });

        } else {

            // Cấp cha: Tiến độ học tập
            items.push({
                title: "Tiến độ học tập",
                href: dashboardURL.href
            });

            let currentTitle = page.title;

            // Trang chi tiết nhiệm vụ hoặc giai đoạn
            if (page.file === "progress-detail.html") {

                currentTitle =
                    params.has("week") &&
                    !params.has("task")
                        ? "Chi tiết giai đoạn"
                        : "Chi tiết nhiệm vụ";
            }

            // Trang tài liệu hoặc bài tập
            else if (page.file === "progress-material.html") {

                const isExercise =
                    params.get("type") === "exercise";

                currentTitle = isExercise
                    ? "Bài tập thực hành"
                    : "Tài liệu học tập";

                // Giữ đường dẫn quay lại nhiệm vụ
                if (
                    params.has("week") &&
                    params.has("task")
                ) {

                    const detailURL = new URL(
                        "pages/progress-detail.html",
                        ROOT
                    );

                    ["view", "week", "task"].forEach(key => {

                        if (params.has(key)) {
                            detailURL.searchParams.set(
                                key,
                                params.get(key)
                            );
                        }

                    });

                    items.push({
                        title: "Chi tiết nhiệm vụ",
                        href: detailURL.href
                    });
                }
            }

            // Cấp cuối: trang hiện tại
            items.push({
                title: currentTitle,
                href: location.href
            });
        }
    }

    /* ======================================
       2. CÁC TRANG MÔN HỌC
    ====================================== */

    else if (page.file === "courses.html") {

        items.push({
            title: "Môn học",
            href: getURL("pages/courses.html")
        });

        if (
            page.category &&
            CATEGORIES[page.category]
        ) {
            items.push({
                title: CATEGORIES[page.category],
                href: location.href
            });
        }

    }

    else if (page.file === "course-detail.html") {

        items.push({
            title: "Môn học",
            href: getURL("pages/courses.html")
        });

        items.push({
            title: page.title,
            href: location.href
        });

    }

    else if (page.file === "advising-contact.html") {
    items.push({
        title: "Dự phóng GPA",
        href: getURL("pages/gpa-projection.html")
    });

    items.push({
        title: "Tư vấn lộ trình",
        href: location.href
    });
}

    /* ======================================
    3. TRANG CHI TIẾT TIN TỨC
    ====================================== */

    else if (page.file === "news-detail.html") {

        // Cấp cha: Tin tức & Sự kiện
        items.push({
            title: "Tin tức & Sự kiện",
            href: getURL("pages/news.html")
        });

        // Cấp hiện tại: Chi tiết tin tức
        items.push({
            title: "Chi tiết tin tức",
            href: location.href
        });

    }

    /* ======================================
    4. CÁC TRANG CÒN LẠI
    ====================================== */

    else if (page.file !== "index.html") {

        items.push({
            title: page.title,
            href: location.href
        });

    }

    /* ======================================
       4. RENDER BREADCRUMB
    ====================================== */

    container.replaceChildren();

    items.forEach((item, index) => {

        if (index > 0) {

            const separator = document.createElement(
                "span"
            );

            separator.className =
                "et-history-separator";

            separator.textContent = "›";

            container.appendChild(separator);
        }

        const last = index === items.length - 1;

        const element = document.createElement(
            last ? "span" : "a"
        );

        element.textContent = item.title;

        if (last) {

            element.className =
                "et-history-current";

            element.setAttribute(
                "aria-current",
                "page"
            );

        } else {

            element.href = item.href;
        }

        container.appendChild(element);

    });

    container.scrollLeft = container.scrollWidth;
}


    /* ==========================================
       10. SIDEBAR - HAMBURGER + SUBMENU
    ========================================== */

    function initSidebar() {
        const sidebar = navRoot.querySelector(
            ".et-sidebar"
        );

        const toggle = navRoot.querySelector(
            ".et-menu-toggle"
        );

        const mobileToggle = navRoot.querySelector(
            ".et-topbar-menu-btn"
        );

        const toggles = [toggle, mobileToggle].filter(Boolean);

        const overlay = navRoot.querySelector(
            ".et-sidebar-overlay"
        );

        const submenuButtons = navRoot.querySelectorAll(
            ".et-sidebar .et-submenu-toggle"
        );

        if (!sidebar || toggles.length === 0) return;

        let expanded = false;

        try {
            expanded =
                window.innerWidth > 767 &&
                sessionStorage.getItem(
                    "etSidebarExpanded"
                ) === "true";
        } catch (error) {
            expanded = false;
        }

        function setExpanded(value) {
            expanded = value;

            sidebar.classList.toggle(
                "et-expanded",
                expanded
            );

            document.body.classList.toggle(
                "et-nav-expanded",
                expanded
            );

            toggles.forEach(btn => {
                btn.setAttribute(
                    "aria-expanded",
                    String(expanded)
                );

                btn.setAttribute(
                    "aria-label",
                    expanded ? "Thu gọn menu" : "Mở rộng menu"
                );
            });

            overlay?.classList.toggle(
                "et-show",
                expanded && window.innerWidth <= 767
            );

            if (window.innerWidth > 767) {
                try {
                    sessionStorage.setItem(
                        "etSidebarExpanded",
                        String(expanded)
                    );
                } catch (error) {
                    console.warn(
                        "Không lưu được trạng thái Sidebar"
                    );
                }
            }

            if (!expanded) {
                submenuButtons.forEach(button => {
                    button.setAttribute(
                        "aria-expanded",
                        "false"
                    );
                });

                navRoot.querySelectorAll(
                    ".et-sidebar-submenu"
                ).forEach(menu => {
                    menu.classList.remove("et-show");
                });
            }
        }

        // Hamburger (desktop & mobile)
        toggles.forEach(btn => {
            btn.addEventListener("click", () => {
                setExpanded(!expanded);
            });
        });

        // Menu con
        submenuButtons.forEach(button => {
            button.addEventListener("click", () => {
                const name = button.dataset.etSubmenu;

                const submenu = [
                    ...navRoot.querySelectorAll(
                        "[data-et-submenu-content]"
                    )
                ].find(el =>
                    el.dataset.etSubmenuContent === name
                );

                if (!submenu) return;

                if (!expanded) {
                    setExpanded(true);
                }

                const open =
                    !submenu.classList.contains("et-show");

                submenu.classList.toggle(
                    "et-show",
                    open
                );

                button.setAttribute(
                    "aria-expanded",
                    String(open)
                );
            });
        });

        // Overlay mobile
        overlay?.addEventListener("click", () => {
            setExpanded(false);
        });

        // Phím Escape
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && expanded) {
                setExpanded(false);
                const focusTarget =
                    window.innerWidth <= 767 && mobileToggle
                        ? mobileToggle
                        : toggle;
                focusTarget?.focus();
            }
        });

        // Responsive
        window.addEventListener("resize", () => {
            overlay?.classList.toggle(
                "et-show",
                expanded && window.innerWidth <= 767
            );
        });

        // Mobile: chọn danh mục thì đóng menu
        navRoot.querySelectorAll(
            ".et-sidebar a"
        ).forEach(link => {
            link.addEventListener("click", () => {
                if (window.innerWidth <= 767) {
                    setExpanded(false);
                }
            });
        });

        setExpanded(expanded);
    }


    /* ==========================================
    11. QUẢN LÝ TRẠNG THÁI ĐĂNG NHẬP EDUTRACK
    ========================================== */

    function createEduTrackAuth() {

        let currentUser = null;
        let initialized = false;

        // Phát thông báo khi trạng thái đăng nhập thay đổi
        function notifyAuthChanged() {

            window.dispatchEvent(
                new CustomEvent("et:auth-changed", {
                    detail: {
                        user: currentUser,
                        isLoggedIn: Boolean(currentUser)
                    }
                })
            );
        }

        // =====================================
        // KIỂM TRA PHIÊN ĐĂNG NHẬP
        // GET /api/auth/me
        // =====================================

        async function refresh() {

            try {

                const response = await fetch(
                    getURL("api/auth/me"),
                    {
                        method: "GET",

                        credentials: "same-origin",

                        headers: {
                            "Accept": "application/json"
                        },

                        cache: "no-store"
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        "Không thể kiểm tra phiên đăng nhập."
                    );
                }

                const result = await response.json();

                currentUser =
                    result.user &&
                    typeof result.user === "object"
                        ? result.user
                        : null;

            } catch (error) {

                console.error(
                    "Lỗi kiểm tra trạng thái đăng nhập:",
                    error
                );

                currentUser = null;

            } finally {

                initialized = true;

                notifyAuthChanged();
            }

            return currentUser;
        }

        // =====================================
        // KIỂM TRA ĐÃ ĐĂNG NHẬP CHƯA
        // =====================================

        function isLoggedIn() {
            return Boolean(currentUser);
        }

        // =====================================
        // LẤY THÔNG TIN TÀI KHOẢN
        // =====================================

        function getUser() {
            return currentUser;
        }

        // =====================================
        // KIỂM TRA ĐÃ TẢI TRẠNG THÁI CHƯA
        // =====================================

        function isReady() {
            return initialized;
        }

        // =====================================
        // ĐĂNG XUẤT
        // POST /api/auth/logout
        // =====================================

        async function logout() {

            const response = await fetch(
                getURL("api/auth/logout"),
                {
                    method: "POST",

                    credentials: "same-origin",

                    headers: {
                        "Content-Type": "application/json",
                        "Accept": "application/json"
                    },

                    body: JSON.stringify({})
                }
            );

            const result = await response.json()
                .catch(() => ({}));

            if (!response.ok) {

                throw new Error(
                    result.message ||
                    "Đăng xuất không thành công."
                );
            }

            currentUser = null;
            initialized = true;

            notifyAuthChanged();

            return result;
        }

        return {
            refresh,
            isLoggedIn,
            getUser,
            isReady,
            logout
        };
    }

    // =====================================
    // KHỞI TẠO AUTH
    // =====================================

    async function initializeAuth() {

        if (
            !window.EduTrackAuth ||
            typeof window.EduTrackAuth.refresh !== "function"
        ) {

            window.EduTrackAuth = createEduTrackAuth();
        }

        // Phải kiểm tra tài khoản trước khi tạo Header
        await window.EduTrackAuth.refresh();
    }

    /* ==========================================
    11. TÀI KHOẢN TRÊN HEADER
    ========================================== */

    // Cập nhật giao diện theo trạng thái đăng nhập
    function updateAccount() {

        const account = navRoot.querySelector(
            ".et-topbar-account"
        );

        const guest = navRoot.querySelector(
            ".et-topbar-account .et-account-guest"
        );

        const user = navRoot.querySelector(
            ".et-topbar-account .et-account-user"
        );

        const logout = navRoot.querySelector(
            ".et-topbar-account .et-logout-btn"
        );

        const toggle = navRoot.querySelector(
            ".et-topbar-account-toggle"
        );

        const auth = window.EduTrackAuth;

        const loggedIn =
            typeof auth?.isLoggedIn === "function" &&
            auth.isLoggedIn();

        const currentUser =
            typeof auth?.getUser === "function"
                ? auth.getUser()
                : null;

        // =====================================
        // HIỂN THỊ / ẨN THÀNH PHẦN TÀI KHOẢN
        // =====================================

        function setVisible(element, visible) {

            if (!element) return;

            element.hidden = !visible;

            element.style.display =
                visible ? "" : "none";
        }

        setVisible(guest, !loggedIn);

        setVisible(user, loggedIn);

        account?.classList.toggle("et-is-logged-in", loggedIn);

        setVisible(
            logout,
            loggedIn &&
            typeof auth?.logout === "function"
        );

        // =====================================
        // LẤY TÊN NGƯỜI DÙNG
        // =====================================

        if (!loggedIn || !currentUser) {
            navRoot.querySelectorAll(
                "[data-et-user-email]"
            ).forEach(element => {
                element.textContent = "";
                element.hidden = true;
            });
            return;
        }

        const fullName =
            (currentUser.fullname || "").trim();

        // Nếu có nơi hiển thị họ tên đầy đủ
        navRoot.querySelectorAll(
            "[data-et-user-name]"
        ).forEach(element => {

            element.textContent =
                fullName || currentUser.email || "Tài khoản";
        });

        // Email trong menu tài khoản
        navRoot.querySelectorAll(
            "[data-et-user-email]"
        ).forEach(element => {
            const email = (currentUser.email || "").trim();
            element.textContent = email;
            element.hidden = !email;
        });

        // Hỗ trợ truy cập bằng bàn phím và trình đọc màn hình
        if (toggle) {

            toggle.setAttribute(
                "aria-label",
                "Tài khoản " +
                (fullName || currentUser.email || "")
            );
        }
    }

    // Khởi tạo menu tài khoản
    function initAccount() {

        const account = navRoot.querySelector(
            ".et-topbar-account"
        );

        const toggle = navRoot.querySelector(
            ".et-topbar-account-toggle"
        );

        const menu = navRoot.querySelector(
            ".et-topbar-account-menu"
        );

        const logout = navRoot.querySelector(
            ".et-topbar-account .et-logout-btn"
        );

        if (!account || !toggle || !menu) {
            return;
        }

        // ======================================
        // 1. ĐÓNG MENU
        // ======================================

        function closeAccountMenu() {

            menu.hidden = true;

            toggle.setAttribute(
                "aria-expanded",
                "false"
            );

        }

        // ======================================
        // 2. MỞ / ĐÓNG MENU
        // ======================================

        toggle.addEventListener("click", function () {

            const willOpen = menu.hidden;

            if (willOpen) {
                window.dispatchEvent(
                    new CustomEvent("et:close-notifications")
                );
            }

            menu.hidden = !willOpen;

            toggle.setAttribute(
                "aria-expanded",
                String(willOpen)
            );

            if (willOpen) {
                updateAccount();
            }

        });

        // ======================================
        // 3. CLICK NGOÀI MENU THÌ ĐÓNG
        // ======================================

        document.addEventListener("click", function (event) {

            if (!account.contains(event.target)) {
                closeAccountMenu();
            }

        });

        menu.addEventListener("click", function (event) {

            if (event.target.closest("a[href]")) {
                closeAccountMenu();
            }

        });

        // ======================================
        // 4. NHẤN ESC ĐỂ ĐÓNG
        // ======================================

        document.addEventListener("keydown", function (event) {

            if (
                event.key === "Escape" &&
                !menu.hidden
            ) {

                closeAccountMenu();
                toggle.focus();

            }

        });

        // ======================================
        // 5. CHỌN MỤC TRONG MENU
        // ======================================

        menu.querySelectorAll("a").forEach(function (link) {

            link.addEventListener("click", function () {
                closeAccountMenu();
            });

        });

        // ======================================
        // 6. ĐĂNG XUẤT
        // ======================================

        logout?.addEventListener("click", async function () {

            const auth = window.EduTrackAuth;

            if (typeof auth?.logout !== "function") {
                return;
            }

            try {

                logout.disabled = true;

                await auth.logout();

                closeAccountMenu();

                // Chuyển đến trang đăng nhập
                location.href = getURL(
                    "pages/login.html"
                );

            } catch (error) {

                console.error(
                    "Đăng xuất thất bại:",
                    error
                );

                logout.disabled = false;

            }

        });

        // ======================================
        // 7. ĐỒNG BỘ KHI TRẠNG THÁI AUTH THAY ĐỔI
        // ======================================

        window.addEventListener(
            "et:auth-changed",
            function () {

                updateAccount();
                closeAccountMenu();

            }
        );

        // ======================================
        // 8. HIỂN THỊ BAN ĐẦU
        // ======================================

        closeAccountMenu();
        updateAccount();

    }


    /* ==========================================
       11B. THÔNG BÁO TRÊN HEADER (PHƯƠNG ÁN A)
    ========================================== */

    function initNotifications() {

        const wrapper = navRoot.querySelector(
            ".et-topbar-notifications"
        );
        const toggle = navRoot.querySelector(
            ".et-notification-btn"
        );
        const badge = navRoot.querySelector(
            "[data-et-notif-badge]"
        );
        const menu = navRoot.querySelector(
            ".et-topbar-notif-menu"
        );
        const countPill = navRoot.querySelector(
            "[data-et-notif-count]"
        );
        const markAllBtn = navRoot.querySelector(
            "[data-et-notif-mark-all]"
        );
        const tabsGroup = navRoot.querySelector(
            "[data-et-notif-tabs]"
        );
        const listEl = navRoot.querySelector(
            "[data-et-notif-list]"
        );

        if (!wrapper || !toggle || !menu || !listEl) {
            return;
        }

        let currentFilter = "all";
        let currentItems = [];
        let loadRequestId = 0;

        function getStorageKey(user) {
            const id = user?.id ?? user?.email ?? "user";
            return `edutrack_notif_read_v1_${id}`;
        }

        function getReadSet(user) {
            if (!user) return new Set();
            try {
                const raw = localStorage.getItem(getStorageKey(user));
                const parsed = raw ? JSON.parse(raw) : [];
                return new Set(Array.isArray(parsed) ? parsed : []);
            } catch (_) {
                return new Set();
            }
        }

        function saveReadSet(user, set) {
            if (!user) return;
            try {
                localStorage.setItem(
                    getStorageKey(user),
                    JSON.stringify([...set].slice(-100))
                );
            } catch (_) {}
        }

        function formatRelativeTime(value) {
            if (!value) return "Cập nhật gần đây";
            const parsed = new Date(
                typeof value === "string" && !value.includes("T")
                    ? value.replace(" ", "T") + "Z"
                    : value
            );
            const ms = parsed.getTime();
            if (!Number.isFinite(ms)) return "Cập nhật gần đây";

            const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
            if (diffSec < 60) return "Vừa xong";
            if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
            if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
            const days = Math.floor(diffSec / 86400);
            return days === 1 ? "Hôm qua" : `${days} ngày trước`;
        }

        async function fetchJsonSafe(path) {
            try {
                const res = await fetch(getURL(path), {
                    method: "GET",
                    credentials: "same-origin",
                    headers: { Accept: "application/json" },
                    cache: "no-store"
                });
                if (!res.ok) return null;
                return await res.json();
            } catch (_) {
                return null;
            }
        }

        function closeMenu() {
            menu.hidden = true;
            toggle.setAttribute("aria-expanded", "false");
        }

        function renderEmptyState(titleText, descText, showLogin) {
            const box = document.createElement("div");
            box.className = "et-notif-empty";

            const icon = document.createElement("div");
            icon.className = "et-notif-empty-icon";
            icon.setAttribute("aria-hidden", "true");
            icon.textContent = showLogin ? "🔔" : "✓";

            const strong = document.createElement("strong");
            strong.textContent = titleText;

            const p = document.createElement("p");
            p.textContent = descText;

            box.append(icon, strong, p);

            if (showLogin) {
                const loginLink = document.createElement("a");
                loginLink.className = "et-notif-login-btn";
                loginLink.href = getURL("pages/login.html");
                loginLink.setAttribute("data-et-no-spa", "");
                loginLink.textContent = "Đăng nhập ngay";
                box.appendChild(loginLink);
            }

            listEl.replaceChildren(box);
        }

        function render() {
            const auth = window.EduTrackAuth;
            const loggedIn =
                typeof auth?.isLoggedIn === "function" && auth.isLoggedIn();
            const user =
                typeof auth?.getUser === "function" ? auth.getUser() : null;

            if (!loggedIn || !user) {
                if (badge) badge.hidden = true;
                if (countPill) countPill.hidden = true;
                if (markAllBtn) markAllBtn.hidden = true;
                if (tabsGroup) tabsGroup.hidden = true;
                renderEmptyState(
                    "Đăng nhập để xem thông báo",
                    "Theo dõi phản hồi từ cố vấn, đề xuất lộ trình mới và nhắc nhở học tập theo tài khoản của bạn.",
                    true
                );
                return;
            }

            const readSet = getReadSet(user);
            const items = currentItems.map(item => ({
                ...item,
                unread: !readSet.has(item.id)
            }));

            const unreadCount = items.filter(item => item.unread).length;

            if (badge) {
                badge.hidden = unreadCount === 0;
                badge.textContent = unreadCount > 9
                    ? "9+"
                    : String(unreadCount);
            }

            if (countPill) {
                countPill.hidden = false;
                countPill.textContent = unreadCount > 0
                    ? `${unreadCount} mới`
                    : "Đã đọc hết";
            }

            if (markAllBtn) {
                markAllBtn.hidden = false;
                markAllBtn.disabled = unreadCount === 0;
            }

            if (tabsGroup) {
                tabsGroup.hidden = false;
                tabsGroup.querySelectorAll("[data-notif-filter]").forEach(btn => {
                    btn.setAttribute(
                        "aria-pressed",
                        String(btn.dataset.notifFilter === currentFilter)
                    );
                });
            }

            const visible = currentFilter === "unread"
                ? items.filter(item => item.unread)
                : items;

            if (visible.length === 0) {
                renderEmptyState(
                    currentFilter === "unread"
                        ? "Không có thông báo chưa đọc"
                        : "Chưa có thông báo mới",
                    "Các cập nhật về lộ trình, phản hồi cố vấn và tiến độ học tập sẽ xuất hiện tại đây.",
                    false
                );
                return;
            }

            const fragment = document.createDocumentFragment();
            visible.forEach(item => {
                const link = document.createElement("a");
                link.className = "et-notif-item" +
                    (item.unread ? " is-unread" : "");
                link.href = getURL(item.href);
                link.dataset.notifId = item.id;

                const iconEl = document.createElement("span");
                iconEl.className = `et-notif-icon ${item.toneClass}`;
                iconEl.setAttribute("aria-hidden", "true");
                iconEl.textContent = item.icon;

                const bodyEl = document.createElement("span");
                bodyEl.className = "et-notif-body";

                const titleEl = document.createElement("span");
                titleEl.className = "et-notif-item-title";
                titleEl.textContent = item.title;

                const descEl = document.createElement("span");
                descEl.className = "et-notif-item-desc";
                descEl.textContent = item.desc;

                const timeEl = document.createElement("span");
                timeEl.className = "et-notif-item-time";
                timeEl.textContent = formatRelativeTime(item.time);

                bodyEl.append(titleEl, descEl, timeEl);
                link.append(iconEl, bodyEl);

                if (item.unread) {
                    const dot = document.createElement("span");
                    dot.className = "et-notif-unread-dot";
                    dot.setAttribute("aria-label", "Chưa đọc");
                    link.appendChild(dot);
                }

                fragment.appendChild(link);
            });

            listEl.replaceChildren(fragment);
        }

        async function loadNotifications() {
            const auth = window.EduTrackAuth;
            const loggedIn =
                typeof auth?.isLoggedIn === "function" && auth.isLoggedIn();
            const user =
                typeof auth?.getUser === "function" ? auth.getUser() : null;

            if (!loggedIn || !user) {
                currentItems = [];
                render();
                return;
            }

            const seq = ++loadRequestId;
            const collected = [];

            if (user.role === "mentor") {
                const queueData = await fetchJsonSafe("api/mentor/queue");
                if (seq !== loadRequestId) return;

                (queueData?.students || []).forEach(student => {
                    if (Number(student.pendingLearningAlerts) > 0) {
                        collected.push({
                            id: `mentor-alert-${student.studentId}-${student.pendingLearningAlerts}`,
                            toneClass: "is-warn",
                            icon: "!",
                            title: `${student.studentName || "Sinh viên"} có cảnh báo học tập`,
                            desc: `Có ${student.pendingLearningAlerts} cảnh báo kiểm tra kiến thức cần xem xét.`,
                            time: student.createdAt,
                            href: "pages/mentor-dashboard.html"
                        });
                    }
                    if (student.roadmapId && !student.pendingProposal) {
                        collected.push({
                            id: `mentor-queue-${student.studentId}-${student.roadmapId}`,
                            toneClass: "is-blue",
                            icon: "◉",
                            title: `Lộ trình của ${student.studentName || "sinh viên"}`,
                            desc: `Phiên bản v${student.version || 1} — mở không gian Mentor để xem phân tích và phản hồi.`,
                            time: student.createdAt,
                            href: "pages/mentor-dashboard.html"
                        });
                    }
                });
            } else {
                const [
                    roadmapsRes,
                    progressRes,
                    submissionsRes,
                    gpaRes,
                    forecastRes
                ] = await Promise.all([
                    fetchJsonSafe("api/advising/roadmaps"),
                    fetchJsonSafe("api/progress/roadmap"),
                    fetchJsonSafe("api/progress/submissions"),
                    fetchJsonSafe("api/learning/gpa"),
                    fetchJsonSafe("api/forecasts/latest")
                ]);
                if (seq !== loadRequestId) return;

                (roadmapsRes?.roadmaps || [])
                    .filter(item => item.status === "offered")
                    .forEach(offer => {
                        collected.push({
                            id: `v2-offer-${offer.id}`,
                            toneClass: "is-blue",
                            icon: "★",
                            title: "Cố vấn gửi đề xuất Lộ trình V2",
                            desc: offer.mentorNote ||
                                "Lộ trình cập nhật mới đang chờ bạn xem và xác nhận.",
                            time: offer.createdAt,
                            href: "pages/progress.html"
                        });
                    });

                const activeRoadmap = progressRes?.roadmap;
                if (activeRoadmap?.goalAssessment) {
                    const assess = activeRoadmap.goalAssessment;
                    collected.push({
                        id: `goal-assess-${assess.roadmapId}-${assess.updatedAt || ""}`,
                        toneClass: "is-warn",
                        icon: "!",
                        title: "Đánh giá mục tiêu từ cố vấn",
                        desc: assess.rationale ||
                            assess.recommendation ||
                            "Cố vấn đã gửi nhận xét về mục tiêu GPA của bạn.",
                        time: assess.updatedAt,
                        href: "pages/progress.html"
                    });
                }

                (submissionsRes?.submissions || [])
                    .filter(sub => sub.status === "reviewed" || sub.mentorFeedback)
                    .slice(0, 3)
                    .forEach(sub => {
                        collected.push({
                            id: `sub-review-${sub.id}-${sub.reviewedAt || ""}`,
                            toneClass: "is-green",
                            icon: "✓",
                            title: `Phản hồi bài nộp: ${sub.taskTitle || "Nhiệm vụ"}`,
                            desc: sub.mentorFeedback ||
                                (sub.score != null
                                    ? `Điểm đánh giá: ${sub.score}/10.`
                                    : "Cố vấn đã xem và phản hồi bài làm của bạn."),
                            time: sub.reviewedAt || sub.submittedAt,
                            href: "pages/progress.html"
                        });
                    });

                const failedCount = Number(gpaRes?.record?.result?.failed || 0);
                if (failedCount > 0) {
                    collected.push({
                        id: `gpa-failed-${failedCount}-${gpaRes?.record?.updatedAt || ""}`,
                        toneClass: "is-warn",
                        icon: "!",
                        title: `Có ${failedCount} môn chưa đạt trong bảng GPA`,
                        desc: "Mở Dự phóng GPA để lên kế hoạch gỡ điểm và cải thiện tích lũy.",
                        time: gpaRes?.record?.updatedAt,
                        href: "pages/gpa-projection.html"
                    });
                }

                const forecast = forecastRes?.forecast;
                if (
                    forecast &&
                    Number(forecast.targetGPA) > Number(forecast.forecastGPA) + 0.05
                ) {
                    collected.push({
                        id: `forecast-gap-${forecast.forecastId || ""}`,
                        toneClass: "is-warn",
                        icon: "!",
                        title: "GPA dự kiến chưa chạm mục tiêu",
                        desc: `Dự kiến ${Number(forecast.forecastGPA).toFixed(2)} / mục tiêu ${Number(forecast.targetGPA).toFixed(2)}. Điều chỉnh kế hoạch kỳ tới.`,
                        time: forecast.savedAt,
                        href: "pages/gpa-projection.html"
                    });
                }

                if (Array.isArray(activeRoadmap?.weeks)) {
                    let nextPair = null;
                    for (const week of activeRoadmap.weeks) {
                        const pending = (week.tasks || []).find(t => !t.done);
                        if (pending) {
                            nextPair = { week, task: pending };
                            break;
                        }
                    }
                    if (nextPair) {
                        collected.push({
                            id: `next-task-${activeRoadmap.roadmapId || "active"}-${nextPair.task.id}`,
                            toneClass: "is-blue",
                            icon: "▶",
                            title: "Nhiệm vụ tiếp theo đang chờ",
                            desc: `${nextPair.week.title || "Lộ trình"}: ${nextPair.task.title || nextPair.task.text || ""}`,
                            time: progressRes?.updatedAt,
                            href: `pages/progress-detail.html?phase=${encodeURIComponent(nextPair.week.id)}&task=${encodeURIComponent(nextPair.task.id)}`
                        });
                    }
                }
            }

            currentItems = collected;
            render();
        }

        toggle.addEventListener("click", function () {
            const willOpen = menu.hidden;

            if (willOpen) {
                const accMenu = navRoot.querySelector(".et-topbar-account-menu");
                const accToggle = navRoot.querySelector(".et-topbar-account-toggle");
                if (accMenu && !accMenu.hidden) {
                    accMenu.hidden = true;
                    accToggle?.setAttribute("aria-expanded", "false");
                }
            }

            menu.hidden = !willOpen;
            toggle.setAttribute("aria-expanded", String(willOpen));

            if (willOpen) {
                render();
                loadNotifications();
            }
        });

        tabsGroup?.addEventListener("click", function (event) {
            const btn = event.target.closest("[data-notif-filter]");
            if (!btn) return;
            currentFilter = btn.dataset.notifFilter || "all";
            render();
        });

        markAllBtn?.addEventListener("click", function () {
            const user = window.EduTrackAuth?.getUser?.();
            if (!user) return;
            const readSet = getReadSet(user);
            currentItems.forEach(item => readSet.add(item.id));
            saveReadSet(user, readSet);
            render();
        });

        listEl.addEventListener("click", function (event) {
            const itemLink = event.target.closest(".et-notif-item");
            if (itemLink) {
                const user = window.EduTrackAuth?.getUser?.();
                const notifId = itemLink.dataset.notifId;
                if (user && notifId) {
                    const readSet = getReadSet(user);
                    readSet.add(notifId);
                    saveReadSet(user, readSet);
                    render();
                }
                closeMenu();
                return;
            }
            if (event.target.closest(".et-notif-login-btn")) {
                closeMenu();
            }
        });

        document.addEventListener("click", function (event) {
            if (!wrapper.contains(event.target)) {
                closeMenu();
            }
        });

        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && !menu.hidden) {
                closeMenu();
                toggle.focus();
            }
        });

        window.addEventListener("et:close-notifications", closeMenu);
        window.addEventListener("et:auth-changed", function () {
            closeMenu();
            loadNotifications();
        });
        document.addEventListener("edutrack:page-loaded", function () {
            loadNotifications();
        });

        closeMenu();
        loadNotifications();
    }


    /* ==========================================
       12. BỘ LỌC MÔN HỌC
    ========================================== */

    function syncCourseFilter() {
    const page = getCurrentPage();

    if (page.file !== "courses.html") return;

    const category = page.category || "all";

    // Chuyển tab đang chọn
    mainContent.querySelectorAll(
        ".filter-btn[data-filter]"
    ).forEach(button => {
        const active = button.dataset.filter === category;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });

    // Lọc môn học theo danh mục
    mainContent.querySelectorAll(
        "[data-course-category]"
    ).forEach(card => {
        const categories = (
            card.dataset.courseCategory || ""
        ).split(/[\s,]+/);

        card.hidden = category !== "all" &&
            !categories.includes(category);
    });
}

/* ==========================================
   TẢI FONT AWESOME DÙNG CHUNG
========================================== */

let fontAwesomePromise = null;

function loadFontAwesome() {
    if (fontAwesomePromise) return fontAwesomePromise;

    const cssURL =
        "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/5.15.4/css/all.min.css";
    const fontURL =
        "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/5.15.4/webfonts/fa-solid-900.woff2";

    if (!document.querySelector('link[data-et-fontawesome-preconnect]')) {
        const preconnect = document.createElement("link");
        preconnect.rel = "preconnect";
        preconnect.href = "https://cdnjs.cloudflare.com";
        preconnect.crossOrigin = "anonymous";
        preconnect.dataset.etFontawesomePreconnect = "true";
        document.head.appendChild(preconnect);
    }

    if (!document.querySelector('link[data-et-fontawesome-preload]')) {
        const preload = document.createElement("link");
        preload.rel = "preload";
        preload.as = "font";
        preload.type = "font/woff2";
        preload.crossOrigin = "anonymous";
        preload.href = fontURL;
        preload.dataset.etFontawesomePreload = "true";
        document.head.appendChild(preload);
    }

    let link = document.querySelector("link[data-et-fontawesome]");
    const cssLoaded = new Promise(resolve => {
        if (link && link.sheet) {
            resolve();
            return;
        }
        if (!link) {
            link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = cssURL;
            link.dataset.etFontawesome = "true";
            document.head.appendChild(link);
        }
        link.addEventListener("load", resolve, { once: true });
        link.addEventListener("error", resolve, { once: true });
    });

    const fontsLoaded = cssLoaded.then(() => {
        if (!document.fonts?.load) return undefined;
        return Promise.allSettled([
            document.fonts.load('900 1em "Font Awesome 5 Free"'),
            document.fonts.load('400 1em "Font Awesome 5 Free"')
        ]);
    });

    const timeout = new Promise(resolve => setTimeout(resolve, 1200));
    fontAwesomePromise = Promise.race([fontsLoaded, timeout]);
    return fontAwesomePromise;
}

    /* ==========================================
       13. KHỞI TẠO WEBSITE
    ========================================== */

    async function init() {

        // Tải Font Awesome dùng chung
        loadFontAwesome();

        // Tự động tạo vùng chứa Header + Sidebar
        navRoot = document.querySelector(".et-navigation-root");

        if (!navRoot) {
            navRoot = document.createElement("div");
            navRoot.className = "et-navigation-root";
            document.body.prepend(navRoot);
        }

        // Lấy vùng nội dung chính
        mainContent = document.querySelector("#main-content");

        if (!navRoot || !mainContent) {
            console.error(
                "Thiếu .et-navigation-root hoặc #main-content"
            );
            return;
        }

        // Chuẩn hóa tài nguyên ban đầu
        fixContentPaths(mainContent, location.href);

        registerInitialAssets();

        try {
            // KIỂM TRA TRẠNG THÁI ĐĂNG NHẬP

            await initializeAuth();

            // =====================================
            // HEADER + SIDEBAR CHỈ TẢI MỘT LẦN
            // =====================================

            await loadNavigation();

            updateActiveMenu();
            updateBreadcrumb();

            // Bắt click các link nội bộ
            document.addEventListener(
                "click",
                handleLinkClick
            );
            
            document.addEventListener("click", event => {
                if (!(event.target instanceof Element)) return;

                const button = event.target.closest(
                    "#main-content .filter-btn[data-filter]"
                );

                if (!button) return;

                event.preventDefault();

                const category = button.dataset.filter;

                const url = new URL(location.href);

                if (category === "all") {
                    url.searchParams.delete("category");
                } else {
                    url.searchParams.set("category", category);
                }

                if (url.href !== location.href) {
                    history.pushState(
                        { edutrack: true },
                        "",
                        url.href
                    );
                }

                syncCourseFilter();
                updateActiveMenu();
                updateBreadcrumb();
            });

            // Nút Back / Forward
            window.addEventListener(
                "popstate",
                () => navigate(location.href, false)
            );

            // API điều hướng cho các JS khác
            window.EduTrackRouter = {
                navigate,
                rootURL: ROOT.href
            };

            // Sự kiện cho trang đầu tiên
            document.dispatchEvent(
                new CustomEvent("edutrack:page-loaded", {
                    detail: {
                        ...getCurrentPage(),
                        url: location.href
                    }
                })
            );

            syncCourseFilter();

        } catch (error) {
            console.error(
                "Lỗi khởi tạo EduTrack:",
                error
            );
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            init,
            { once: true }
        );
    } else {
        init();
    }
})();
