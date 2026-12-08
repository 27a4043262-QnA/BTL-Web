/*hiển thị thông báo và xử lý giao diện thông báo 
- Người dùng chưa đăng nhập → hiện thông báo yêu cầu đăng nhập.
- Gửi đánh giá thành công → hiện thông báo thành công.
- Có lỗi khi kiểm tra đăng nhập → hiện thông báo lỗi.
- Người dùng nhấn nút đóng → ẩn thông báo.
*/
"use strict";
(() => {
  let timer = null;
  let focusBefore = null;
  const $ = function (id) {
    return document.getElementById(id);
  };

  /*Đóng thông báo */
  function closeNotice() {
    const box = $('et-notice'); if (!box || box.hidden) return;
    clearTimeout(timer); timer = null; box.hidden = true;
    if (focusBefore?.isConnected) focusBefore.focus();
  }

  /*Hiển thị thông báo */
  function showNotice(message, kind = 'success', title, options = {}) {
    const box = $('et-notice'); if (!box) return;
    clearTimeout(timer); timer = null;
    focusBefore = document.activeElement;
    box.dataset.kind = kind;
    $('et-notice-title').textContent = title || (kind === 'error' ? 'Chưa thể thực hiện' : 'Thành công');
    $('et-notice-message').textContent = message || '';
    const symbol = box.querySelector('.et-notice-symbol'); symbol.textContent = kind === 'error' ? '!' : '✓';
    const actions = $('et-notice-actions'); actions.hidden = !options.login;
    box.hidden = false;
    box.querySelector('.et-notice-close')?.focus();
    timer = setTimeout(closeNotice, 5000);
  }

  /*hiển thị thông báo lỗi yêu cầu đăng nhập và bật khu vực hành động đăng nhập. */
  function requestLogin() {
    showNotice('', 'error', 'Vui lòng đăng nhập để nhận xét!', { login: true });
  }

  /*Hàm này kiểm tra xem Bootstrap Modal có sẵn không. Nếu có, nó đóng modal theo ID được truyền vào. */
  function closeBootstrap(id) { if (window.jQuery?.fn?.modal) window.jQuery(`#${id}`).modal('hide'); }
  async function ensureSignedIn() {
    // Kiểm tra phiên đăng nhập do backend Express/Passport quản lý.
    if (!window.EduTrackData) { requestLogin(); return false; }
    try {
      const user = await window.EduTrackData.getCurrentUser();
      if (!user || !user.id || !String(user.fullname || user.user_metadata?.full_name || '').trim()) { requestLogin(); return false; }
      return true;
    } catch (e) { showNotice('Không kiểm tra được phiên đăng nhập. Vui lòng thử lại.', 'error'); return false; }
  }

  /*Khởi tạo giao diện và công khai các hàm */
  function initializeCourseUI() {
    const notice = $('et-notice');
    if (!notice || notice.dataset.etInitialized === 'true') return;
    notice.dataset.etInitialized = 'true';
    clearTimeout(timer);
    timer = null;
    notice.querySelector('.et-notice-close')?.addEventListener('click', closeNotice);
    notice.querySelector('.et-notice-cancel')?.addEventListener('click', closeNotice);
    notice.addEventListener('click', event => { if (event.target === notice) closeNotice(); });
  }
  // One document-level listener; looks up the current overlay on each key press.
  document.addEventListener('keydown', event => {
    const notice = $('et-notice');
    if (event.key === 'Escape' && notice && !notice.hidden) { event.preventDefault(); closeNotice(); }
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeCourseUI, { once: true });
  } else {
    initializeCourseUI();
  }
  document.addEventListener('edutrack:page-loaded', initializeCourseUI);
  window.EduTrackUI = Object.freeze({ showNotice, closeNotice, ensureSignedIn, closeBootstrap });
})();