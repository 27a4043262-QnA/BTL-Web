/*Xem thêm / Thu gọn câu hỏi thường gặp (FAQ) */
"use strict";
function initializeCourseFAQ(){
  const faq=document.getElementById("faq"),toggle=document.getElementById("toggle-faq");

  /*Kiểm tra điều kiện */
  if(!faq||!toggle)return; /*Nếu không tìm thấy khu vực FAQ hoặc nút bấm thì dừng hàm. */
  if(faq.dataset.etInitialized === 'true')return; /*Kiểm tra xem chức năng này đã được khởi tạo chưa.Nếu đã khởi tạo rồi thì không thực hiện lại, tránh gắn sự kiện click nhiều lần. */
  faq.dataset.etInitialized = 'true';
  let expanded=false; /*Tạo biến expanded để lưu trạng thái mở rộng:false: đang thu gọn. true: đang mở rộng. */

  /*Cập nhật giao diện FAQ */
  function refresh(){
    /*Lấy danh sách câu hỏi */
    const items=[...faq.querySelectorAll(":scope > .faq-item")];
    /*Ẩn hoặc hiện câu hỏi */
    items.forEach((el,i)=>{el.hidden=!expanded&&i>=3;});
    /*Ẩn hoặc hiện nút Xem thêm */
    toggle.hidden=items.length<=3;
    /*Thay đổi nội dung nút */
    toggle.textContent=expanded?"Thu gọn":"Xem thêm";
    toggle.setAttribute("aria-expanded",String(expanded));
  }

  /*Xử lý khi người dùng nhấn nút */
  toggle.addEventListener("click",()=>{expanded=!expanded;refresh();});
  window.updateCourseFAQ=refresh;
  refresh();
 }
 
if(document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeCourseFAQ, {once: true});
} else {
  initializeCourseFAQ();
}
document.addEventListener('edutrack:page-loaded', initializeCourseFAQ);