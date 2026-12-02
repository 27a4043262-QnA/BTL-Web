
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

let progressActiveRoute = "";
let progressInitSerial = 0;
let progressLearningAttempts = new Map();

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

    const DEMO_KEY = "edutrack-progress-demo-v2";
    const SYNC_KEY = "edutrack-learning-roadmap-v1";

    const params = new URLSearchParams(
        window.location.search
    );

    const viewMode = params.get("view");
    let syncedMemory = null;
    let demoMemory = null;

    async function renderMentorProposalNotice() {
        if (PAGE !== "dashboard" || viewMode === "demo") return;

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
            if (heading) heading.insertAdjacentElement("afterend", container);
        } catch (_) {
            // Progress should remain usable if the advising endpoint is unavailable.
        }
    }

    /* =====================================================
       1. DỮ LIỆU MINH HỌA
       24 NHIỆM VỤ, 7 NHIỆM VỤ ĐÃ HOÀN THÀNH
       ===================================================== */

    const DEMO_DATA = {
        title: "Lộ trình học tập của bạn",
        stages: [
            {
                id: "1",
                title: "Củng cố nền tảng",
                subtitle: "Tuần 1–2",
                description:
                    "Ôn tập kiến thức quan trọng trước khi " +
                    "bắt đầu luyện các dạng bài nâng cao.",
                tasks: [
                    {
                        id: "1-1",
                        text: "Ôn lại SELECT và WHERE trong SQL",
                        done: true
                    },
                    {
                        id: "1-2",
                        text: "Hoàn thành bài tập SQL cơ bản",
                        done: true
                    },
                    {
                        id: "1-3",
                        text: "Xem video ôn tập cơ sở dữ liệu",
                        done: true
                    }
                ]
            },
            {
                id: "2",
                title: "Luyện tập nâng cao",
                subtitle: "Tuần 3–6",
                description:
                    "Rèn luyện kiến thức còn yếu và " +
                    "thực hành nhiều bài tập.",
                tasks: [
                    {
                        id: "2-1",
                        text: "Ôn INNER JOIN và LEFT JOIN",
                        done: true
                    },
                    {
                        id: "2-2",
                        text: "Làm bài tập JOIN nhiều bảng",
                        done: true
                    },
                    {
                        id: "2-3",
                        text: "Tìm hiểu Subquery",
                        done: true
                    },
                    {
                        id: "2-4",
                        text: "Làm bài tập truy vấn con cơ bản",
                        done: true
                    },
                    {
                        id: "2-5",
                        text: "Luyện GROUP BY và HAVING",
                        done: false
                    },
                    {
                        id: "2-6",
                        text: "Ôn lập trình hướng đối tượng C#",
                        done: false
                    },
                    {
                        id: "2-7",
                        text: "Thực hành class và object trong C#",
                        done: false
                    },
                    {
                        id: "2-8",
                        text: "Luyện kế thừa và đa hình",
                        done: false
                    },
                    {
                        id: "2-9",
                        text: "Ôn sơ đồ Use Case",
                        done: false
                    },
                    {
                        id: "2-10",
                        text: "Thực hành sơ đồ Activity",
                        done: false
                    },
                    {
                        id: "2-11",
                        text: "Giải bài tập tổng hợp",
                        done: false
                    },
                    {
                        id: "2-12",
                        text: "Tự đánh giá kiến thức còn yếu",
                        done: false
                    }
                ]
            },
            {
                id: "3",
                title: "Tăng tốc và hoàn thiện",
                subtitle: "Tuần 7–12",
                description:
                    "Tổng hợp kiến thức và chuẩn bị kiểm tra.",
                tasks: [
                    {
                        id: "3-1",
                        text: "Hệ thống lại toàn bộ kiến thức SQL",
                        done: false
                    },
                    {
                        id: "3-2",
                        text: "Luyện đề SQL tổng hợp",
                        done: false
                    },
                    {
                        id: "3-3",
                        text: "Ôn tập lập trình C#",
                        done: false
                    },
                    {
                        id: "3-4",
                        text: "Hoàn thành mini project C#",
                        done: false
                    },
                    {
                        id: "3-5",
                        text: "Ôn các mô hình UML",
                        done: false
                    },
                    {
                        id: "3-6",
                        text: "Làm bài tập phân tích hệ thống",
                        done: false
                    },
                    {
                        id: "3-7",
                        text: "Làm bài kiểm tra thử",
                        done: false
                    },
                    {
                        id: "3-8",
                        text: "Xem lại các câu trả lời sai",
                        done: false
                    },
                    {
                        id: "3-9",
                        text: "Đánh giá lại năng lực cuối lộ trình",
                        done: false
                    }
                ]
            }
        ]
    };

    /* =====================================================
       2. THƯ VIỆN TÀI LIỆU HỌC TẬP MINH HỌA

       Mỗi tài liệu gồm:
       - Kiến thức trọng tâm
       - Ví dụ
       - Bài thực hành
       - Gợi ý đáp án

       Đây là tài liệu minh họa được tích hợp
       trực tiếp vào website, không cần API.
       ===================================================== */

    const LESSONS = {

        sqlBasics: {
            title: "SQL cơ bản: SELECT và WHERE",
            intro:
                "SELECT dùng để truy xuất dữ liệu. " +
                "WHERE dùng để lọc các dòng thỏa mãn điều kiện.",
            points: [
                "SELECT * lấy tất cả cột của bảng.",
                "SELECT ten, diem chỉ lấy các cột được chọn.",
                "WHERE kết hợp với >, <, =, AND, OR để lọc dữ liệu."
            ],
            example:
                "SELECT ten, diem\n" +
                "FROM sinh_vien\n" +
                "WHERE diem >= 8;",
            practice:
                "Với bảng sinh_vien(ten, diem), " +
                "viết truy vấn lấy tên các sinh viên " +
                "có điểm lớn hơn hoặc bằng 7.",
            answer:
                "SELECT ten\n" +
                "FROM sinh_vien\n" +
                "WHERE diem >= 7;"
        },

        sqlJoin: {
            title: "SQL JOIN: kết hợp nhiều bảng",
            intro:
                "JOIN kết hợp các dòng từ nhiều bảng " +
                "dựa trên cột có quan hệ với nhau.",
            points: [
                "INNER JOIN chỉ lấy những dòng khớp ở hai bảng.",
                "LEFT JOIN giữ toàn bộ dòng của bảng bên trái.",
                "Điều kiện ON xác định cột dùng để liên kết."
            ],
            example:
                "SELECT sv.ten, l.ten_lop\n" +
                "FROM sinh_vien AS sv\n" +
                "INNER JOIN lop AS l\n" +
                "    ON sv.ma_lop = l.ma_lop;",
            practice:
                "Viết truy vấn lấy tên sinh viên " +
                "và tên lớp, kể cả khi sinh viên " +
                "chưa được xếp vào lớp.",
            answer:
                "SELECT sv.ten, l.ten_lop\n" +
                "FROM sinh_vien AS sv\n" +
                "LEFT JOIN lop AS l\n" +
                "    ON sv.ma_lop = l.ma_lop;"
        },

        sqlSubquery: {
            title: "SQL Subquery: truy vấn con",
            intro:
                "Subquery là truy vấn được đặt bên trong " +
                "một truy vấn khác để tạo dữ liệu " +
                "hoặc điều kiện lọc.",
            points: [
                "Truy vấn con thường đặt trong dấu ngoặc ().",
                "Có thể dùng Subquery với WHERE hoặc FROM.",
                "Chú ý truy vấn con trả về một giá trị hay nhiều dòng."
            ],
            example:
                "SELECT ten, diem\n" +
                "FROM sinh_vien\n" +
                "WHERE diem > (\n" +
                "    SELECT AVG(diem)\n" +
                "    FROM sinh_vien\n" +
                ");",
            practice:
                "Lấy danh sách sinh viên có điểm " +
                "lớn hơn điểm trung bình của cả lớp.",
            answer:
                "SELECT ten, diem\n" +
                "FROM sinh_vien\n" +
                "WHERE diem > (\n" +
                "    SELECT AVG(diem)\n" +
                "    FROM sinh_vien\n" +
                ");"
        },

        sqlGroup: {
            title: "GROUP BY và HAVING",
            intro:
                "GROUP BY nhóm các dòng dữ liệu. " +
                "HAVING lọc kết quả sau khi nhóm.",
            points: [
                "COUNT đếm, SUM tính tổng, AVG tính trung bình.",
                "WHERE lọc dòng trước khi nhóm.",
                "HAVING lọc nhóm sau khi thực hiện GROUP BY."
            ],
            example:
                "SELECT ma_lop, COUNT(*) AS so_luong\n" +
                "FROM sinh_vien\n" +
                "GROUP BY ma_lop\n" +
                "HAVING COUNT(*) >= 5;",
            practice:
                "Thống kê các lớp có ít nhất 10 sinh viên.",
            answer:
                "SELECT ma_lop, COUNT(*) AS so_luong\n" +
                "FROM sinh_vien\n" +
                "GROUP BY ma_lop\n" +
                "HAVING COUNT(*) >= 10;"
        },

        sqlReview: {
            title: "Tổng ôn SQL",
            intro:
                "Ôn lại những nhóm lệnh quan trọng " +
                "để xử lý dữ liệu trong cơ sở dữ liệu quan hệ.",
            points: [
                "SELECT, FROM, WHERE: truy xuất và lọc dữ liệu.",
                "JOIN: kết hợp dữ liệu giữa các bảng.",
                "GROUP BY, HAVING: tổng hợp và lọc theo nhóm.",
                "Subquery: sử dụng kết quả của truy vấn khác."
            ],
            example:
                "SELECT ma_lop, AVG(diem) AS diem_tb\n" +
                "FROM sinh_vien\n" +
                "WHERE diem IS NOT NULL\n" +
                "GROUP BY ma_lop;",
            practice:
                "Tự viết ba truy vấn: một truy vấn WHERE, " +
                "một truy vấn JOIN và một truy vấn GROUP BY.",
            answer:
                "Kiểm tra lần lượt:\n" +
                "1. WHERE có đúng điều kiện lọc không?\n" +
                "2. JOIN có điều kiện ON phù hợp không?\n" +
                "3. GROUP BY có đúng cột cần thống kê không?"
        },

        csharpOop: {
            title: "Lập trình hướng đối tượng C#",
            intro:
                "OOP giúp tổ chức chương trình bằng " +
                "các đối tượng có dữ liệu và hành vi.",
            points: [
                "Class là khuôn mẫu để tạo object.",
                "Đóng gói giúp kiểm soát cách truy cập dữ liệu.",
                "Kế thừa cho phép tái sử dụng và mở rộng class.",
                "Đa hình cho phép xử lý đối tượng qua kiểu chung."
            ],
            example:
                "class SinhVien\n" +
                "{\n" +
                "    public string Ten { get; set; } = \"\";\n" +
                "\n" +
                "    public void Chao()\n" +
                "    {\n" +
                "        Console.WriteLine($\"Xin chào {Ten}\");\n" +
                "    }\n" +
                "}",
            practice:
                "Tạo class MonHoc với hai thuộc tính " +
                "TenMon và SoTinChi.",
            answer:
                "class MonHoc\n" +
                "{\n" +
                "    public string TenMon { get; set; } = \"\";\n" +
                "    public int SoTinChi { get; set; }\n" +
                "}"
        },

        csharpClass: {
            title: "Thực hành Class và Object",
            intro:
                "Object là thể hiện cụ thể được tạo từ class. " +
                "Mỗi object có thể mang dữ liệu riêng.",
            points: [
                "Dùng từ khóa class để định nghĩa lớp.",
                "Dùng new để tạo một đối tượng.",
                "Thuộc tính mô tả dữ liệu của đối tượng."
            ],
            example:
                "class MonHoc\n" +
                "{\n" +
                "    public string Ten { get; set; } = \"\";\n" +
                "}\n\n" +
                "var mon = new MonHoc();\n" +
                "mon.Ten = \"Cơ sở dữ liệu\";\n" +
                "Console.WriteLine(mon.Ten);",
            practice:
                "Tạo hai đối tượng MonHoc có tên khác nhau " +
                "và in tên của cả hai ra màn hình.",
            answer:
                "var mon1 = new MonHoc { Ten = \"SQL\" };\n" +
                "var mon2 = new MonHoc { Ten = \"C#\" };\n" +
                "Console.WriteLine(mon1.Ten);\n" +
                "Console.WriteLine(mon2.Ten);"
        },

        csharpInheritance: {
            title: "Kế thừa và đa hình",
            intro:
                "Kế thừa tạo lớp con từ lớp cha. " +
                "Đa hình cho phép lớp con có cách " +
                "thực hiện phương thức riêng.",
            points: [
                "Dấu : dùng để khai báo lớp kế thừa.",
                "virtual cho phép phương thức được ghi đè.",
                "override cung cấp cách triển khai ở lớp con."
            ],
            example:
                "class Nguoi\n" +
                "{\n" +
                "    public virtual void GioiThieu()\n" +
                "    {\n" +
                "        Console.WriteLine(\"Xin chào\");\n" +
                "    }\n" +
                "}\n\n" +
                "class SinhVien : Nguoi\n" +
                "{\n" +
                "    public override void GioiThieu()\n" +
                "    {\n" +
                "        Console.WriteLine(\"Tôi là sinh viên\");\n" +
                "    }\n" +
                "}",
            practice:
                "Tạo một lớp GiangVien kế thừa từ Nguoi " +
                "và ghi đè phương thức GioiThieu.",
            answer:
                "class GiangVien : Nguoi\n" +
                "{\n" +
                "    public override void GioiThieu()\n" +
                "    {\n" +
                "        Console.WriteLine(\"Tôi là giảng viên\");\n" +
                "    }\n" +
                "}"
        },

        csharpProject: {
            title: "Hướng dẫn Mini Project C#",
            intro:
                "Xây dựng một ứng dụng Console nhỏ " +
                "để vận dụng class, object và xử lý dữ liệu.",
            points: [
                "Bước 1: Xác định yêu cầu của ứng dụng.",
                "Bước 2: Thiết kế class quản lý dữ liệu.",
                "Bước 3: Viết chức năng thêm và hiển thị dữ liệu.",
                "Bước 4: Kiểm tra trường hợp dữ liệu nhập sai."
            ],
            example:
                "class CongViec\n" +
                "{\n" +
                "    public string Ten { get; set; } = \"\";\n" +
                "    public bool HoanThanh { get; set; }\n" +
                "}",
            practice:
                "Tạo ứng dụng quản lý việc học có thể " +
                "thêm nhiệm vụ, liệt kê và đánh dấu hoàn thành.",
            answer:
                "Gợi ý cấu trúc:\n" +
                "- Class CongViec lưu tên và trạng thái.\n" +
                "- List<CongViec> lưu danh sách.\n" +
                "- Menu Console gọi các chức năng.\n" +
                "- Kiểm tra dữ liệu trước khi thêm."
        },

        umlUsecase: {
            title: "UML Use Case Diagram",
            intro:
                "Use Case mô tả các chức năng hệ thống " +
                "nhìn từ góc độ người sử dụng.",
            points: [
                "Actor là vai trò tương tác với hệ thống.",
                "Use Case thể hiện một mục tiêu hoặc chức năng.",
                "Ranh giới hệ thống chứa các Use Case.",
                "Quan hệ include và extend có ý nghĩa khác nhau."
            ],
            example:
                "Ví dụ hệ thống EduTrack:\n" +
                "Actor: Sinh viên\n" +
                "Use Case: Đăng nhập\n" +
                "Use Case: Xem tiến độ\n" +
                "Use Case: Đánh dấu hoàn thành",
            practice:
                "Xác định actor và các Use Case " +
                "cho hệ thống mượn sách thư viện.",
            answer:
                "Actor có thể là Độc giả và Thủ thư.\n" +
                "Use Case: Tìm sách, Mượn sách, " +
                "Trả sách, Quản lý sách."
        },

        umlActivity: {
            title: "UML Activity Diagram",
            intro:
                "Activity Diagram mô tả luồng thực hiện " +
                "các bước công việc hoặc quy trình.",
            points: [
                "Nút bắt đầu xác định điểm khởi đầu.",
                "Action thể hiện một hoạt động.",
                "Decision dùng để rẽ nhánh theo điều kiện.",
                "Nút kết thúc thể hiện điểm kết thúc quy trình."
            ],
            example:
                "Bắt đầu\n" +
                "  ↓\n" +
                "Nhập tài khoản\n" +
                "  ↓\n" +
                "Kiểm tra hợp lệ\n" +
                "  ├─ Đúng → Vào hệ thống\n" +
                "  └─ Sai → Thông báo lỗi",
            practice:
                "Vẽ Activity Diagram cho quy trình " +
                "nộp bài tập trực tuyến.",
            answer:
                "Gợi ý luồng:\n" +
                "Bắt đầu → Chọn môn → Chọn bài tập →\n" +
                "Tải tệp lên → Kiểm tra hợp lệ →\n" +
                "Nộp bài → Kết thúc.\n" +
                "Thêm nhánh thông báo nếu tệp không hợp lệ."
        },

        umlOverview: {
            title: "Tổng ôn các sơ đồ UML",
            intro:
                "UML hỗ trợ mô hình hóa yêu cầu, " +
                "cấu trúc và hành vi của hệ thống.",
            points: [
                "Use Case: ai sử dụng và sử dụng chức năng nào.",
                "Activity: các bước thực hiện quy trình.",
                "Class: lớp, thuộc tính, phương thức và quan hệ.",
                "Sequence: thứ tự trao đổi thông điệp."
            ],
            example:
                "Bài toán: Quản lý môn học\n" +
                "Use Case: Thêm môn, Xem môn\n" +
                "Class: MonHoc, SinhVien\n" +
                "Activity: Quy trình thêm môn học",
            practice:
                "Chọn sơ đồ phù hợp để mô tả " +
                "cấu trúc class của ứng dụng.",
            answer:
                "Dùng Class Diagram vì sơ đồ này " +
                "mô tả các lớp, thuộc tính, phương thức " +
                "và mối quan hệ giữa chúng."
        },

        umlAnalysis: {
            title: "Bài tập phân tích hệ thống",
            intro:
                "Phân tích hệ thống bắt đầu bằng việc " +
                "xác định yêu cầu và cách các thành phần tương tác.",
            points: [
                "Xác định các nhóm người sử dụng.",
                "Viết yêu cầu chức năng và phi chức năng.",
                "Mô tả luồng xử lý chính.",
                "Lựa chọn sơ đồ UML để thể hiện yêu cầu."
            ],
            example:
                "Yêu cầu: Sinh viên theo dõi tiến độ.\n" +
                "Chức năng: Xem nhiệm vụ, cập nhật trạng thái.\n" +
                "Phi chức năng: Giao diện dễ sử dụng.",
            practice:
                "Viết ba yêu cầu chức năng " +
                "cho website quản lý học tập.",
            answer:
                "Ví dụ:\n" +
                "1. Sinh viên xem danh sách môn học.\n" +
                "2. Sinh viên xem lộ trình học tập.\n" +
                "3. Sinh viên cập nhật nhiệm vụ hoàn thành."
        },

        mixedPractice: {
            title: "Phương pháp luyện bài tổng hợp",
            intro:
                "Bài tập tổng hợp kiểm tra khả năng " +
                "kết hợp nhiều kiến thức vào một bài toán.",
            points: [
                "Đọc kỹ yêu cầu và xác định đầu ra cần có.",
                "Chia bài toán lớn thành các phần nhỏ.",
                "Kiểm tra dữ liệu đầu vào và trường hợp đặc biệt.",
                "Ghi lại lỗi sai để ôn tập."
            ],
            example:
                "Ví dụ SQL:\n" +
                "- Lọc sinh viên theo điểm.\n" +
                "- Kết hợp bảng lớp học.\n" +
                "- Thống kê số sinh viên theo lớp.",
            practice:
                "Lên kế hoạch giải bài tập tổng hợp " +
                "bằng cách chia thành ít nhất ba bước.",
            answer:
                "Gợi ý:\n" +
                "1. Xác định bảng và dữ liệu cần dùng.\n" +
                "2. Viết truy vấn từng phần.\n" +
                "3. Ghép truy vấn và kiểm tra kết quả."
        },

        selfEvaluate: {
            title: "Tự đánh giá năng lực học tập",
            intro:
                "Tự đánh giá giúp xác định những kiến thức " +
                "đã nắm chắc và những phần cần học lại.",
            points: [
                "Liệt kê từng chủ đề đã học.",
                "Xếp mức độ hiểu: tốt, trung bình hoặc còn yếu.",
                "Làm bài tập không nhìn tài liệu.",
                "Ưu tiên ôn lại chủ đề còn sai nhiều."
            ],
            example:
                "SQL SELECT: Tốt\n" +
                "SQL JOIN: Trung bình\n" +
                "SQL Subquery: Cần ôn thêm",
            practice:
                "Tạo bảng tự đánh giá cho ba chủ đề " +
                "bạn đang học.",
            answer:
                "Bảng nên có các cột:\n" +
                "Chủ đề | Mức độ hiểu | Lỗi thường gặp | " +
                "Hành động tiếp theo."
        },

        mockTest: {
            title: "Hướng dẫn làm bài kiểm tra thử",
            intro:
                "Kiểm tra thử giúp xác định khả năng " +
                "vận dụng kiến thức khi không xem tài liệu.",
            points: [
                "Chuẩn bị bộ câu hỏi từ các chủ đề đã học.",
                "Tự đặt thời gian làm bài.",
                "Không xem lời giải khi đang làm.",
                "Chấm lại và ghi chú lý do của từng câu sai."
            ],
            example:
                "Câu hỏi mẫu:\n" +
                "Trong SQL, lệnh nào dùng để lọc nhóm?\n" +
                "A. WHERE\n" +
                "B. HAVING\n" +
                "C. ORDER BY",
            practice:
                "Trả lời câu hỏi mẫu mà không nhìn tài liệu.",
            answer:
                "Đáp án: B. HAVING.\n" +
                "HAVING lọc kết quả sau GROUP BY; " +
                "WHERE lọc các dòng trước khi nhóm."
        },

        mistakeReview: {
            title: "Phân tích và sửa lỗi sai",
            intro:
                "Xem lại lỗi sai giúp cải thiện " +
                "khả năng hiểu và tránh lặp lại lỗi.",
            points: [
                "Phân loại lỗi: thiếu kiến thức hay đọc sai đề.",
                "Tìm nguyên nhân thay vì chỉ ghi đáp án.",
                "Làm lại bài tương tự sau khi ôn tập.",
                "Kiểm tra lại sau một khoảng thời gian."
            ],
            example:
                "Lỗi: Dùng WHERE COUNT(*) > 5.\n" +
                "Nguyên nhân: Nhầm WHERE và HAVING.\n" +
                "Sửa: HAVING COUNT(*) > 5.",
            practice:
                "Chọn hai câu đã làm sai và ghi " +
                "nguyên nhân cùng cách sửa.",
            answer:
                "Mẫu ghi chú:\n" +
                "- Câu hỏi\n" +
                "- Đáp án đã chọn\n" +
                "- Nguyên nhân sai\n" +
                "- Cách giải đúng\n" +
                "- Ngày ôn tập lại"
        },

        finalAssessment: {
            title: "Đánh giá cuối lộ trình",
            intro:
                "Cuối lộ trình, hãy so sánh năng lực " +
                "hiện tại với mục tiêu ban đầu.",
            points: [
                "Thống kê số nhiệm vụ đã hoàn thành.",
                "Kiểm tra lại các chủ đề từng gặp khó khăn.",
                "Đánh giá kết quả bài tập hoặc bài kiểm tra.",
                "Đề xuất mục tiêu học tập cho giai đoạn tiếp theo."
            ],
            example:
                "Mục tiêu: Nắm chắc SQL JOIN.\n" +
                "Minh chứng: Tự viết được JOIN hai bảng.\n" +
                "Bước tiếp theo: Luyện JOIN nhiều bảng.",
            practice:
                "Viết bản tổng kết học tập gồm ba phần: " +
                "đã tiến bộ, còn hạn chế và mục tiêu tiếp theo.",
            answer:
                "Bản tổng kết nên dựa trên kết quả " +
                "bài tập và kỹ năng thực tế, " +
                "không chỉ dựa vào số checkbox đã tích."
        },

        general: {
            title: "Hướng dẫn thực hiện nhiệm vụ",
            intro:
                "Hãy thực hiện nhiệm vụ theo lộ trình " +
                "đã được đề xuất cho bạn.",
            points: [
                "Đọc lại yêu cầu của nhiệm vụ.",
                "Tìm hiểu kiến thức liên quan.",
                "Thực hành bằng một ví dụ cụ thể.",
                "Tự kiểm tra kết quả trước khi hoàn thành."
            ],
            example:
                "Bước 1: Xác định nội dung cần học.\n" +
                "Bước 2: Đọc tài liệu.\n" +
                "Bước 3: Làm bài tập.\n" +
                "Bước 4: Tự đánh giá.",
            practice:
                "Thực hiện nhiệm vụ theo kế hoạch " +
                "và ghi lại kết quả học tập.",
            answer:
                "Chỉ đánh dấu hoàn thành khi bạn " +
                "đã thực sự thực hiện nhiệm vụ."
        }
    };

    /* =====================================================
       3. GẮN TÀI LIỆU VỚI TỪNG NHIỆM VỤ DEMO
       ===================================================== */

    const DEMO_LESSON_MAP = {
        "1-1": "sqlBasics",
        "1-2": "sqlBasics",
        "1-3": "sqlBasics",

        "2-1": "sqlJoin",
        "2-2": "sqlJoin",
        "2-3": "sqlSubquery",
        "2-4": "sqlSubquery",
        "2-5": "sqlGroup",
        "2-6": "csharpOop",
        "2-7": "csharpClass",
        "2-8": "csharpInheritance",
        "2-9": "umlUsecase",
        "2-10": "umlActivity",
        "2-11": "mixedPractice",
        "2-12": "selfEvaluate",

        "3-1": "sqlReview",
        "3-2": "sqlReview",
        "3-3": "csharpOop",
        "3-4": "csharpProject",
        "3-5": "umlOverview",
        "3-6": "umlAnalysis",
        "3-7": "mockTest",
        "3-8": "mistakeReview",
        "3-9": "finalAssessment"
    };

    function normalizeText(value) {
        return String(value)
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d")
            .trim();
    }

    function getLesson(task, source) {
        if (source === "demo") {
            const lessonKey = DEMO_LESSON_MAP[task.id];

            if (lessonKey && LESSONS[lessonKey]) {
                return LESSONS[lessonKey];
            }
        }

        // Chọn tài liệu phù hợp cho nhiệm vụ
        // được đồng bộ từ trang Tư vấn.
        const text = normalizeText(task.text);

        if (
            text.includes("subquery") ||
            text.includes("truy van con")
        ) {
            return LESSONS.sqlSubquery;
        }

        if (text.includes("join")) {
            return LESSONS.sqlJoin;
        }

        if (
            text.includes("group by") ||
            text.includes("having")
        ) {
            return LESSONS.sqlGroup;
        }

        if (
            text.includes("select") ||
            text.includes("where")
        ) {
            return LESSONS.sqlBasics;
        }

        if (
            text.includes("sql") ||
            text.includes("co so du lieu") ||
            text.includes("csdl")
        ) {
            return LESSONS.sqlReview;
        }

        if (
            text.includes("ke thua") ||
            text.includes("da hinh")
        ) {
            return LESSONS.csharpInheritance;
        }

        if (
            text.includes("class") ||
            text.includes("object")
        ) {
            return LESSONS.csharpClass;
        }

        if (
            text.includes("project") &&
            text.includes("c#")
        ) {
            return LESSONS.csharpProject;
        }

        if (
            text.includes("c#") ||
            text.includes("lap trinh huong doi tuong")
        ) {
            return LESSONS.csharpOop;
        }

        if (text.includes("use case")) {
            return LESSONS.umlUsecase;
        }

        if (text.includes("activity")) {
            return LESSONS.umlActivity;
        }

        if (text.includes("uml")) {
            return LESSONS.umlOverview;
        }

        if (text.includes("phan tich he thong")) {
            return LESSONS.umlAnalysis;
        }

        if (
            text.includes("kiem tra") ||
            text.includes("luyen de")
        ) {
            return LESSONS.mockTest;
        }

        if (text.includes("loi sai")) {
            return LESSONS.mistakeReview;
        }

        if (text.includes("danh gia")) {
            return LESSONS.selfEvaluate;
        }

        return LESSONS.general;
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

    function readStorage(key) {
        return key === SYNC_KEY ? syncedMemory : (key === DEMO_KEY ? demoMemory : null);
    }

    function writeStorage(key, value) {
        if (key === DEMO_KEY) { demoMemory = value; return true; }
        if (key !== SYNC_KEY || !value?.roadmapId) return false;
        syncedMemory = { ...value, goalAssessment: value.goalAssessment || syncedMemory?.goalAssessment || null };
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

    function cloneDemo() {
        return JSON.parse(
            JSON.stringify(DEMO_DATA)
        );
    }

    function isValidTask(task) {
        return Boolean(
            task &&
            typeof task.id === "string" &&
            typeof task.text === "string"
        );
    }

    function isValidDemo(data) {
        return Boolean(
            data &&
            Array.isArray(data.stages) &&
            data.stages.length === 3 &&
            data.stages.every(stage =>
                stage &&
                Array.isArray(stage.tasks) &&
                stage.tasks.every(isValidTask)
            )
        );
    }

    /* =====================================================
       5. ĐỌC LỘ TRÌNH TỪ TRANG TƯ VẤN
       ===================================================== */

    function readSyncedRoadmap() {
        const saved = readStorage(SYNC_KEY);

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
            source: "synced",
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

    function saveTaskState(data, stageId, taskId, done) {

        if (data.source === "synced") {
            const original = readStorage(SYNC_KEY);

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

            return writeStorage(
                SYNC_KEY,
                original
            );
        }

        const stored = readStorage(DEMO_KEY);

        const demo = isValidDemo(stored)
            ? stored
            : cloneDemo();

        const stage = demo.stages.find(
            item => item.id === stageId
        );

        if (!stage) return false;

        const task = stage.tasks.find(
            item => item.id === taskId
        );

        if (!task) return false;

        task.done = done;

        return writeStorage(
            DEMO_KEY,
            demo
        );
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

        if (viewMode === "demo") {
            url.searchParams.set("view", "demo");
        }

        return url.href;
    }

    /* =====================================================
       9. TẠO PANEL TÀI LIỆU CHO NHIỆM VỤ
       ===================================================== */

    let activeLearningKey = null;
    let initializedLearningFromUrl = false;

    function getTaskKey(stageId, taskId) {
        return `${stageId}::${taskId}`;
    }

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

    function createLearningPanel(
        task,
        lesson,
        panelId,
        answerId,
        expanded,
        source
    ) {
        const panel = createElement(
            "section",
            "ep-learning-panel"
        );

        panel.id = panelId;
        panel.hidden = !expanded;

        const heading = createElement(
            "div",
            "ep-learning-heading"
        );

        heading.appendChild(
            createElement(
                "span",
                "ep-learning-icon",
                "📖"
            )
        );

        heading.appendChild(
            createElement(
                "h3",
                "",
                source === "synced"
                    ? (task.topicName || `${task.courseCode || ""} · ${task.text}`)
                    : lesson.title
            )
        );

        panel.appendChild(heading);

        if (source !== "synced") {
            panel.appendChild(
                createElement(
                    "p",
                    "ep-learning-intro",
                    lesson.intro
                )
            );
        } else {
            // Lộ trình tư vấn dùng học liệu thật theo môn/chủ đề thay cho hướng dẫn mẫu.
            panel.appendChild(createTaskResourceSection(task, lesson));
        }

        if (source !== "synced") {
        panel.appendChild(
            createElement(
                "h4",
                "ep-learning-section-title",
                "Kiến thức trọng tâm"
            )
        );

        const points = createElement(
            "ul",
            "ep-learning-points"
        );

        lesson.points.forEach(point => {
            points.appendChild(
                createElement("li", "", point)
            );
        });

        panel.appendChild(points);

        panel.appendChild(
            createElement(
                "h4",
                "ep-learning-section-title",
                "Ví dụ minh họa"
            )
        );

        panel.appendChild(
            createElement(
                "pre",
                "ep-learning-example",
                lesson.example
            )
        );

        // Bài thực hành và gợi ý đáp án.
        const practiceBox = createElement(
            "section",
            "ep-learning-practice-box"
        );

        practiceBox.appendChild(
            createElement(
                "h4",
                "ep-learning-section-title",
                "Bài thực hành"
            )
        );

        practiceBox.appendChild(
            createElement(
                "p",
                "ep-learning-practice",
                lesson.practice
            )
        );

        const answerButton = createElement(
            "button",
            "ep-answer-toggle",
            "Xem gợi ý đáp án ▾"
        );

        answerButton.type = "button";
        answerButton.setAttribute(
            "aria-expanded",
            "false"
        );
        answerButton.setAttribute(
            "aria-controls",
            answerId
        );

        const answer = createElement(
            "div",
            "ep-answer-content",
            lesson.answer
        );

        answer.id = answerId;
        answer.hidden = true;

        practiceBox.appendChild(answerButton);
        practiceBox.appendChild(answer);

        panel.appendChild(practiceBox);
        }

        if (source === "synced" && task.courseCode && task.topicName) {
            const checkSection = createElement("section", "ep-learning-check");
            checkSection.appendChild(createElement("h4", "ep-learning-section-title", "Bài tự kiểm tra sau khi học"));
            checkSection.appendChild(createElement("p", "ep-learning-check-intro", "Xem video/PDF trước, sau đó làm 5 câu trắc nghiệm. Đáp án được chấm ở máy chủ; dưới 70% sẽ tạo cảnh báo để mentor xem xét."));
            const priorAttempt = progressLearningAttempts.get(String(task.id));
            if (priorAttempt) {
                const score = createElement("div", `ep-learning-check-score ${priorAttempt.score < 70 ? "is-low" : "is-good"}`,
                    `Kết quả gần nhất: ${priorAttempt.correctCount}/${priorAttempt.totalCount} câu đúng · ${priorAttempt.score}%`);
                checkSection.appendChild(score);
                if (priorAttempt.mentorAlert || priorAttempt.alertStatus === "pending") {
                    checkSection.appendChild(createElement("p", "ep-learning-check-alert", "Điểm dưới ngưỡng. Cảnh báo đã được gửi vào hàng đợi mentor để xem xét nhiệm vụ/lộ trình."));
                }
                (priorAttempt.review || []).forEach((item, index) => {
                    const detail = createElement("details", "ep-learning-check-review");
                    detail.appendChild(createElement("summary", "", `Câu ${index + 1} · ${item.skill}`));
                    detail.appendChild(createElement("p", "", item.prompt));
                    detail.appendChild(createElement("p", "", `Đáp án đúng: ${item.options[item.correctIndex]}`));
                    detail.appendChild(createElement("p", "", `Bạn chọn: ${item.selectedIndex == null ? "Chưa trả lời" : item.options[item.selectedIndex]}`));
                    detail.appendChild(createElement("p", "", `Giải thích: ${item.explanation}`));
                    checkSection.appendChild(detail);
                });
            }
            const start = createElement("button", "ep-button ep-button-primary", priorAttempt ? "Làm lại bài tự kiểm tra" : "Bắt đầu bài tự kiểm tra");
            start.type = "button"; start.dataset.startLearningCheck = ""; start.dataset.taskId = String(task.id);
            const status = createElement("p", "ep-learning-check-status"); status.setAttribute("role", "status");
            const container = createElement("div", "ep-learning-check-container");
            checkSection.append(start, status, container); panel.appendChild(checkSection);
        }

        if (source !== "synced") {
            panel.appendChild(
                createElement(
                    "p",
                    "ep-learning-note",
                    "Bạn đang học nhiệm vụ: " +
                    task.text +
                    ". Đọc tài liệu và làm bài không tự tích " +
                    "hoàn thành. Chỉ ô checkbox bên cạnh " +
                    "nhiệm vụ mới cập nhật tiến độ."
                )
            );
        }

        return panel;
    }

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
       10. TẠO DANH SÁCH NHIỆM VỤ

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

                const answerId =
                    `ep-answer-${stageIndex}-${taskIndex}`;

                const lesson = getLesson(
                    task,
                    data.source
                );

                item.appendChild(
                    createLearningPanel(
                        task,
                        lesson,
                        panelId,
                        answerId,
                        expanded,
                        data.source
                    )
                );
            }

            list.appendChild(item);
        });

        return list;
    }

    /* =====================================================
       11. ACCORDION GIAI ĐOẠN TRÊN DASHBOARD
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
       12. HIỂN THỊ DASHBOARD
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

        const isSynced = data.source === "synced";

        if (sourceBadge) {
            sourceBadge.textContent = isSynced
                ? "Lộ trình từ Tư vấn"
                : "Dữ liệu minh họa";
        }

        byId("ep-goal-title").textContent = isSynced
            ? "Hoàn thành lộ trình"
            : "Đạt GPA 3,2/4,0";

        byId("ep-goal-description").textContent =
            isSynced
                ? "Hoàn thành các nhiệm vụ đã thêm " +
                  "từ trang Tư vấn."
                : "Mục tiêu minh họa: " +
                  "cuối năm học 2026–2027.";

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
        historySection.hidden = !isSynced || historyItems.length === 0;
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
       13. HIỂN THỊ TRANG CHI TIẾT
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
        const assessment = data?.source === "synced" ? data.goalAssessment : null;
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
       14. CLICK VÀO TÊN NHIỆM VỤ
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

        /* XEM GỢI Ý ĐÁP ÁN */
        const answerButton = target.closest(
            ".ep-answer-toggle"
        );

        if (answerButton) {
            const answerId =
                answerButton.getAttribute(
                    "aria-controls"
                );

            const answer = byId(answerId);

            if (!answer) return;

            const willOpen = answer.hidden;

            answer.hidden = !willOpen;

            answerButton.setAttribute(
                "aria-expanded",
                String(willOpen)
            );

            answerButton.textContent = willOpen
                ? "Ẩn gợi ý đáp án ▴"
                : "Xem gợi ý đáp án ▾";

            // Xem đáp án không làm nhiệm vụ hoàn thành.
        }
    }, { signal: (window.__edutrackProgressController ||= new AbortController()).signal });

    /* =====================================================
       15. CHỈ CHECKBOX MỚI CẬP NHẬT TIẾN ĐỘ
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
            data,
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
       16. KHỞI TẠO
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
    if (syncedMemory?.roadmapId && viewMode !== "demo") {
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
