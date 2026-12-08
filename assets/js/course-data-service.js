/*Kết nối website EduTrack với API để lấy, thêm và xóa dữ liệu người dùng, đánh giá khóa học.*/
"use strict"; /*bật chế độ viết JavaScript nghiêm ngặt hơn */

/*
- Gom code vào một phạm vi riêng.
- Tránh để các biến, hàm bên trong bị truy cập trực tiếp từ bên ngoài.
- Tự động chạy khi file được thực thi.
*/
(function () {
  async function requestJson(url, { method = "GET", body } = {}) {
    const headers = { Accept: "application/json" }; /*nhận dữ liệu theo định dạng JSON */

    /*Nếu có dữ liệu cần gửi đi thì thêm thông tin cho biết dữ liệu đó có định dạng JSON. */
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    /*Gửi một yêu cầu đến máy chủ thông qua fetch(), chờ máy chủ phản hồi rồi lưu kết quả trả về vào biến response. */
    const response = await fetch(url, {
      method,
      credentials: "same-origin", /*Gửi thông tin xác thực phù hợp khi gọi cùng nguồn*/
      headers, /*Thông tin đi kèm yêu cầu */
      body: body === undefined ? undefined : JSON.stringify(body), /*Dữ liệu gửi lên máy chủ */
      cache: "no-store" /*Không lưu trữ dữ liệu trong bộ nhớ đệm*/
    });

    /*Đọc dữ liệu máy chủ trả về */
    const payload = await response.json().catch(() => ({}));

    /*Kiểm tra yêu cầu có thành công không */
    if (!response.ok) {
      const error = new Error(payload.message || `Dịch vụ dữ liệu trả về lỗi ${response.status}`);
      error.status = response.status;
      throw error; /*ném lỗi ra ngoài để nơi gọi hàm có thể xử lý. */
    }
    return payload; /*Trả dữ liệu nếu không có lỗi */
  }

  /*Lấy thông tin người dùng */
  async function getCurrentUser() {
    const payload = await requestJson("/api/auth/me");
    /*Nếu payload.user tồn tại và là một object thì trả về thông tin người dùng. Nếu không thì trả về null. */
    return payload?.user && typeof payload.user === "object" ? payload.user : null;
  }

  /*Lấy danh sách đánh giá */
  async function getReviews(courseId) {
    /* Dấu ` `: tạo template literal (chuỗi có thể chèn biến).
    ${...}: chèn giá trị hoặc biểu thức vào chuỗi.
    encodeURIComponent(): mã hóa giá trị để có thể sử dụng an toàn trong URL. 
    */
    const payload = await requestJson(`/api/courses/${encodeURIComponent(courseId)}/reviews`);
    /*
    Array.isArray(): kiểm tra dữ liệu có phải mảng không.
    Nếu đúng: trả về danh sách đánh giá.
    Nếu sai: trả về mảng rỗng [].
     */
    return Array.isArray(payload.reviews) ? payload.reviews : [];
  }

  /*Tạo đánh giá mới */
  async function createReview(courseId, content) {
    const payload = await requestJson(`/api/courses/${encodeURIComponent(courseId)}/reviews`, {
      method: "POST",
      body: { content }
    });
    return payload.review;
  }

  /*Xóa đánh giá */
  async function deleteReview(courseId, id) {
    await requestJson(`/api/courses/${encodeURIComponent(courseId)}/reviews/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
  }

  /*Công khai các hàm: Cho phép file JS khác sử dụng các hàm trên */
  window.EduTrackData = Object.freeze({
    isCloudConfigured: () => true,
    getCurrentUser,
    getReviews,
    createReview,
    deleteReview
  });
})();