
"use strict";

/* =====================================================
   EDUTRACK - PROGRESS & PROGRESS DETAIL

   - Dashboard tiến độ 3 giai đoạn
   - Click giai đoạn để xem nhiệm vụ
   - Click tên nhiệm vụ để xem tài liệu
   - Chỉ click checkbox mới đổi trạng thái
   - Xem kiến thức, ví dụ và bài thực hành
   - Xem gợi ý đáp án
   - Lưu tiến độ lộ trình trong backend theo tài khoản
   - Hỗ trợ lộ trình từ trang Tư vấn
   ===================================================== */

let progressActiveRoute = ""; /* để tránh render lại khi chuyển tab trong cùng 1 trang */
let progressInitSerial = 0; /* Phân biệt lần khởi tạo, tránh kết quả request cũ ghi đè giao diện mới */
let progressLearningAttempts = new Map(); /* Lưu số lần học tập của từng nhiệm vụ, key = taskId, value = attemptCount */

async function initProgressPage() {

    const main = document.querySelector(
        "[data-progress-page]"
    );

    if (!main) { progressActiveRoute = ""; return; }
    const routeKey = `${location.pathname}?${location.search}`;
    if (progressActiveRoute === routeKey) return;
    progressActiveRoute = routeKey;
    const initSerial = ++progressInitSerial;

    const PAGE = main.dataset.progressPage;

    const params = new URLSearchParams(
        window.location.search
    );

    const viewMode = params.get("view");
    let syncedMemory = null; /* lưu dữ liệu lộ trình đồng bộ từ trang Tư vấn */

    async function renderMentorProposalNotice() {
        if (PAGE !== "dashboard" ) return;

        try {
            const response = await fetch("/api/advising/roadmaps", {
                credentials: "same-origin",
                cache: "no-store"
            });
            if (!response.ok) return;

            const payload = await response.json();
            if (initSerial !== progressInitSerial || !main.isConnected) return;
            const proposals = Array.isArray(payload.roadmaps)
                ? payload.roadmaps.filter(item => item.status === "offered")
                : [];
            proposals.sort((a, b) =>
                Date.parse(b.createdAt || "") - Date.parse(a.createdAt || "")
            );
            const proposal = proposals[0];
            if (!proposal) return;

            const container = document.createElement("section");
            container.className = "ep-mentor-proposal";
            container.setAttribute("role", "status");
            container.setAttribute("aria-live", "polite");

            const copy = document.createElement("div");
            const title = document.createElement("h2");
            title.textContent = "Mentor đã gửi đề xuất V2 cần bạn phản hồi";
            copy.appendChild(title);

            const description = document.createElement("p");
            description.textContent =
                "Mở đề xuất để xem lộ trình mới và chấp nhận hoặc từ chối. " +
                "Lộ trình hiện tại vẫn được giữ cho đến khi bạn chọn.";
            copy.appendChild(description);

            if (proposal.mentorNote) {
                const note = document.createElement("p");
                note.className = "ep-mentor-proposal-note";
                note.textContent = `Lời nhắn của mentor: ${proposal.mentorNote}`;
                copy.appendChild(note);
            }

            const link = document.createElement("a");
            link.className = "ep-button ep-button-primary";
            link.href = "advising-contact.html";
            link.textContent = "Xem và phản hồi đề xuất →";

            container.append(copy, link);
            main.querySelectorAll(".ep-mentor-proposal").forEach(el => el.remove());
            const heading = main.querySelector(".ep-page-heading");
            if (heading) heading.insertAdjacentElement("afterend", container); /*đưa tb mentor lên ngay dưới tiêu đề trang*/
        } catch (_) {
            // Progress should remain usable if the advising endpoint is unavailable.
        }
    }

    /* =====================================================
       4. HÀM DOM VÀ LOCAL STORAGE
       ===================================================== */

    function byId(id) {
        return document.getElementById(id);
    }

    function createElement(tag, className, content) {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (content !== undefined) {
            element.textContent = String(content);
        }

        return element;
    }

        function writeSyncedProgress(value) {
        if (!value?.roadmapId) return false;

        syncedMemory = {
            ...value,
            goalAssessment: value.goalAssessment ||
                syncedMemory?.goalAssessment ||
                null
        };
        fetch("/api/progress/roadmap", {
            method: "PUT", credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ roadmapId: value.roadmapId, progress: value })
        }).then(response => {
            if (!response.ok) throw new Error("Không lưu được tiến độ trên máy chủ.");
        }).catch(() => {
            const status = byId("ep-live-status");
            if (status) status.textContent = "Không lưu được tiến độ lên máy chủ. Hãy thử lại.";
        });
        return true;
    }

    function isValidTask(task) {
        return Boolean(
            task &&
            typeof task.id === "string" &&
            typeof task.text === "string"
        );
    }

    /* =====================================================
       5. ĐỌC LỘ TRÌNH TỪ TRANG TƯ VẤN
       ===================================================== */

    function readSyncedRoadmap() {
        /*const saved = readStorage(SYNC_KEY);*/
        const saved = syncedMemory;
        if (
            !saved ||
            ![1, 2].includes(saved.version) ||
            !Array.isArray(saved.weeks) ||
            saved.weeks.length === 0
        ) {
            return null;
        }

        const stages = saved.weeks.map((week, index) => ({
            id: String(index + 1),

            title: String(
                week.subtitle ||
                week.title ||
                `Tuần ${index + 1}`
            ),

            subtitle: String(
                week.title ||
                `Tuần ${index + 1}`
            ),

            description: week.duration
                ? `Thời gian dự kiến: ${week.duration}`
                : "Hoàn thành các nhiệm vụ theo kế hoạch.",

            tasks: Array.isArray(week.tasks)
                ? week.tasks
                    .filter(isValidTask)
                    .map(task => ({
                        id: task.id,
                        text: task.text,
                        done: task.done === true,
                        courseCode: String(task.courseCode || ""),
                        topicName: String(task.topicName || ""),
                        resources: Array.isArray(task.resources) ? task.resources.filter(resource =>
                            resource && typeof resource.title === "string" &&
                            typeof resource.url === "string" &&
                            (/^https?:\/\//i.test(resource.url) || /^\/assets\/(?:mentor-materials\/[0-9a-f-]{36}\.(?:pdf|mp4|webm)|materials\/[A-Za-z0-9_-]+\.pdf|videos\/[A-Za-z0-9_-]+\.mp4)$/i.test(resource.url))
                        ).map(resource => ({ title: resource.title, kind: resource.kind, url: resource.url })) : []
                    }))
                : []
        }));

        if (
            !stages.some(stage => stage.tasks.length > 0)
        ) {
            return null;
        }

        return {
            roadmapId: saved.roadmapId,
            goalAssessment: saved.goalAssessment && typeof saved.goalAssessment === "object" ? saved.goalAssessment : null,
            title: String(
                saved.title || "Lộ trình từ trang Tư vấn"
            ),
            completedHistory: Array.isArray(saved.completedHistory) ? saved.completedHistory : [],
            stages
        };
    }

    function getProgressData() {
        if (viewMode === "empty") {
            return null;
        }

        return readSyncedRoadmap();
    }

    /* =====================================================
       6. TÍNH TOÁN TIẾN ĐỘ
       ===================================================== */

    function getStageStats(stage) {
        const total = stage.tasks.length;

        const completed = stage.tasks.filter(
            task => task.done
        ).length;

        return {
            total,
            completed,
            remaining: total - completed,
            percentage: total
                ? Math.round(completed / total * 100)
                : 0
        };
    }

    function getOverallStats(data) {
        const allTasks = data.stages.flatMap(
            stage => stage.tasks
        );

        const total = allTasks.length;

        const completed = allTasks.filter(
            task => task.done
        ).length;

        const completedStages = data.stages.filter(
            stage => {
                const stats = getStageStats(stage);

                return (
                    stats.total > 0 &&
                    stats.completed === stats.total
                );
            }
        ).length;

        return {
            total,
            completed,
            remaining: total - completed,
            percentage: total
                ? Math.round(completed / total * 100)
                : 0,
            completedStages
        };
    }

    function getStageStatus(stage) {
        const stats = getStageStats(stage);

        if (
            stats.total > 0 &&
            stats.completed === stats.total
        ) {
            return {
                label: "Hoàn thành",
                cssClass: "is-complete"
            };
        }

        if (stats.completed > 0) {
            return {
                label: "Đang học",
                cssClass: "is-active"
            };
        }

        return {
            label: "Chưa bắt đầu",
            cssClass: ""
        };
    }

    function getNextTask(data) {
        for (const stage of data.stages) {
            const task = stage.tasks.find(
                item => !item.done
            );

            if (task) {
                return { stage, task };
            }
        }

        return null;
    }

    /* =====================================================
       7. LƯU TIẾN ĐỘ
       CHỈ ĐƯỢC GỌI KHI CHECKBOX THAY ĐỔI
       ===================================================== */

    function saveTaskState(stageId, taskId, done) {

        const original = syncedMemory;
            if (
                !original ||
                !Array.isArray(original.weeks)
            ) {
                return false;
            }

            const weekIndex = Number(stageId) - 1;

            const week = original.weeks[weekIndex];

            if (
                !Number.isInteger(weekIndex) ||
                !week ||
                !Array.isArray(week.tasks)
            ) {
                return false;
            }

            const task = week.tasks.find(
                item => item.id === taskId
            );

            if (!task) return false;

            task.done = done;

            return writeSyncedProgress(original);
            
        }

    /* =====================================================
       8. THANH TIẾN ĐỘ VÀ NHÃN TRẠNG THÁI
       ===================================================== */

    function createProgressBar(percentage, label) {
        const track = createElement(
            "div",
            "ep-progress-track"
        );

        track.setAttribute("role", "progressbar");
        track.setAttribute("aria-label", label);
        track.setAttribute("aria-valuemin", "0");
        track.setAttribute("aria-valuemax", "100");
        track.setAttribute(
            "aria-valuenow",
            String(percentage)
        );

        const fill = createElement("span");
        fill.style.width = `${percentage}%`;

        track.appendChild(fill);

        return track;
    }

    function createStatusBadge(stage) {
        const status = getStageStatus(stage);

        return createElement(
            "span",
            `ep-status-badge ${status.cssClass}`,
            status.label
        );
    }

    function detailUrl(stageId, taskId = null) {
        const url = new URL(
            "progress-detail.html",
            window.location.href
        );

        url.searchParams.set("phase", stageId);

        if (taskId !== null) {
            url.searchParams.set("task", taskId);
        }

        return url.href;
    }

    /* =====================================================
       9. TẠO PANEL TÀI LIỆU CHO NHIỆM VỤ
       ===================================================== */

    let activeLearningKey = null; /* để theo dõi khóa học đang được học */
    let initializedLearningFromUrl = false; 

    function getTaskKey(stageId, taskId) {
        return `${stageId}::${taskId}`;
    } /*nhận dạng khóa học duy nhất từ stageId và taskId*/
    /*
     * Tạo phần tài liệu học tập cho nhiệm vụ.
     * task: đối tượng nhiệm vụ
     * lesson: đối tượng tài liệu (có thể null nếu không tìm thấy)
     */
    function createTaskResourceSection(task, lesson) {
        const resources = Array.isArray(task.resources) ? task.resources : [];
        const resourceSection = createElement("section", "ep-topic-resources");
        resourceSection.appendChild(createElement("h4", "ep-learning-section-title", "Tài liệu cho chủ đề này"));
        if (resources.length) {
            const resourceList = createElement("ul", "ep-topic-resource-list");
            resources.forEach(resource => {
                const item = createElement("li", "ep-topic-resource");
                item.appendChild(createElement("strong", "", resource.title));
                if (resource.kind === "video" && /\.(mp4|webm)(?:$|\?)/i.test(resource.url)) {
                    const video = document.createElement("video");
                    video.controls = true; video.preload = "metadata"; video.src = resource.url;
                    video.setAttribute("aria-label", resource.title);
                    item.appendChild(video);
                } else if (resource.kind === "pdf" && /\.pdf(?:$|\?)/i.test(resource.url)) {
                    const preview = createElement("details", "ep-topic-pdf-preview");
                    const summary = createElement("summary", "", `Xem PDF · ${resource.title}`);
                    const frame = document.createElement("iframe"); frame.src = resource.url; frame.title = resource.title; frame.loading = "lazy";
                    const link = createElement("a", "ep-topic-resource-link", "Mở PDF ở tab mới ↗");
                    link.href = resource.url; link.target = "_blank"; link.rel = "noopener noreferrer";
                    preview.append(summary, frame, link); item.appendChild(preview);
                } else {
                    const link = createElement("a", "ep-topic-resource-link", `Mở tài liệu · ${resource.title} ↗`);
                    link.href = resource.url; link.target = "_blank"; link.rel = "noopener noreferrer";
                    item.appendChild(link);
                }
                resourceList.appendChild(item);
            });
            resourceSection.appendChild(resourceList);
        } else {
            resourceSection.appendChild(createElement("p", "ep-resource-empty", `Chưa có tệp gắn với “${task.topicName || lesson.title}”.`));
        }
        return resourceSection;
    }
/*kết hợp tài liệu và bài kiểm tra */
    function createLearningPanel(task, panelId, expanded) {
        const panel = createElement("section", "ep-learning-panel");
        panel.id = panelId;
        panel.hidden = !expanded;

        const heading = createElement("div", "ep-learning-heading");
        heading.appendChild(
            createElement("span", "ep-learning-icon", "📖")
        );

        const topicTitle = task.topicName ||
            (task.courseCode
                ? `${task.courseCode} · ${task.text}`
                : task.text);

        heading.appendChild(
            createElement("h3", "", topicTitle)
        );
        panel.appendChild(heading);

        // Trang Tiến độ chỉ sử dụng tài liệu thực tế được Backend gắn vào nhiệm vụ.
        panel.appendChild(createTaskResourceSection(task));

        if (task.courseCode && task.topicName) {
            const checkSection = createElement("section", "ep-learning-check");
            checkSection.appendChild(
                createElement(
                    "h4",
                    "ep-learning-section-title",
                    "Bài tự kiểm tra sau khi học"
                )
            );
            checkSection.appendChild(
                createElement(
                    "p",
                    "ep-learning-check-intro",
                    "Xem video/PDF trước, sau đó làm 5 câu trắc nghiệm. " +
                    "Đáp án được chấm ở máy chủ; dưới 70% sẽ tạo cảnh báo " +
                    "để mentor xem xét."
                )
            );

            const priorAttempt = progressLearningAttempts.get(String(task.id)); /* lưu trữ kết quả làm bài trước đó, nếu có */

            if (priorAttempt) {
                const score = createElement(
                    "div",
                    `ep-learning-check-score ${priorAttempt.score < 70 ? "is-low" : "is-good"}`,
                    `Kết quả gần nhất: ${priorAttempt.correctCount}/${priorAttempt.totalCount} câu đúng · ${priorAttempt.score}%`
                );
                checkSection.appendChild(score);

                if (priorAttempt.mentorAlert || priorAttempt.alertStatus === "pending") {
                    checkSection.appendChild(
                        createElement(
                            "p",
                            "ep-learning-check-alert",
                            "Điểm dưới ngưỡng. Cảnh báo đã được gửi vào hàng đợi mentor để xem xét nhiệm vụ/lộ trình."
                        )
                    );
                }

                (priorAttempt.review || []).forEach((item, index) => {
                    const detail = createElement(
                        "details",
                        "ep-learning-check-review"
                    );
                    detail.appendChild(
                        createElement("summary", "", `Câu ${index + 1} · ${item.skill}`)
                    );
                    detail.appendChild(createElement("p", "", item.prompt));
                    detail.appendChild(
                        createElement(
                            "p",
                            "",
                            `Đáp án đúng: ${item.options[item.correctIndex]}`
                        )
                    );
                    detail.appendChild(
                        createElement(
                            "p",
                            "",
                            `Bạn chọn: ${item.selectedIndex == null ? "Chưa trả lời" : item.options[item.selectedIndex]}`
                        )
                    );
                    detail.appendChild(
                        createElement("p", "", `Giải thích: ${item.explanation}`)
                    );
                    checkSection.appendChild(detail);
                });
            }

            const start = createElement(
                "button",
                "ep-button ep-button-primary",
                priorAttempt
                    ? "Làm lại bài tự kiểm tra"
                    : "Bắt đầu bài tự kiểm tra"
            );
            start.type = "button";
            start.dataset.startLearningCheck = "";
            start.dataset.taskId = String(task.id);

            const status = createElement("p", "ep-learning-check-status");
            status.setAttribute("role", "status");

            const container = createElement(
                "div",
                "ep-learning-check-container"
            );

            checkSection.append(start, status, container);
            panel.appendChild(checkSection);
        }

        return panel;
    }
/*tạo form bài kiểm tra trắc nghiệm, fieldset để chứa các câu hỏi, legend để hiển thị nd câu hỏi */
    function renderLearningQuiz(container, payload) {
        const form = createElement("form", "ep-learning-check-form");
        form.dataset.learningCheckForm = ""; form.dataset.taskId = String(payload.taskId); form.dataset.quizId = payload.quizId;
        (payload.questions || []).forEach((question, index) => {
            const fieldset = document.createElement("fieldset"); fieldset.className = "ep-learning-check-question";
            fieldset.appendChild(createElement("legend", "", `Câu ${index + 1}. ${question.prompt}`));
            fieldset.appendChild(createElement("p", "ep-learning-check-skill", question.skill));
            question.options.forEach((option, optionIndex) => {
                const label = createElement("label", "ep-learning-check-option");
                const input = document.createElement("input"); input.type = "radio"; input.name = question.id; input.value = String(optionIndex); input.required = true;
                label.append(input, createElement("span", "", option)); fieldset.appendChild(label);
            });
            form.appendChild(fieldset);
        });
        const submit = createElement("button", "ep-button ep-button-primary", "Nộp bài và xem đáp án"); submit.type = "submit";
        const status = createElement("p", "ep-learning-check-status"); status.setAttribute("role", "status");
        form.append(submit, status); container.replaceChildren(form);
    }

    /* =====================================================
       7. TẠO DANH SÁCH NHIỆM VỤ

       Checkbox đứng RIÊNG.
       Không bọc cả dòng bằng thẻ <label>.

       Dashboard:
       - Click tên -> đến trang chi tiết.

       Trang chi tiết:
       - Click tên -> mở tài liệu ngay tại chỗ.
       ===================================================== */

    function createTaskList(stage, data, isDetail) {
        const list = createElement(
            "ul",
            "ep-task-list"
        );

        const stageIndex = data.stages.findIndex(
            item => item.id === stage.id
        );

        stage.tasks.forEach((task, taskIndex) => {
            const taskKey = getTaskKey(
                stage.id,
                task.id
            );

            const expanded = (
                isDetail &&
                activeLearningKey === taskKey
            );

            const item = createElement(
                "li",
                "ep-task-item"
            );

            if (task.done) {
                item.classList.add("is-done");
            }

            if (expanded) {
                item.classList.add("is-open");
            }

            const row = createElement(
                "div",
                "ep-task-row"
            );

            /* CHECKBOX ĐỘC LẬP */
            const checkbox = document.createElement(
                "input"
            );

            checkbox.type = "checkbox";
            checkbox.className = "ep-task-check";
            checkbox.checked = task.done;

            checkbox.dataset.stageId = stage.id;
            checkbox.dataset.taskId = task.id;

            checkbox.setAttribute(
                "aria-label",
                "Đánh dấu hoàn thành: " + task.text
            );

            row.appendChild(checkbox);

            /* TÊN NHIỆM VỤ */
            const action = createElement(
                isDetail ? "button" : "a",
                isDetail
                    ? "ep-task-open"
                    : "ep-task-link"
            );

            if (isDetail) {
                action.type = "button";

                action.dataset.taskKey = taskKey;

                const panelId =
                    `ep-learning-${stageIndex}-${taskIndex}`;

                action.setAttribute(
                    "aria-controls",
                    panelId
                );

                action.setAttribute(
                    "aria-expanded",
                    String(expanded)
                );

            } else {
                action.href = detailUrl(
                    stage.id,
                    task.id
                );
            }

            action.appendChild(
                createElement(
                    "span",
                    "ep-task-name",
                    task.text
                )
            );


            action.appendChild(
                createElement(
                    "span",
                    "ep-task-action",
                    isDetail
                        ? (expanded
                            ? "Thu gọn ▲"
                            : "Xem tài liệu ▾")
                        : "Học bài →"
                )
            );

            row.appendChild(action);
            item.appendChild(row);

            /* TÀI LIỆU CHỈ CÓ Ở TRANG CHI TIẾT */
            if (isDetail) {
                const panelId =
                    `ep-learning-${stageIndex}-${taskIndex}`;

                item.appendChild(
                    createLearningPanel(
                        task,
                        panelId,
                        expanded
                    )
                );
            }

            list.appendChild(item);
        });

        return list;
    }

    /* =====================================================
       8. ACCORDION GIAI ĐOẠN TRÊN DASHBOARD
       ===================================================== */

    const expandedStages = new Set();
    let accordionInitialized = false;
    let stageFilter = "all";

    function matchesStageFilter(stage) {
        const stats = getStageStats(stage);
        if (stageFilter === "pending") {
            return stats.total === 0 || stats.completed < stats.total;
        }
        if (stageFilter === "done") {
            return stats.total > 0 && stats.completed === stats.total;
        }
        return true;
    }

    function getVisibleDashboardStages(data) {
        return (data?.stages || []).filter(matchesStageFilter);
    }

    function updateStageToolbar(visibleStages) {
        main.querySelectorAll("[data-stage-filter]").forEach(btn => {
            btn.setAttribute(
                "aria-pressed",
                String(btn.dataset.stageFilter === stageFilter)
            );
        });

        const toggleAllBtn = byId("ep-toggle-all-stages");
        if (!toggleAllBtn) return;

        const hasVisible = visibleStages.length > 0;
        const allOpen = hasVisible &&
            visibleStages.every(stage => expandedStages.has(stage.id));

        toggleAllBtn.disabled = !hasVisible;
        toggleAllBtn.setAttribute("aria-expanded", String(allOpen));
        toggleAllBtn.textContent = allOpen
            ? "Thu gọn tất cả"
            : "Mở tất cả";
    }

    function createStageCard(stage, index, data) {
        const stats = getStageStats(stage);
        const status = getStageStatus(stage);

        const details = createElement(
            "details",
            "ep-stage"
        );

        details.dataset.stage = stage.id;
        details.open = expandedStages.has(stage.id);

        if (status.cssClass === "is-complete") {
            details.classList.add("is-complete");
        }

        const summary = createElement(
            "summary",
            "ep-stage-summary"
        );

        summary.appendChild(
            createElement(
                "span",
                "ep-stage-number",
                String(index + 1)
            )
        );

        const info = createElement(
            "div",
            "ep-stage-info"
        );

        info.appendChild(
            createElement(
                "h3",
                "ep-stage-title",
                `Giai đoạn ${index + 1}: ${stage.title}`
            )
        );

        info.appendChild(
            createElement(
                "p",
                "ep-stage-subtitle",
                stage.subtitle
            )
        );

        info.appendChild(
            createElement(
                "p",
                "ep-stage-counter",
                `${stats.completed}/${stats.total} nhiệm vụ`
            )
        );

        const progressRow = createElement(
            "div",
            "ep-stage-progress-row"
        );
        progressRow.appendChild(
            createProgressBar(
                stats.percentage,
                `Tiến độ giai đoạn ${index + 1}`
            )
        );
        progressRow.appendChild(
            createElement(
                "span",
                "ep-stage-percent",
                `${stats.percentage}%`
            )
        );
        info.appendChild(progressRow);

        summary.appendChild(info);

        const right = createElement(
            "div",
            "ep-stage-right"
        );

        right.appendChild(
            createStatusBadge(stage)
        );

        const chevron = createElement(
            "span",
            "ep-stage-chevron"
        );
        chevron.setAttribute("aria-hidden", "true");
        const svgNS = "http://www.w3.org/2000/svg";
        const chevronSvg = document.createElementNS(svgNS, "svg");
        chevronSvg.setAttribute("viewBox", "0 0 24 24");
        chevronSvg.setAttribute("class", "ep-stage-chevron-icon");
        const polyline = document.createElementNS(svgNS, "polyline");
        polyline.setAttribute("points", "6 9 12 15 18 9");
        chevronSvg.appendChild(polyline);
        chevron.appendChild(chevronSvg);

        right.appendChild(chevron);

        summary.appendChild(right);

        const bottom = createElement(
            "div",
            "ep-stage-bottom"
        );

        const body = createElement(
            "div",
            "ep-stage-body"
        );

        body.appendChild(
            createElement(
                "p",
                "ep-stage-description",
                stage.description
            )
        );

        body.appendChild(
            createTaskList(stage, data, false)
        );

        const actions = createElement(
            "div",
            "ep-stage-actions"
        );

        const link = createElement(
            "a",
            "ep-button ep-button-secondary",
            "Xem chi tiết đầy đủ →"
        );

        link.href = detailUrl(stage.id);

        actions.appendChild(link);
        body.appendChild(actions);
        bottom.appendChild(body);

        details.appendChild(summary);
        details.appendChild(bottom);

        details.addEventListener("toggle", () => {
            if (!details.isConnected) return;

            if (details.open) {
                expandedStages.add(stage.id);
            } else {
                expandedStages.delete(stage.id);
            }

            updateStageToolbar(
                getVisibleDashboardStages(getProgressData())
            );
        });

        return details;
    }

    /* =====================================================
       9. HIỂN THỊ DASHBOARD
       ===================================================== */

    function renderDashboard() {

        const empty = byId("progress-empty");
        const dashboard = byId("progress-dashboard");

        if (!empty || !dashboard) return;

        const data = getProgressData();
        const sourceBadge = byId("ep-data-source");

        if (!data) {
            main.classList.add("ep-is-empty");
            empty.hidden = false;
            dashboard.hidden = true;

            if (sourceBadge) {
                sourceBadge.hidden = true;
                sourceBadge.textContent = "";
            }

            return;
        }

        main.classList.remove("ep-is-empty");
        empty.hidden = true;
        dashboard.hidden = false;
        if (sourceBadge) {
            sourceBadge.hidden = false;
        }

        renderGoalAssessmentNotice(data);

        const stats = getOverallStats(data);

        byId("ep-overall-percent").textContent =
            `${stats.percentage}%`;

        byId("ep-overall-caption").textContent =
            `${stats.completed}/${stats.total} nhiệm vụ`;

        byId("ep-completed-count").textContent =
            String(stats.completed);

        byId("ep-remaining-caption").textContent =
            `${stats.remaining} nhiệm vụ còn lại`;

        byId("ep-phase-count").textContent =
            String(data.stages.length);

        byId("ep-phase-caption").textContent =
            `${stats.completedStages} giai đoạn đã hoàn thành`;

        byId("ep-overall-bar").style.width =
            `${stats.percentage}%`;

        byId("ep-overall-progress").setAttribute(
            "aria-valuenow",
            String(stats.percentage)
        );

        byId("ep-roadmap-count").textContent =
            `${data.stages.length} giai đoạn`;

        if (sourceBadge) {
            sourceBadge.textContent = "Lộ trình từ Tư vấn";
        }

        byId("ep-goal-title").textContent = "Hoàn thành lộ trình";

        byId("ep-goal-description").textContent =
            "Hoàn thành các nhiệm vụ đã thêm từ trang Tư vấn.";

        byId("ep-goal-status").textContent =
            stats.percentage === 100
                ? "Đã hoàn thành"
                : "Đang theo đuổi";

        const next = getNextTask(data);
        const nextLink = byId("ep-next-link");

        if (next) {
            byId("ep-next-task").textContent =
                next.task.text;

            byId("ep-next-phase").textContent =
                `${next.stage.subtitle} · ${next.stage.title}`;

            nextLink.href = detailUrl(
                next.stage.id,
                next.task.id
            );

            nextLink.textContent =
                "Học nhiệm vụ này →";

        } else {
            byId("ep-next-task").textContent =
                "Bạn đã hoàn thành toàn bộ nhiệm vụ!";

            byId("ep-next-phase").textContent =
                "Bạn có thể đánh giá lại năng lực " +
                "ở trang Tư vấn.";

            nextLink.href =
                "advising-contact.html?state=3";

            nextLink.textContent =
                "Mở trang Tư vấn →";
        }

        if (!accordionInitialized) {
            const defaultStage = next
                ? next.stage
                : data.stages[0];

            if (defaultStage) {
                expandedStages.add(defaultStage.id);
            }

            accordionInitialized = true;
        }

        const stageList = byId("ep-stage-list");
        stageList.replaceChildren();

        const visibleStages = [];
        data.stages.forEach((stage, index) => {
            if (!matchesStageFilter(stage)) return;
            visibleStages.push(stage);
            stageList.appendChild(
                createStageCard(stage, index, data)
            );
        });

        if (visibleStages.length === 0) {
            stageList.appendChild(
                createElement(
                    "p",
                    "ep-panel ep-stage-empty-filter",
                    "Chưa có giai đoạn nào phù hợp với bộ lọc này."
                )
            );
        }

        updateStageToolbar(visibleStages);

        let historySection = byId("ep-completed-history");
        if (!historySection) {
            historySection = createElement("section", "ep-panel ep-completed-history");
            historySection.id = "ep-completed-history";
            historySection.appendChild(createElement("h2", "", "Đã hoàn thành ở lộ trình trước"));
            historySection.appendChild(createElement("p", "ep-history-intro", "Các mục dưới đây được giữ để xem lại và không được tính là nhiệm vụ cần làm lại."));
            historySection.appendChild(createElement("div", "ep-history-list"));
            dashboard.insertAdjacentElement("afterend", historySection);
        }
        const historyItems = Array.isArray(data.completedHistory) ? data.completedHistory : [];
        historySection.hidden = historyItems.length === 0;
        const historyList = historySection.querySelector(".ep-history-list");
        historyList.replaceChildren();
        historyItems.forEach(stage => {
            const item = createElement("article", "ep-history-stage");
            const head = createElement("div", "ep-history-stage-head");
            head.append(createElement("strong", "", stage.title || "Giai đoạn trước"), createElement("span", "", stage.fullyCompleted ? "Đã hoàn thành" : "Đã làm một phần"));
            item.appendChild(head);
            const list = createElement("ul");
            (stage.tasks || []).forEach(task => list.appendChild(createElement("li", "", `${task.courseCode ? `${task.courseCode} · ` : ""}${task.text || task.topicName || "Nhiệm vụ đã hoàn thành"}`)));
            item.appendChild(list); historyList.appendChild(item);
        });
    }

    /* =====================================================
       10. HIỂN THỊ TRANG CHI TIẾT
       ===================================================== */

    function renderDetail() {
        const root = byId("ep-detail-content");
        if (!root) return;

        const data = getProgressData();

        renderGoalAssessmentNotice(data);

        root.replaceChildren();

        if (!data) {
            main.classList.add("ep-is-empty");
            const empty = createElement(
                "section",
                "ep-panel ep-empty-content"
            );

            empty.appendChild(
                createElement(
                    "h2",
                    "",
                    "Bạn chưa có lộ trình học tập"
                )
            );

            empty.appendChild(
                createElement(
                    "p",
                    "",
                    "Hãy tạo lộ trình học tập cá nhân hóa ở trang Tư vấn hoặc tính trước mục tiêu ở trang Dự phóng GPA."
                )
            );

            const actions = createElement("div", "ep-empty-actions");
            const link = createElement(
                "a",
                "ep-button ep-button-primary",
                "Tạo lộ trình cá nhân hóa →"
            );
            link.href = "advising-contact.html";

            const projectionLink = createElement(
                "a",
                "ep-button ep-button-secondary",
                "Tính Dự phóng GPA trước"
            );
            projectionLink.href = "gpa-projection.html";

            actions.append(link, projectionLink);
            empty.appendChild(actions);
            root.appendChild(empty);

            return;
        }

        main.classList.remove("ep-is-empty");

        const requestedPhase = params.get("phase");

        let stageIndex = data.stages.findIndex(
            stage => stage.id === requestedPhase
        );

        if (stageIndex < 0) {
            const next = getNextTask(data);

            stageIndex = next
                ? data.stages.findIndex(
                    stage => stage.id === next.stage.id
                )
                : 0;
        }

        const stage = data.stages[stageIndex];

        if (!stage) return;

        // Nếu điều hướng từ dashboard kèm task,

        // tự mở đúng tài liệu nhiệm vụ đó.
        if (!initializedLearningFromUrl) {
            const requestedTask = params.get("task");

            const matchedTask = stage.tasks.find(
                task => task.id === requestedTask
            );

            if (matchedTask) {
                activeLearningKey = getTaskKey(
                    stage.id,
                    matchedTask.id
                );
            }

            initializedLearningFromUrl = true;
        }

        const stats = getStageStats(stage);

        const layout = createElement(
            "div",
            "ep-detail-layout"
        );

        /* CỘT TRÁI */
        const content = createElement(
            "section",
            "ep-panel ep-detail-main"
        );

        const heading = createElement(
            "div",
            "ep-detail-heading"
        );

        heading.appendChild(
            createElement(
                "span",
                "ep-stage-number",
                String(stageIndex + 1)
            )
        );

        const headingText = createElement("div");

        headingText.appendChild(
            createElement(
                "h1",
                "",
                `Giai đoạn ${stageIndex + 1}: ${stage.title}`
            )
        );

        headingText.appendChild(
            createElement(
                "p",
                "ep-detail-subtitle",
                stage.subtitle
            )
        );

        heading.appendChild(headingText);
        content.appendChild(heading);

        content.appendChild(
            createElement(
                "p",
                "ep-detail-description",
                stage.description
            )
        );

        const progressInfo = createElement(
            "div",
            "ep-detail-progress-info"
        );

        progressInfo.appendChild(
            createElement(
                "span",
                "",
                "Tiến độ giai đoạn"
            )
        );

        progressInfo.appendChild(
            createElement(
                "strong",
                "",
                `${stats.percentage}%`
            )
        );

        content.appendChild(progressInfo);

        content.appendChild(
            createProgressBar(
                stats.percentage,
                "Tiến độ của giai đoạn đang xem"
            )
        );

        content.appendChild(
            createElement(
                "h2",
                "ep-detail-task-heading",
                "Danh sách nhiệm vụ và tài liệu"
            )
        );

        content.appendChild(
            createElement(
                "p",
                "ep-detail-description",
                "Bấm vào tên nhiệm vụ để mở tài liệu. " +
                "Chỉ tích vào ô vuông để cập nhật hoàn thành."
            )
        );

        content.appendChild(
            createTaskList(stage, data, true)
        );

        /* NÚT CHUYỂN GIAI ĐOẠN */
        const navigation = createElement(
            "nav",
            "ep-detail-navigation"
        );

        navigation.setAttribute(
            "aria-label",
            "Chuyển giai đoạn"
        );

        if (stageIndex > 0) {
            const previous = createElement(
                "a",
                "ep-button ep-button-secondary",
                "← Giai đoạn trước"
            );

            previous.href = detailUrl(
                data.stages[stageIndex - 1].id
            );

            navigation.appendChild(previous);
        }

        if (stageIndex < data.stages.length - 1) {
            const next = createElement(
                "a",
                "ep-button ep-button-primary",
                "Giai đoạn tiếp →"
            );

            next.href = detailUrl(
                data.stages[stageIndex + 1].id
            );

            navigation.appendChild(next);
        }

        content.appendChild(navigation);

        /* CỘT PHẢI */
        const aside = createElement(
            "aside",
            "ep-detail-aside"
        );

        const summary = createElement(
            "section",
            "ep-panel"
        );

        summary.appendChild(
            createElement(
                "h2",
                "ep-detail-task-heading",
                "Tổng quan giai đoạn"
            )
        );

        summary.appendChild(
            createElement(
                "strong",
                "ep-detail-big-number",
                `${stats.percentage}%`
            )
        );

        summary.appendChild(
            createElement(
                "p",
                "ep-side-description",
                `${stats.completed}/${stats.total} nhiệm vụ ` +
                "đã hoàn thành"
            )
        );

        summary.appendChild(
            createStatusBadge(stage)
        );

        const remaining = createElement(
            "section",
            "ep-panel"
        );

        remaining.appendChild(
            createElement(
                "h2",
                "ep-detail-task-heading",
                "Nhiệm vụ còn lại"
            )
        );

        remaining.appendChild(
            createElement(
                "strong",
                "ep-detail-big-number",
                String(stats.remaining)
            )
        );

        remaining.appendChild(
            createElement(
                "p",
                "ep-side-description",
                "Tài liệu và gợi ý đáp án giúp bạn " +
                "tự học. Chỉ checkbox mới cập nhật tiến độ."
            )
        );

        aside.appendChild(summary);
        aside.appendChild(remaining);

        layout.appendChild(content);
        layout.appendChild(aside);

        root.appendChild(layout);
    }

    function renderGoalAssessmentNotice(data) {
        const notice = byId("ep-goal-assessment");
        if (!notice) return;
        const assessment = data?.goalAssessment || null;
        if (!assessment) { notice.hidden = true; notice.replaceChildren(); return; }
        const headings = {

            on_track: "Mentor đánh giá: đang đi đúng hướng",
            at_risk: "Cảnh báo từ Mentor: mục tiêu GPA có rủi ro",
            unlikely: "Cảnh báo từ Mentor: khả năng đạt GPA mục tiêu hiện thấp"
        };
        const actions = {
            adjust_future: "Hướng xử lý: giữ mục tiêu hiện tại và điều chỉnh các nhiệm vụ chưa hoàn thành ở giai đoạn sau.",
            lower_target: `Hướng xử lý: Mentor đề xuất mục tiêu GPA ${Number(assessment.proposedTargetGpa).toFixed(2)}/4. Mục tiêu chỉ đổi sau khi bạn chấp nhận V2.`
        };
        notice.replaceChildren();
        const title = document.createElement("h2");
        title.textContent = headings[assessment.feasibility] || "Đánh giá khả năng đạt mục tiêu";
        const rationale = document.createElement("p");
        rationale.textContent = assessment.rationale || "Mentor đã cập nhật đánh giá khả năng đạt mục tiêu.";
        const action = document.createElement("p");
        action.textContent = actions[assessment.recommendation] || "Xem đề xuất V2 trong Tiến độ để biết nội dung điều chỉnh.";
        const dismiss = document.createElement("button");
        dismiss.type = "button";
        dismiss.className = "ep-goal-assessment-dismiss";
        dismiss.setAttribute("aria-label", "Ẩn cảnh báo này");
        dismiss.title = "Ẩn cảnh báo";
        dismiss.textContent = "×";
        dismiss.addEventListener("click", async () => {
            if (!assessment.roadmapId) return;
            dismiss.disabled = true;
            try {
                const response = await fetch(`/api/progress/roadmap/${encodeURIComponent(assessment.roadmapId)}/goal-assessment/dismiss`, {
                    method: "POST", credentials: "same-origin", cache: "no-store"
                });
                const payload = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(payload.message || "Không thể ẩn cảnh báo.");
                notice.hidden = true;
                notice.replaceChildren();
                if (syncedMemory) syncedMemory.goalAssessment = null;
            } catch (error) {
                dismiss.disabled = false;
                const status = byId("ep-live-status");
                if (status) status.textContent = error.message;
            }
        });
        notice.append(dismiss, title, rationale, action);
        notice.hidden = false;
    }

    /* =====================================================
       11. CLICK VÀO TÊN NHIỆM VỤ
       CHỈ MỞ / ĐÓNG TÀI LIỆU
       KHÔNG THAY ĐỔI CHECKBOX
       ===================================================== */

    main.addEventListener("click", async event => {
        const target = event.target;

        if (!(target instanceof Element)) {
            return;
        }

        const filterPill = target.closest("[data-stage-filter]");
        if (filterPill) {
            const nextFilter = filterPill.dataset.stageFilter || "all";
            if (nextFilter !== stageFilter) {
                stageFilter = nextFilter;
                renderDashboard();
            }
            return;
        }

        const toggleAllButton = target.closest("#ep-toggle-all-stages");
        if (toggleAllButton) {
            const visibleStages = getVisibleDashboardStages(getProgressData());
            const allOpen = visibleStages.length > 0 &&
                visibleStages.every(stage => expandedStages.has(stage.id));
            visibleStages.forEach(stage => {
                if (allOpen) {
                    expandedStages.delete(stage.id);
                } else {
                    expandedStages.add(stage.id);
                }
            });
            renderDashboard();
            return;
        }

        const startCheck = target.closest("[data-start-learning-check]");
        if (startCheck) {
            const section = startCheck.closest(".ep-learning-check");
            const status = section.querySelector(":scope > .ep-learning-check-status");
            const container = section.querySelector(".ep-learning-check-container");
            startCheck.disabled = true; status.textContent = "Đang chuẩn bị 5 câu hỏi theo môn/chủ đề…";
            try {
                const response = await fetch(`/api/progress/tasks/${encodeURIComponent(startCheck.dataset.taskId)}/check`, { credentials: "same-origin", cache: "no-store" });
                const payload = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(payload.message || `Máy chủ trả về HTTP ${response.status}.`);
                status.textContent = "Bài kiểm tra đã sẵn sàng. Chọn một đáp án cho mỗi câu.";
                renderLearningQuiz(container, payload);
            } catch (error) { status.textContent = error.message; }
            finally { startCheck.disabled = false; }
            return;
        }

        const taskButton = target.closest(
            ".ep-task-open"
        );

        if (taskButton) {
            const wasExpanded =
                taskButton.getAttribute(
                    "aria-expanded"
                ) === "true";

            // Thu gọn toàn bộ tài liệu đang mở.
            main.querySelectorAll(
                ".ep-task-open"
            ).forEach(button => {
                button.setAttribute(
                    "aria-expanded",
                    "false"
                );

                const hint = button.querySelector(
                    ".ep-task-action"
                );

                if (hint) {
                    hint.textContent =
                        "Xem tài liệu ▾";
                }
            });

            main.querySelectorAll(
                ".ep-learning-panel"
            ).forEach(panel => {
                panel.hidden = true;
            });

            main.querySelectorAll(
                ".ep-task-item"
            ).forEach(item => {
                item.classList.remove("is-open");
            });

            if (wasExpanded) {
                activeLearningKey = null;
                return;
            }

            const panelId = taskButton.getAttribute(
                "aria-controls"
            );

            const panel = byId(panelId);

            if (!panel) return;

            panel.hidden = false;

            taskButton.setAttribute(
                "aria-expanded",
                "true"
            );

            const hint = taskButton.querySelector(
                ".ep-task-action"
            );

            if (hint) {
                hint.textContent = "Thu gọn ▲";
            }

            taskButton.closest(
                ".ep-task-item"
            ).classList.add("is-open");

            activeLearningKey =
                taskButton.dataset.taskKey;

            // Không gọi saveTaskState tại đây.
            return;
        }

    }, { signal: (window.__edutrackProgressController ||= new AbortController()).signal });

    /* =====================================================
       12. CHỈ CHECKBOX MỚI CẬP NHẬT TIẾN ĐỘ
       ===================================================== */

    main.addEventListener("change", event => {
        const checkbox = event.target;

        if (
            !(checkbox instanceof HTMLInputElement) ||
            !checkbox.classList.contains(
                "ep-task-check"
            )
        ) {
            return;
        }

        const stageId = checkbox.dataset.stageId;
        const taskId = checkbox.dataset.taskId;

        const data = getProgressData();

        if (!data) return;

        const saved = saveTaskState(
            stageId,
            taskId,
            checkbox.checked
        );

        if (!saved) {
            checkbox.checked = !checkbox.checked;

            const status = byId("ep-live-status");

            if (status) {
                status.textContent =
                    "Không lưu được tiến độ. " +
                    "Hãy kiểm tra kết nối hoặc tải lại trang.";
            }

            return;
        }

        if (PAGE === "dashboard") {
            renderDashboard();
        } else {
            renderDetail();
        }

        // Giữ vị trí thao tác trên checkbox.
        const newCheckbox = Array.from(
            main.querySelectorAll(
                ".ep-task-check"
            )
        ).find(item =>
            item.dataset.stageId === stageId &&
            item.dataset.taskId === taskId
        );

        if (newCheckbox) {
            newCheckbox.focus({
                preventScroll: true
            });
        }
    }, { signal: window.__edutrackProgressController.signal });

    main.addEventListener("submit", async event => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement) || !form.matches("[data-learning-check-form]")) return;

        event.preventDefault();
        const submit = form.querySelector('button[type="submit"]');
        const status = form.querySelector(".ep-learning-check-status");
        const answers = {};
        [...form.querySelectorAll("input[type=radio]:checked")].forEach(input => { answers[input.name] = Number(input.value); });
        submit.disabled = true; status.textContent = "Đang chấm bài ở máy chủ…";
        try {
            const response = await fetch(`/api/progress/tasks/${encodeURIComponent(form.dataset.taskId)}/check`, {
                method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ quizId: form.dataset.quizId, answers })
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.message || `Máy chủ trả về HTTP ${response.status}.`);
            progressLearningAttempts.set(String(form.dataset.taskId), payload);
            if (PAGE === "detail") renderDetail();
        } catch (error) { status.textContent = `${error.message} Bài làm chưa được chấm.`; submit.disabled = false; }
    }, { signal: window.__edutrackProgressController.signal });

    /* =====================================================
       13. KHỞI TẠO
       ===================================================== */

    try {
        const response = await fetch("/api/progress/roadmap", { credentials: "same-origin" });
        if (response.ok) {
            const payload = await response.json();
            if (initSerial !== progressInitSerial || !main.isConnected) return;
            syncedMemory = payload.roadmap;
        } else if (response.status === 401) {
            const status = byId("ep-live-status");
            if (status) status.textContent = "Đăng nhập để đồng bộ tiến độ với tài khoản.";
        }
    } catch (_) {
        const status = byId("ep-live-status");
        if (status) status.textContent = "Không thể tải tiến độ từ máy chủ.";
    }

    progressLearningAttempts = new Map();
    if (syncedMemory?.roadmapId) {
        try {
            const response = await fetch("/api/progress/learning-attempts", { credentials: "same-origin", cache: "no-store" });
            if (initSerial !== progressInitSerial || !main.isConnected) return;
            if (response.ok) {
                const payload = await response.json();
                if (initSerial !== progressInitSerial || !main.isConnected) return;
                progressLearningAttempts = new Map((payload.attempts || []).map(item => [String(item.taskId), item]));
            }
        } catch (_) { progressLearningAttempts = new Map(); }
    } else {
        progressLearningAttempts = new Map();
    }

    if (initSerial !== progressInitSerial || !main.isConnected) return;

    if (PAGE === "dashboard") {
        renderDashboard();
        if (params.get("updated") === "1") {
            main.querySelectorAll(".ep-sync-success").forEach(el => el.remove());
            const message = document.createElement("div");
            message.className = "ep-sync-success";
            message.setAttribute("role", "status");
            message.textContent = "Lộ trình đã được cập nhật. Tiến độ đã giữ lại các nhiệm vụ bạn hoàn thành.";
            main.querySelector(".ep-container")?.prepend(message);
            params.delete("updated");
            const cleanUrl = `${location.pathname}${params.size ? `?${params}` : ""}${location.hash}`;
            history.replaceState(history.state, "", cleanUrl);
        }
    }

    if (PAGE === "detail") {
        renderDetail();
    }

    // Load mentor proposals in the background so existing progress UI is not delayed.
    void renderMentorProposalNotice();

}

function resetProgressRoute() {
    const controller = window.__edutrackProgressController;
    if (controller) controller.abort();
    window.__edutrackProgressController = new AbortController();
    progressActiveRoute = "";
}

document.addEventListener("DOMContentLoaded", initProgressPage, { once: true });
document.addEventListener("edutrack:page-loaded", () => {
    resetProgressRoute();
    void initProgressPage();
});
