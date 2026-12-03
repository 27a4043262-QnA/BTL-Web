# Website quản lý tiến độ học tập EduTrack
## MÔ TẢ DỰ ÁN
Website quản lý tiến độ học tập EduTrack là một hệ thống được xây dựng nhằm hỗ trợ sinh viên ngành Hệ thống thông tin quản lý - Học viện Ngân hàng trong việc quản lý môn học, theo dõi điểm số, tính GPA và đánh giá tiến độ học tập một cách nhanh chóng, chính xác và thuận tiện, qua đó tiết kiệm thời gian và hạn chế sai sót. Ngoài ra, EduTrack cũng cung cấp dịch vụ tư vấn lộ trình kèm các tài liệu học tập và đề kiểm tra tham khảo theo từng môn, giúp sinh viên định hướng kế hoạch học tập phù hợp, thuận tiện hơn trong quá trình học tập và ôn luyện. 

EduTrack được thiết kế với các khu vực chức năng riêng biệt, phục vụ từng nhu cầu sử dụng. Sinh viên có thể chủ động cập nhật thông tin, khai thác dữ liệu học tập và sử dụng các tiện ích trên website. Trong khi đó, mentor tham gia hỗ trợ tư vấn, đưa ra định hướng phù hợp với tình trạng và mục tiêu học tập của sinh viên. 

Với kỳ vọng trở thành nền tảng hỗ trợ sinh viên quản lý và chủ động theo dõi toàn bộ quá trình học tập trên môi trường trực tuyến. Dự án hướng đến việc hình thành một hệ thống có tính liên kết giữa hoạt động đánh giá kết quả, xác định mục tiêu, xây dựng kế hoạch và theo dõi quá trình thực hiện. Qua đó sinh viên có thể chủ động hơn trong việc học tập, theo dõi tiến độ thực hiện kế hoạch, đánh giá kết quả đạt được và điều chỉnh phương pháp học tập khi cần thiết. Đồng thời, dự án kỳ vọng góp phần nâng cao hiệu quả tự học, khả năng quản lý thời gian và tính chủ động của sinh viên trong quá trình học tập tại trường đại học.

## CHỨC NĂNG

📚 Quản lý danh sách môn học và số tín chỉ. <br>
📝 Quản lý và cập nhật điểm số của từng môn học. <br>
🧮 Tự động tính toán GPA theo học kỳ và GPA tích lũy. <br>
📊 Hỗ trợ sinh viên theo dõi tiến độ học tập. <br>
🎯 Đưa ra lộ trình học tập phù hợp với mục tiêu cá nhân. <br>
📖 Tổng hợp tài liệu học tập, đề ôn tập theo từng môn học. <br>
💻 Cung cấp giao diện trực quan, dễ sử dụng. <br>

## CẤU TRÚC THƯ MỤC
```
Edutrack/
├── index.html                  
├── pages/  
│   ├── about.html
│   ├── advising-contact.html
│   ├── advising.html
│   ├── bqtl.html
│   ├── courses.html             
│   ├── course-detail.html 
│   ├── csbm.html
│   ├── DieuKhoanSuDung.html
│   ├── forgot-password.html      
│   ├── gpa-calculator.html 
│   ├── gpa-projection.html
│   ├── login.html     
│   ├── mentor-dashboard.html   
│   ├── navigation.html
│   ├── news-detail.html
│   ├── news.html
│   ├── profile.html
│   ├── progress-detail.html
│   ├── progress.html
│   ├── register.html
│   └── reset-password.html
├── assets/
│   ├── images/   
│   ├── materials/
│   ├── videos/              
│   ├── css/
│   │   ├── about.css
│   │   ├── advising-contact.css
│   │   ├── advising.css
│   │   ├── bootstrap.min.css
│   │   ├── bqtl.css
│   │   ├── chatbot.css
│   │   ├── course_detail.css
│   │   ├── course.css
│   │   ├── csbm.css
│   │   ├── DieuKhoanSuDung.css
│   │   ├── gpa-calculator.css
│   │   ├── index.css
│   │   ├── login.css
│   │   ├── main.css
│   │   ├── mentor-dashboard.css
│   │   ├── news.css
│   │   ├── password-recovery.css
│   │   ├── profile.css
│   │   ├── progress.css
│   │   └── register.css
│   ├── js/
│   │   ├── advising-contact.js
│   │   ├── advising.js
│   │   ├── calculator.js
│   │   ├── chat-formatter.js
│   │   ├── chatbot.js
│   │   ├── course-data-service.js
│   │   ├── course-detail.js
│   │   ├── course-ui.js
│   │   ├── courses.js
│   │   ├── faq-enhancements.js
│   │   ├── forgot-password.js
│   │   ├── index.js
│   │   ├── jquery.min.js
│   │   ├── learning-storage.js
│   │   ├── login.js
│   │   ├── main.js 
│   │   ├── mentor-dashboard.js
│   │   ├── news-detail.js
│   │   ├── news.js
│   │   ├── password-toggle.js
│   │   ├── profile.js
│   │   ├── projection.js
│   │   ├── question-enhancements.js
│   │   ├── register.js
│   │   ├── reser-password.js
│   │   ├── review-enhancements.js  
│   │   └── validation.js      
│   ├── data/
│   │   ├── courses.json
│   │   ├── courses-details.json
│   │   └── news.json
├── backend/
│   ├── data/
│   ├── routes/
│   │   └── learning.routes.js
│   ├── advising-chat.js
│   ├── advising-question-bank.json
│   ├── advising-resource-map.json
│   ├── assign-mentor.js
│   └── server.js
├── docs/
│   ├── wireframes/            
│   ├── report.pdf          
│   └── AI_USAGE.md 
├── .env.example
├── .gitignore   
├── package-lock.json
├── package.json     
└── README.md                    
```

## CÔNG NGHỆ SỬ DỤNG

- **Frontend:** HTML5, CSS3, JavaScript 
- **CSS Framework:** Bootstrap 4.6.2 
- **Backend:** Node.js, Express.js 
- **Cơ sở dữ liệu:** SQLite 
- **Xác thực người dùng:** Google OAuth 2.0 
- **Chatbot AI:** Gemini API 

## HƯỚNG DẪN CÀI ĐẶT VÀ CHẠY WEBSITE

### Yêu cầu môi trường

Trước khi chạy dự án cần cài đặt:

- Node.js (khuyến nghị phiên bản 16 trở lên)
- npm (được cài kèm theo Node.js)
- Git 

Sau khi cài đặt, mở Terminal và kiểm tra:

```bash
node -v
npm -v
```
Nếu Terminal hiển thị phiên bản Node.js và npm thì đã cài đặt thành công.

### Tải mã nguồn

Mở Terminal hoặc PowerShell và chạy:

```bash
git clone https://github.com/27a4043262-QnA/BTL-Web.git
```

Sau đó di chuyển vào thư mục dự án:

```bash
cd BTL-Web
```

### Cài đặt các thư viện cần thiết

Chạy lệnh:

```bash
npm install
```

Trên Windows PowerShell, nếu lệnh `npm` không chạy được thì sử dụng:

```powershell
npm.cmd install
```

### Cấu hình file môi trường

Tạo file `.env` tại thư mục gốc của dự án, cùng cấp với `package.json`.

Thêm cấu hình như trong file `.env.example`:

```env
SESSION_SECRET=thay_bang_chuoi_bi_mat_it_nhat_32_ky_tu
APP_BASE_URL=http://localhost:3000

GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_google_app_password
SMTP_FROM="EduTrack <your_email@gmail.com>"

GEMINI_API_KEY=YOUR_GOOGLE_API_KEY
GEMINI_MODEL=gemini-3.5-flash-lite
```

**Lưu ý:**

- Thay các giá trị mẫu bằng thông tin cấu hình thực tế.
- Google OAuth cần được cấu hình thông tin Client ID, Client Secret và URI chuyển hướng phù hợp.
- `SMTP_PASS` là mật khẩu ứng dụng Google, không phải mật khẩu đăng nhập Gmail.
- Các tính năng Google OAuth và gửi email cần được cấu hình riêng mới có thể sử dụng đầy đủ.

### Khởi chạy website

Sau khi hoàn thành các bước trên, chạy:

```bash
npm start
```

Hoặc chạy chế độ phát triển:

```bash
npm run dev
```

Trên Windows PowerShell có thể sử dụng:

```powershell
npm.cmd start
```

hoặc:

```powershell
npm.cmd run dev
```

### Truy cập website

Sau khi máy chủ khởi động thành công, mở trình duyệt và truy cập:

```text
http://localhost:3000
```

Để dừng máy chủ, quay lại Terminal và nhấn:

```text
Ctrl + C
```

### Câu lệnh cấp quyền cho mentor và sinh viên phụ trách

Để truy cập vào tài khoản mentor, trước tiên phải có 2 tài khoản email đã được tạo trên EduTrack.
Tiếp theo để cấp quyền tài khoản mentor và phân sinh viên phụ trách chạy:

```bash
node backend/assign-mentor.js email-tài-khoản-của-mentor email-tài-khoản-của-sinh-viên
```
Thực hiện khởi chạy lại website và truy cập link cho mentor.

## 4. Link demo

- **Sinh viên:** http://localhost:3000/pages/register.html
- **Mentor:** http://localhost:3000/pages/mentor-dashboard.html

## THÀNH VIÊN & PHÂN CÔNG NHIỆM VỤ
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;🍒 Lê Quỳnh Anh: Thiết kế trang trang chủ, đăng kí đăng nhập, bản quyền tài liệu, tin tức, thanh điều hướng<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;🌻 Ngô Huyền Anh: Thiết kế trang danh mục môn học, tiến độ học tập, chính sách bảo mật<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;🌷 Lê Ngọc Ánh: Thiết kế trang tính GPA, dự phóng GPA, giới thiệu<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;🧀 Phan Kim Chi: Thiết kế trang tư vấn chung, tư vấn lộ trình, chatbot, mentor<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;💗 Nguyễn Hoài Thương: Thiết kế trang chi tiết môn học, điều khoản sử dụng<br>
