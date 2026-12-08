"use strict";
(function () {
  async function requestJson(url, { method = "GET", body } = {}) {
    const headers = { Accept: "application/json" };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store"
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(payload.message || `Dịch vụ dữ liệu trả về lỗi ${response.status}`);
      error.status = response.status;
      throw error;
    }

    return payload;
  }

  async function getCurrentUser() {
    const payload = await requestJson("/api/auth/me");
    return payload?.user && typeof payload.user === "object" ? payload.user : null;
  }

  async function getReviews(courseId) {
    const payload = await requestJson(`/api/courses/${encodeURIComponent(courseId)}/reviews`);
    return Array.isArray(payload.reviews) ? payload.reviews : [];
  }

  async function createReview(courseId, content) {
    const payload = await requestJson(`/api/courses/${encodeURIComponent(courseId)}/reviews`, {
      method: "POST",
      body: { content }
    });
    return payload.review;
  }

  async function deleteReview(courseId, id) {
    await requestJson(`/api/courses/${encodeURIComponent(courseId)}/reviews/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
  }

  window.EduTrackData = Object.freeze({
    isCloudConfigured: () => true,
    getCurrentUser,
    getReviews,
    createReview,
    deleteReview
  });
})();
