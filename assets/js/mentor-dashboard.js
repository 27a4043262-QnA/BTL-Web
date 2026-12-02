(() => {
  "use strict";

  async function api(url, options = {}) {
    const response = await fetch(url, {
      credentials: "same-origin", cache: "no-store", ...options,
      headers: { ...(options.headers || {}), ...(options.body ? { "Content-Type": "application/json" } : {}) }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || `Máy chủ trả về HTTP ${response.status}.`);
    return body;
  }
  const el = (tag, className = "", value = "") => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== "") node.textContent = String(value);
    return node;
  };
  const formatGpa = value => {
    const number = Number(value);
    return Number.isFinite(number) ? number.toFixed(2) : "—";
  };

  function init() {
    const root = document.querySelector("[data-mentor-dashboard]");
    if (!root || root.dataset.initialized) return;
    root.dataset.initialized = "1";
    const list = root.querySelector("[data-student-list]");
    const detail = root.querySelector("[data-student-detail]");
    const feedback = root.querySelector("[data-feedback]");
    const analysis = root.querySelector("[data-analysis]");
    const v1 = root.querySelector("[data-v1]");
    const form = root.querySelector("[data-proposal-form]");
    const feasibilityForm = root.querySelector("[data-feasibility-form]");
    const suggest = root.querySelector("[data-suggest-v2]");
    const resourceForm = root.querySelector("[data-resource-form]");
    const resourceList = root.querySelector("[data-resource-list]");
    const resourceTask = root.querySelector("[name=task]");
    const topicHasCatalog = new Map();
    const learningAlertList = root.querySelector("[data-learning-alert-list]");
    const proposedTargetLabel = feasibilityForm.querySelector("[data-proposed-target-label]");
    let selected = null;

    function message(text, error = false) {
      feedback.textContent = text;
      feedback.classList.toggle("is-error", error);
    }

    function renderAnalysis(payload) {
      analysis.replaceChildren();
      const forecast = payload.forecast;
      if (forecast) {
        const stats = el("div", "et-mentor-stats");
        [["GPA hiện tại", `${formatGpa(forecast.currentGPA)}/4`], ["Mục tiêu", `${formatGpa(forecast.targetGPA)}/4`], ["Dự phóng", `${formatGpa(forecast.forecastGPA)}/4`]]
          .forEach(([label, value]) => { const card = el("div", "et-mentor-stat"); card.append(el("span", "", label), el("strong", "", value)); stats.append(card); });
        analysis.append(stats);
      }
      const results = Object.values(payload.analysis || {});
      if (!results.length) analysis.append(el("p", "et-mentor-muted", "Chưa có bài kiểm tra đã nộp."));
      results.forEach(result => {
        const course = el("article", "et-mentor-course");
        const score = Math.round(result.earned / result.possible * 100);
        const head = el("div", "et-mentor-course-head");
        head.append(el("h3", "", result.course.name), el("strong", "et-mentor-score", `${score}%`));
        const credits = Number(result.course.credits);
        const creditText = Number.isFinite(credits) && credits > 0 ? ` · ${credits} tín chỉ` : "";
        course.append(head, el("p", "et-mentor-muted", `${result.correctCount}/${result.course.questions.length} câu đúng${creditText}`));
        result.topics.forEach(topic => {
          const row = el("div", "et-mentor-topic");
          const label = el("div", "et-mentor-topic-label");
          label.append(el("span", "", topic.name), el("strong", "", `${topic.percentage}%`));
          const bar = el("div", "et-mentor-bar"); const fill = el("span"); fill.style.width = `${topic.percentage}%`; bar.append(fill);
          row.append(label, bar, el("small", "", `${topic.earned}/${topic.possible} điểm trọng số`));
          course.append(row);
        });
        analysis.append(course);
      });
    }

    function renderV1(roadmap) {
      v1.replaceChildren();
      const weeks = roadmap?.weeks || [];
      const tasks = weeks.flatMap(week => week.tasks || []);
      const completed = tasks.filter(task => task.done === true).length;
      const completedWeeks = weeks.filter(week => (week.tasks || []).length > 0
        && week.tasks.every(task => task.done === true)).length;
      const percentage = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
      const summary = el("div", "et-mentor-progress-summary");
      const summaryHead = el("div", "et-mentor-progress-summary-head");
      summaryHead.append(
        el("strong", "", "Tiến độ thực hiện lộ trình"),
        el("span", "", `${completed}/${tasks.length} nhiệm vụ · ${completedWeeks}/${weeks.length} giai đoạn · ${percentage}%`)
      );
      const progress = el("div", "et-mentor-progress-track");
      const fill = el("span"); fill.style.width = `${percentage}%`; progress.append(fill);
      summary.append(summaryHead, progress);
      v1.append(summary);
      weeks.forEach(week => {
        const weekTasks = week.tasks || [];
        const weekDone = weekTasks.filter(task => task.done === true).length;
        const section = el("details", "et-mentor-week");
        const summary = el("summary", "", `${week.title} · ${week.subtitle || ""} · ${weekDone}/${weekTasks.length} hoàn thành`);
        const body = el("div", "et-mentor-week-body");
        body.append(el("p", "", week.checkpoint || "Mốc đánh giá cuối tuần."));
        weekTasks.forEach(task => {
          const item = el("article", `et-mentor-task${task.done === true ? " is-complete" : ""}`);
          const title = el("div", "et-mentor-task-title");
          title.append(el("strong", "", `${task.day ? `${task.day} · ` : ""}${task.title} · ${task.duration} phút`));
          title.append(el("span", task.done === true ? "et-mentor-task-status is-complete" : "et-mentor-task-status",
            task.done === true ? "Đã hoàn thành" : "Chưa hoàn thành"));
          item.append(title);
          item.append(el("p", "", task.detail || ""));
          if (task.resource) item.append(el("small", "", `Tài liệu: ${task.resource}`));
          body.append(item);
        });
        section.append(summary, body); v1.append(section);
      });
    }

    async function loadResources() {
      if (!selected) return;
      try {
        const payload = await api(`/api/mentor/students/${encodeURIComponent(selected.studentId)}/resources`);
        resourceList.replaceChildren();
        if (!payload.resources?.length) resourceList.append(el("p", "et-mentor-muted", "Chưa có tài liệu mentor bổ sung cho các chủ đề này."));
        payload.resources?.forEach(resource => {
          const row = el("div", "et-mentor-resource-row");
          const info = el("div");
          const target = resource.stageTitle && resource.taskTitle
            ? `${resource.stageTitle} · ${resource.taskTitle}`
            : `${resource.courseCode} · ${resource.topicName} · tài liệu cũ theo chủ đề`;
          info.append(el("strong", "", resource.title), el("span", "", `${target} · ${resource.kind.toUpperCase()}`));
          const link = el("a", "", "Mở ↗"); link.href = resource.url; link.target = "_blank"; link.rel = "noopener noreferrer";
          const remove = el("button", "et-mentor-remove", "Gỡ"); remove.type = "button";
          remove.addEventListener("click", async () => {
            if (!window.confirm(`Gỡ tài liệu “${resource.title}” khỏi kho?`)) return;
            try { await api(`/api/mentor/resources/${encodeURIComponent(resource.id)}`, { method: "DELETE" }); await loadResources(); message("Đã gỡ tài liệu."); }
            catch (error) { message(error.message, true); }
          });
          row.append(info, link, remove); resourceList.append(row);
        });
      } catch (error) { resourceList.replaceChildren(el("p", "et-mentor-muted", error.message)); }
    }

    async function loadLearningAlerts() {
      if (!selected || !learningAlertList) return;
      try {
        const payload = await api(`/api/mentor/students/${encodeURIComponent(selected.studentId)}/learning-alerts`);
        learningAlertList.replaceChildren();
        if (!payload.alerts?.length) {
          learningAlertList.append(el("p", "et-mentor-muted", "Không có cảnh báo nào đang chờ xử lý."));
          return;
        }
        payload.alerts.forEach(alert => {
          const card = el("article", "et-mentor-learning-alert");
          card.append(
            el("h4", "", `${alert.courseCode} · ${alert.topicName || alert.taskTitle}`),
            el("p", "et-mentor-alert-score", `Điểm ${alert.score}% · ${alert.correctCount}/${alert.totalCount} câu đúng · ${new Date(alert.submittedAt).toLocaleString("vi-VN")}`),
            el("p", "et-mentor-alert-task", `Nhiệm vụ: ${alert.taskTitle}`),
            el("p", "et-mentor-alert-weak-areas", `Nội dung cần củng cố: ${(alert.weakAreas || []).join(", ") || "Xem lại toàn bộ chủ đề"}`)
          );
          const noteField = el("div", "et-mentor-alert-note-field");
          const noteLabel = el("label", "", "Ghi chú rà soát (có thể đưa vào đề xuất V2)");
          const note = document.createElement("textarea"); note.rows = 4; note.maxLength = 2000;
          note.placeholder = "Ghi nhận xét về kết quả và hướng hỗ trợ tiếp theo…";
          note.value = `Bài tự kiểm tra ${alert.score}% ở ${alert.courseCode} · ${alert.topicName || alert.taskTitle}. Cần củng cố: ${(alert.weakAreas || []).join(", ") || "xem lại toàn bộ chủ đề"}.`;
          noteField.append(noteLabel, note);
          const actions = el("div", "et-mentor-alert-actions");
          const draft = el("button", "et-mentor-secondary", "Đưa ghi chú vào đề xuất V2"); draft.type = "button";
          draft.addEventListener("click", () => {
            form.elements.note.value = note.value;
            form.elements.note.focus();
            form.scrollIntoView({ behavior: "smooth", block: "center" });
            message("Đã đưa cảnh báo vào ghi chú. Bạn có thể điều chỉnh lộ trình rồi gửi V2 để sinh viên duyệt.");
          });
          const reviewed = el("button", "et-mentor-primary", "Lưu đã rà soát"); reviewed.type = "button";
          reviewed.addEventListener("click", async () => {
            reviewed.disabled = true;
            try {
              await api(`/api/mentor/learning-alerts/${encodeURIComponent(alert.id)}/review`, {
                method: "POST", body: JSON.stringify({ note: note.value.trim() })
              });
              await loadLearningAlerts(); await loadQueue();
              message("Đã lưu kết quả rà soát cảnh báo. Lộ trình chỉ đổi khi mentor gửi V2 và sinh viên chấp nhận.");
            } catch (error) { reviewed.disabled = false; message(error.message, true); }
          });
          actions.append(draft, reviewed); card.append(noteField, actions); learningAlertList.append(card);
        });
      } catch (error) { learningAlertList.replaceChildren(el("p", "et-mentor-muted", error.message)); }
    }

    function updateResourceAvailability() {
      let task;
      try { task = JSON.parse(resourceTask.value); } catch (_) { task = null; }
      const key = task ? `${task.courseCode}::${task.topicName}` : "";
      const hasCatalog = topicHasCatalog.get(key) === true;
      const unavailable = !task || Boolean(selected?.pendingProposal);
      resourceForm.querySelectorAll("input, button").forEach(control => { control.disabled = unavailable; });
      const note = resourceForm.querySelector("[data-resource-availability]");
      if (note) note.textContent = task
        ? `${hasCatalog ? "Tài liệu môn học có sẵn vẫn được giữ. " : ""}Tài liệu bạn thêm sẽ chỉ gắn vào ${task.stageTitle} · ${task.taskTitle}.`
        : selected?.pendingProposal
          ? "V2 đang chờ sinh viên phản hồi. Sau khi V2 được chấp nhận, bạn có thể thêm tài liệu cho nhiệm vụ chưa hoàn thành của lộ trình mới."
          : "Không còn nhiệm vụ chưa hoàn thành để gắn tài liệu.";
    }

    async function openStudent(student) {
      selected = student;
      try {
        const payload = await api(`/api/mentor/students/${encodeURIComponent(student.studentId)}/analysis`);
        root.querySelector("[data-student-name]").textContent = student.studentName;
        renderAnalysis(payload);
        const versions = payload.roadmaps || [];
        const source = versions.find(item => item.id === student.roadmapId)
          || [...versions].reverse().find(item => ["active", "accepted", "offered"].includes(item.status))
          || null;
        const assessment = source?.goalAssessment;
        feasibilityForm.elements.feasibility.value = assessment?.feasibility || "on_track";
        feasibilityForm.elements.recommendation.value = assessment?.recommendation || "adjust_future";
        feasibilityForm.elements.rationale.value = assessment?.rationale || "";
        feasibilityForm.elements.proposedTargetGpa.value = assessment?.proposedTargetGpa ?? "";
        proposedTargetLabel.hidden = feasibilityForm.elements.recommendation.value !== "lower_target";
        feasibilityForm.elements.proposedTargetGpa.required = !proposedTargetLabel.hidden;
        const currentGpa = Number(payload.forecast?.currentGPA);
        feasibilityForm.elements.proposedTargetGpa.min = Number.isFinite(currentGpa) ? String(currentGpa) : "0";
        feasibilityForm.elements.proposedTargetGpa.max = Number(payload.forecast?.targetGPA || 4);
        renderV1(source?.roadmap);
        form.elements.roadmap.value = JSON.stringify(source?.roadmap || { title: "Lộ trình V2", goal: "", weeks: [] }, null, 2);
        form.elements.note.value = "";
        const activeRoadmap = source?.roadmap;
        const tasks = [];
        topicHasCatalog.clear();
        (activeRoadmap?.weeks || []).forEach(week => (week.tasks || []).forEach(task => {
          if (task.courseCode && task.topicName && task.done !== true) {
            const key = `${task.courseCode}::${task.topicName}`;
            if ((task.resources || []).some(resource => resource.source === "catalog")) topicHasCatalog.set(key, true);
            tasks.push({
              taskId: String(task.id), courseCode: task.courseCode, topicName: task.topicName,
              taskTitle: task.title || "Nhiệm vụ học tập",
              stageTitle: week.title || week.name || week.label || "Giai đoạn học tập"
            });
          }
        }));
        resourceTask.replaceChildren();
        tasks.forEach(task => {
          const option = document.createElement("option"); option.value = JSON.stringify(task);
          const hasCatalog = topicHasCatalog.get(`${task.courseCode}::${task.topicName}`) === true;
          option.textContent = `${task.stageTitle} · ${task.taskTitle} · ${task.courseCode} · ${task.topicName}${hasCatalog ? " · Có tài liệu môn học" : " · Chưa có tài liệu môn học"}`;
          resourceTask.append(option);
        });
        resourceTask.disabled = Boolean(student.pendingProposal) || !tasks.length;
        updateResourceAvailability();
        const disabled = Boolean(student.pendingProposal) || !source?.id;
        form.querySelectorAll("textarea, button").forEach(control => { control.disabled = disabled; });
        feasibilityForm.querySelectorAll("input, select, textarea, button").forEach(control => { control.disabled = !source?.id || Boolean(student.pendingProposal); });
        detail.hidden = false;
        await loadResources();
        await loadLearningAlerts();
        message(student.pendingProposal ? "V2 đang chờ sinh viên phản hồi. Bạn vẫn có thể xem hồ sơ và cảnh báo." : !source?.id
          ? "Sinh viên đã được phân công nhưng chưa có lộ trình để mentor điều chỉnh." : "Đã tải hồ sơ sinh viên, học liệu và cảnh báo.");
        detail.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (error) { message(error.message, true); }
    }

    async function loadQueue() {
      try {
        const payload = await api("/api/mentor/queue");
        list.replaceChildren();
        if (!payload.students?.length) {
          list.append(el("p", "et-mentor-muted", "Chưa có sinh viên được phân công cho tài khoản mentor này. Kiểm tra mentor_assignments hoặc chạy lại lệnh phân công mentor.") );
          message("Không có sinh viên trong hàng đợi. Các nút hồ sơ sẽ xuất hiện sau khi gán ít nhất một sinh viên.", true);
        }
        payload.students?.forEach(student => {
          const button = el("button", "et-mentor-student");
          button.type = "button";
          const state = !student.roadmapId ? "Chưa có lộ trình" : `V${student.version} · ${student.pendingProposal ? "V2 chờ phản hồi" : "Đang dùng lộ trình"}`;
          const alertText = Number(student.pendingLearningAlerts) > 0 ? ` · ${student.pendingLearningAlerts} cảnh báo` : "";
          button.append(el("strong", "", student.studentName), el("span", "", `${state}${alertText}`));
          button.addEventListener("click", () => openStudent(student));
          list.append(button);
        });
        if (payload.students?.length) message("Danh sách đã đồng bộ từ máy chủ.");
      } catch (error) { list.replaceChildren(el("p", "et-mentor-muted", `Không tải được hàng đợi: ${error.message}`)); message(error.message, true); }
    }

    async function generateV2Draft(note) {
      suggest.disabled = true; suggest.textContent = "Đang tạo bản sửa V2…";
      try {
        const payload = await api(`/api/mentor/roadmaps/${encodeURIComponent(selected.roadmapId)}/suggest-v2`, {
          method: "POST", body: JSON.stringify({ note })
        });
        form.elements.note.value = note;
        form.elements.roadmap.value = JSON.stringify(payload.roadmap, null, 2);
        form.scrollIntoView({ behavior: "smooth", block: "center" });
        message("Đã tạo bản nháp V2 và điền vào trình chỉnh sửa. Rà soát thay đổi rồi mới gửi sinh viên.");
        return true;
      } finally {
        suggest.disabled = false; suggest.textContent = "✦ Gợi ý V2 bằng Gemini";
      }
    }

    suggest.addEventListener("click", async () => {
      if (!selected) return message("Chọn sinh viên trước.", true);
      const note = form.elements.note.value.trim();
      if (note.length < 5) return message("Ghi ít nhất một nhận xét trước khi nhờ Gemini gợi ý V2.", true);
      try { await generateV2Draft(note); }
      catch (error) { message(error.message, true); }
    });

    feasibilityForm.elements.recommendation.addEventListener("change", () => {
      const lowerTarget = feasibilityForm.elements.recommendation.value === "lower_target";
      proposedTargetLabel.hidden = !lowerTarget;
      feasibilityForm.elements.proposedTargetGpa.required = lowerTarget;
      if (!lowerTarget) feasibilityForm.elements.proposedTargetGpa.value = "";
    });
    feasibilityForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (!selected?.roadmapId) return message("Chọn sinh viên có lộ trình đang áp dụng trước.", true);
      const recommendation = feasibilityForm.elements.recommendation.value;
      const assessment = {
        feasibility: feasibilityForm.elements.feasibility.value,
        recommendation,
        rationale: feasibilityForm.elements.rationale.value.trim(),
        proposedTargetGpa: recommendation === "lower_target" ? feasibilityForm.elements.proposedTargetGpa.value : null
      };
      const saveButton = feasibilityForm.querySelector('button[type="submit"]');
      saveButton.disabled = true;
      try {
        await api(`/api/mentor/roadmaps/${encodeURIComponent(selected.roadmapId)}/goal-assessment`, {
          method: "POST", body: JSON.stringify(assessment)
        });
        const feasibilityText = { on_track: "đang đi đúng hướng", at_risk: "có rủi ro không đạt", unlikely: "khả năng đạt mục tiêu thấp" }[assessment.feasibility];
        const recommendationText = recommendation === "lower_target"
          ? `đề xuất hạ GPA mục tiêu xuống ${Number(assessment.proposedTargetGpa).toFixed(2)}/4`
          : "giữ mục tiêu và điều chỉnh các nhiệm vụ chưa hoàn thành ở giai đoạn hiện tại/sau";
        const note = `Đánh giá khả thi: sinh viên ${feasibilityText}. Hướng xử lý: ${recommendationText}. Căn cứ mentor: ${assessment.rationale}. Hãy tạo V2 thực sự có điều chỉnh phù hợp ở các nhiệm vụ chưa hoàn thành; không giao lại hoặc sửa nội dung nhiệm vụ đã hoàn thành. Nếu hạ mục tiêu, nêu rõ mục tiêu GPA đề xuất trong goal. Đây là bản nháp để mentor rà soát, chưa gửi sinh viên.`;
        form.elements.note.value = note;
        message("Đã lưu đánh giá; đang tạo bản nháp V2 với thay đổi cho phần chưa hoàn thành…");
        try { await generateV2Draft(note); }
        catch (error) { message(`Đã lưu đánh giá, nhưng chưa tạo được bản nháp V2: ${error.message} Bạn có thể thử nút Gemini trong phần V2.`, true); }
      } catch (error) { message(error.message, true); }
      finally { saveButton.disabled = false; }
    });

    resourceForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (!selected) return message("Chọn sinh viên trước.", true);
      let task;
      try { task = JSON.parse(resourceTask.value); } catch (_) { return message("Chọn giai đoạn và nhiệm vụ trong lộ trình.", true); }
      const title = resourceForm.elements.title.value.trim();
      const file = resourceForm.elements.file.files?.[0];
      try {
        if (file) {
          const types = { "application/pdf": "pdf", "video/mp4": "video", "video/webm": "video" };
          if (!types[file.type] || file.size > 100 * 1024 * 1024) throw new Error("Chỉ chấp nhận PDF, MP4 hoặc WebM tối đa 100 MB.");
          const query = new URLSearchParams({ ...task, title });
          const response = await fetch(`/api/mentor/students/${encodeURIComponent(selected.studentId)}/resources/upload?${query}`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": file.type }, body: file });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.message || "Không tải được tệp.");
        } else {
          const url = resourceForm.elements.url.value.trim();
          if (!url) throw new Error("Thêm đường dẫn hoặc chọn tệp PDF/video.");
          await api(`/api/mentor/students/${encodeURIComponent(selected.studentId)}/resources`, { method: "POST", body: JSON.stringify({ ...task, title, url, kind: /\.pdf(?:$|\?)/i.test(url) ? "pdf" : "link" }) });
        }
        resourceForm.reset(); updateResourceAvailability(); await loadResources(); message(`Đã thêm tài liệu vào ${task.stageTitle} · ${task.taskTitle}.`);
      } catch (error) { message(error.message, true); }
    });
    resourceTask.addEventListener("change", updateResourceAvailability);

    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!selected) return message("Chọn sinh viên trước.", true);
      let roadmap;
      try { roadmap = JSON.parse(form.elements.roadmap.value); }
      catch (_) { return message("JSON V2 chưa hợp lệ. Hãy dùng nút Gemini hoặc kiểm tra dấu ngoặc.", true); }
      try {
        await api(`/api/mentor/roadmaps/${encodeURIComponent(selected.roadmapId)}/proposal`, {
          method: "POST", body: JSON.stringify({ roadmap, note: form.elements.note.value.trim() })
        });
        message("Đã gửi V2. Sinh viên sẽ thấy đề xuất và tự quyết định áp dụng hay giữ V1.");
        detail.hidden = true; selected = null; await loadQueue();
      } catch (error) { message(error.message, true); }
    });
    loadQueue();
  }

  document.addEventListener("DOMContentLoaded", init, { once: true });
  document.addEventListener("edutrack:page-loaded", init);
})();
