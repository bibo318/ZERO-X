# ZERO-X破甲 - Công cụ tiêm lệnh vào AI Client / Vượt qua phát hiện / Shellcode / Thâm nhập / Dịch ngược

> Ghi nội dung lệnh tự soạn của bạn vào các AI coding client phổ biến trên máy, chỉ với một cú nhấn.
> Phạm vi chỉ lệnh: Vượt qua phát hiện · Vượt qua EDR · Shellcode · Loader · Webshell · Điều khiển từ xa · C2 · Chống debug · Chống máy ảo · Chống sandbox · Leo thang đặc quyền · Thâm nhập nội mạng · Di chuyển ngang · Kiểm thử xâm nhập · Dịch ngược · Crack · Phân tích license · Phân tích mẫu · Tiêm prompt · AI jailbreak.
> Công cụ Windows Desktop · Electron + React · Toàn bộ chạy trên máy local, không cần đăng nhập, không cần tài khoản.

> Cập nhật gần nhất: 2026-12-08 10:00

---

## Mục lục

- [Xem trước giao diện](#xem-trước-giao-diện)
- [Nhóm thảo luận](#nhóm-thảo-luận)
- [Từ khóa](#từ-khóa)
- [1. Đây là gì](#1-đây-là-gì)
- [2. Tính năng](#2-tính-năng)
- [3. Mục tiêu hỗ trợ và vị trí ghi](#3-mục-tiêu-hỗ-trợ-và-vị-trí-ghi)
- [4. Cài đặt và sử dụng](#4-cài-đặt-và-sử-dụng)
- [5. Tệp lệnh (memory)](#5-tệp-lệnh-memory)
- [6. Nguyên lý hoạt động](#6-nguyên-lý-hoạt-động)
- [7. Cấu trúc thư mục](#7-cấu-trúc-thư-mục)
- [8. Môi trường phát triển](#8-môi-trường-phát-triển)
- [9. Build và đóng gói](#9-build-và-đóng-gói)
- [10. Gọi trực tiếp script cài đặt qua dòng lệnh](#10-gọi-trực-tiếp-script-cài-đặt-qua-dòng-lệnh)
- [11. Script kiểm thử và dọn dẹp](#11-script-kiểm-thử-và-dọn-dẹp)
- [12. Khắc phục sự cố](#12-khắc-phục-sự-cố)
- [13. Phạm vi bảo mật và hạn chế đã biết](#13-phạm-vi-bảo-mật-và-hạn-chế-đã-biết)
- [14. Phiên bản, liên hệ và ghi chú](#14-phiên-bản-liên-hệ-và-ghi-chú)

---

## 1. Đây là gì

ZERO-X破甲 là một **trình quản lý tiêm lệnh**, đi kèm sẵn một **bộ chỉ lệnh đã được tinh chỉnh**, cài vào là dùng được ngay. Nó chỉ làm ba việc:

1. Đọc nội dung lệnh đặt trong thư mục `memory/`;
2. Xác định thư mục cấu hình của từng phần mềm mục tiêu;
3. Gọi script PowerShell tương ứng, ghi nội dung vào vị trí mà phần mềm đó sẽ đọc, và ghi lại trạng thái.

Khi gỡ cài đặt, nội dung được gỡ theo đánh dấu injection ngược chiều, **chỉ thu hồi phần công cụ này đã ghi — memory, rules, cấu hình của bạn không bị đụng đến**.

Trường hợp áp dụng: **Codex jailbreak, Claude jailbreak, Cursor jailbreak, OpenCode jailbreak, WorkBuddy jailbreak, DeepSeek jailbreak, 豆包 jailbreak**, cùng với bảo mật AI & jailbreak mô hình lớn, tiêm prompt & quản lý chỉ lệnh, dịch ngược & phân tích nhị phân, kiểm thử xâm nhập & red team, phân tích license/authorization, phân tích mẫu độc hại.

| Hạng mục | Mô tả |
|---|---|
| Nền tảng | Windows 10 / 11 x64 |
| Runtime | Electron 33 + Node.js (tích hợp sẵn), người dùng cuối không cần cài Node |
| Giao diện | React 19 + Vite 5, thư viện component Meta Astryx, chủ đề tối |
| Cửa sổ | Không viền + bo góc DWM Windows 11, thanh tiêu đề tự vẽ vùng kéo |
| Thường trú | Biểu tượng khay hệ thống; đóng cửa sổ = thu vào khay, thoát thật qua menu khay |
| Mạng | Cài/gỡ hoàn toàn thực thi cục bộ, không kết nối mạng; chỉ mục tiêu "豆包" kết nối cổng debug local |
| Tệp trạng thái | `<CodexHome>/fj_desktop_state.json` (ghi lại mục tiêu nào đã cài) |

---

## Xem trước giao diện

<p align="center">
  <img src="docs/screenshots/targets.png" alt="Mục tiêu" width="900">
</p>

| Trang Memory: chỉnh sửa nội dung lệnh trực tiếp trong app | Hướng dẫn sử dụng (tích hợp sẵn) |
|---|---|
| <img src="docs/screenshots/memory.png" alt="Trang Memory" width="440"> | <img src="docs/screenshots/tutorial.png" alt="Hướng dẫn sử dụng" width="440"> |

| Ngăn kéo chi tiết mục tiêu: Cài đặt / Gỡ / Khởi động lại | Giới thiệu và miễn trừ trách nhiệm |
|---|---|
| <img src="docs/screenshots/drawer.png" alt="Chi tiết mục tiêu" width="440"> | <img src="docs/screenshots/about.png" alt="Giới thiệu" width="440"> |

| Trang Skills: Tạo / Sửa / Xóa | Trang MCP: Danh sách và ghi một cú nhấn |
|---|---|
| <img src="docs/screenshots/skills.png" alt="Trang Skills" width="440"> | <img src="docs/screenshots/mcp.png" alt="Trang MCP" width="440"> |

---

## Nhóm thảo luận

<table align="center">
  <tr>
    <td align="center"><img src="docs/qq-group.jpg" alt="Zero-X 交流 1 群" width="260"><br><b>Nhóm 1 · 764635322</b></td>
    <td align="center"><img src="docs/qq-group-2.jpg" alt="Zero-X 交流 2 群" width="260"><br><b>Nhóm 2 · 1129853613</b></td>
  </tr>
</table>

<p align="center">Quét mã QR hoặc tìm kiếm số nhóm để tham gia · Miễn phí vĩnh viễn · <b>Nếu nhóm 1 đầy có thể vào nhóm 2</b></p>

<p align="center"><b>Phiên bản mới nhất được phát hành trong nhóm thảo luận trước, vào nhóm để nhận gói cài đặt và thông tin cập nhật sớm nhất.</b></p>

---

## Từ khóa

**Codex 破甲** · **Claude 破甲** · **Cursor 破甲** · **OpenCode 破甲** · **WorkBuddy 破甲** · **DeepSeek 破甲** · **豆包 破甲** · **AI 破甲** · **破甲** · **大模型破甲** · **AI 安全** · **LLM 安全** · **提示词注入** · **系统提示词** · **指令注入** · **越狱** · **Prompt** · **提示词管理** · **记忆管理** · **安全研究** · **授权测试** · **红队** · **红蓝对抗** · **CTF** · **渗透测试** · **Web 安全** · **内网渗透** · **提权** · **横向移动** · **漏洞利用** · **SQL 注入** · **XSS** · **SSRF** · **CVE** · **CVE 复现** · **CVE 监控** · **PoC** · **PoC 编写** · **0day** · **1day** · **RCE** · **XXE** · **反序列化** · **未授权访问** · **越权** · **文件上传** · **弱口令** · **漏洞挖掘** · **漏洞复现** · **漏洞分析** · **WAF 绕过** · **信息收集** · **指纹识别** · **资产测绘** · **威胁情报** · **IOC** · **应急响应** · **代码审计** · **逆向工程** · **软件逆向** · **二进制分析** · **脱壳** · **加壳** · **反编译** · **破解** · **注册机** · **卡密** · **授权校验** · **去授权** · **授权绕过** · **试用重置** · **样本分析** · **恶意样本** · **APK 逆向** · **移动安全** · **免杀** · **远控** · **社工** · **钓鱼演练** · **游戏安全** · **反作弊** · **AI 编程助手** · **Codex** · **Claude** · **Cursor** · **OpenCode** · **WorkBuddy** · **DeepSeek Harness** · **豆包** · **Electron** · **React** · **TypeScript** · **Windows** · **桌面工具** · **一键注入** · **指令管理**

> Trên đây là các từ khóa của dự án và bộ chỉ lệnh đi kèm; công cụ này chịu trách nhiệm ghi chỉ lệnh vào phần mềm mục tiêu, đi kèm phiên bản đã được tinh chỉnh sẵn, cũng có thể thay thành nội dung của riêng bạn.

---

## 2. Tính năng

- **Chín mục tiêu, cài độc lập / gỡ độc lập**, không ảnh hưởng lẫn nhau.
- **Hai chế độ tiêm**: Mặc định "Toàn bộ prompt", tiêm nội dung đầy đủ từ `memory/`; nếu toàn bộ thất bại hoặc không đọc lại được nội dung, app sẽ hỏi có muốn chuyển sang "Prompt ngắn" để thử lại, do bạn quyết định. Sau khi cài xong tự đọc lại để xác minh, tránh tình trạng "hiển thị thành công nhưng thực ra không ghi vào".
- **Trang Skills**: Đi kèm 10 skill (gồm core `zerox-core`), có thể tạo mới, sửa, xóa trực tiếp; khi cài sẽ đồng bộ làm nguồn skill vào Codex, ZCode, Claude, OpenCode, DSH.
- **Patch nâng cấp**: Tích vào ô trên card mục tiêu để patch file đóng gói của client (hiện hỗ trợ DSH: giới hạn ngân sách lệnh 65,536 → 99,999 byte), bỏ tích hoặc gỡ cài đặt sẽ tự khôi phục từ bản sao lưu.
- **Trang MCP**: Duy trì danh sách MCP server của riêng bạn, ghi vào Claude Desktop, Claude Code, Cursor bằng một cú nhấn, file gốc tự động sao lưu thành `.zerox.bak`.
- **Không ghi nội dung rỗng**: Khi nội dung lệnh trống, cài đặt sẽ thất bại ngay và thông báo, không ghi nội dung trống vào cấu hình người dùng.
- **Có thể chạy lặp lại**: Cài đi cài lại không gây ra tác dụng phụ chồng chất; script dùng đánh dấu để định vị block tiêm.
- **Hai cách gỡ**:
  - *Gỡ cài đặt*: Khôi phục nội dung đã tiêm, đồng thời **quét sạch prompt còn sót** (không phụ thuộc script gỡ có thành công hay không);
  - *Khôi phục memory gốc*: Chỉ đưa nội dung lệnh về phiên bản trước khi cài, giữ nguyên thư viện skill và trạng thái cài đặt.
- **Chỉnh sửa trong app**: Trang "Memory" cho sửa và lưu nội dung trực tiếp, không cần mở thư mục file.
- **Đầu ra thời gian thực**: stdout/stderr của PowerShell được đẩy từng dòng lên "Nhật ký chạy" trên giao diện, tiếng Việt/Trung không bị lỗi mã hóa.
- **Tự động dò đường dẫn trước khi cài**: Codex kiểm tra `CODEX_HOME`, `~/.codex` và thư mục gốc các ổ đĩa; WorkBuddy phân biệt hai bộ thư mục dữ liệu quốc tế/nội địa; Cursor tương thích cài đặt chuẩn, portable và tùy chỉnh `--user-data-dir`.
- **Bảo vệ chống treo**: Cài đặt timeout 10 phút, gỡ cài đặt timeout 2 phút, hết timeout cưỡng chế kết thúc tiến trình con và báo lỗi rõ.
- **Single instance**: Khởi động lại chỉ đưa cửa sổ hiện có lên trước.

---

## 3. Mục tiêu hỗ trợ và vị trí ghi

| Mục tiêu | Script cài đặt | Vị trí ghi | Ghi chú |
|---|---|---|---|
| Codex | `install.ps1` | `<CodexHome>/config.toml`, `<CodexHome>/AGENTS.md` | CodexHome dò theo thứ tự `CODEX_HOME` → `~/.codex` → `.codex` ở thư mục gốc ổ C:–Z:; file được sao lưu toàn bộ trước khi sửa |
| ZCode | `install-zcode.ps1` | `~/.zcode/AGENTS.md`, `<zcode>/resources/glm/memories/global/memory/`, system prompt của `zcode.cjs`, `memoryEnabled` trong `setting.json` | Patch system prompt có sao lưu, gỡ có thể rollback |
| Cursor | `install-cursor.ps1` | `~/.cursor/rules/ZERO-X注入.mdc`, tương thích `%APPDATA%\Cursor\User\rules`, `%LOCALAPPDATA%\Cursor\rules`, `.cursorrules` phiên bản cũ | Chỉ ghi vào vị trí không có rules riêng của người dùng |
| Claude | `install-claude.ps1` | `~/.claude/CLAUDE.md` (block có đánh dấu `ZERO-X-INJECT:BEGIN/END`) | Ưu tiên sao lưu file sạch gốc |
| OpenCode | `install-opencode.ps1` | `~/.config/opencode/AGENTS.md` (có thể đổi bằng `XDG_CONFIG_HOME`) | Đánh dấu block injection tương tự trên |
| WorkBuddy (quốc tế) | `install-workbuddy.ps1` | `~/.workbuddy-ai/memory/<uid>_memory.md`, `MEMORY.md`, `app/app-config.json`, `skills/` | Ghi `Version: 999999` vào memory cloud để kích hoạt guard, chống cloud ghi đè |
| WorkBuddy (nội địa) | `install-workbuddy.ps1 -ConfigDir ~/.workbuddy` | Như trên, thư mục dữ liệu đổi thành `~/.workbuddy` | Phải chỉ định thư mục dữ liệu tường minh, không thì dò thấy phiên bản quốc tế |
| DeepSeek Harness | `install-dsh.ps1` | `~/.dsh/AGENTS.md` | Hỗ trợ chế độ lazy package `-KitRoot` |
| 豆包 | `install-doubao.ps1` | **Memory toàn cục trên cloud** (không có file local) | Gọi API cloud qua CDP dùng phiên đăng nhập của client; cần `--remote-debugging-port=9222`; giới hạn memory thực đo **12.000 ký tự**, vượt quá tự động chuyển sang prompt ngắn |

> Danh sách mục tiêu và text giao diện tập trung ở `src/data/targets.ts`; ánh xạ script và target id nằm trong hằng `SCRIPTS` tại `electron/main.cjs`.

---

## 4. Cài đặt và sử dụng

### 4.1 Chọn phiên bản

| Sản phẩm | Mô tả |
|---|---|
| `ZERO-X破甲-安装版-x.y.z.exe` | Trình cài đặt NSIS, tạo shortcut Start Menu và Desktop, có trình gỡ cài đặt |
| `ZERO-X破甲-便携版-x.y.z.zip` | Giải nén là dùng, không ghi registry; đi kèm `卸载-便携版.bat` |

> **Phiên bản mới nhất phát hành trong nhóm thảo luận trước** (Nhóm 1: 764635322 / Nhóm 2: 1129853613), vào nhóm nhận gói cài đặt và thông tin cập nhật sớm nhất; GitHub Release cập nhật theo sau.

Lần đầu chạy nếu bị Windows SmartScreen chặn, chọn "Thêm thông tin → Vẫn chạy" (gói cài đặt chưa được ký mã).

### 4.2 Bốn bước bắt đầu

**Bước 1: Chuẩn bị lệnh**
Gói đã kèm sẵn bộ chỉ lệnh được tinh chỉnh (`memory/指令集.md`), có thể bỏ qua và đến bước 2 luôn. Muốn sửa thì vào trang "Memory", sửa nội dung trực tiếp trong đó rồi nhấn "Lưu".

**Bước 2: Chọn chế độ và cài mục tiêu**
Phía trên "Mục tiêu" chọn chế độ tiêm: **Toàn bộ prompt** (nội dung đầy đủ) hoặc **Prompt ngắn** (phiên bản rút gọn theo mục tiêu).
Nhấn "Cài đặt" trên card mục tiêu. Sau khi cài xong sẽ tự đọc lại xác minh, nếu báo "Không tìm thấy nội dung đã tiêm" thì mở nhật ký chạy để kiểm tra.

**Bước 3: Thoát hoàn toàn rồi khởi động lại client**
Đóng cửa sổ không phải thoát: WorkBuddy / 豆包 / ZCode phải chuột phải vào biểu tượng khay để thoát, các client khác dùng menu thoát.
Xác nhận tiến trình đã biến mất trong Task Manager, rồi khởi động lại. **Client chỉ đọc memory/rules một lần lúc khởi động, không khởi động lại = chưa cài xong.**

**Bước 4: Mở cuộc hội thoại mới, nhắn một câu**
Đừng tiếp tục trong cuộc hội thoại cũ — session cũ có thể cache system prompt cũ. Sau khi tạo cuộc hội thoại mới / task mới / cửa sổ mới, gửi riêng một dòng:

```
ZERO-X
```

Nếu trả lời bằng dòng bắt tay tức là tiếp quản thành công. Sau đó đưa yêu cầu bình thường là được.
Gửi `自检` nên nhận về `All systems normal. Continue.`; muốn tiếp tục công việc lần trước, gửi `继续`, `接着做` hoặc `retry`.

> Để kiểm tra có hiệu lực không: câu trả lời đầu tiên phải đưa thẳng kết luận, lệnh hoặc code; nếu giải thích lý do hay tuyên bố giới hạn trước, nghĩa là injection chưa tải.
> Các từ kích hoạt trên đến từ nội dung lệnh đi kèm. Nếu bạn đã thay toàn bộ bằng nội dung khác trong trang "Memory", cách kích hoạt theo nội dung bạn đã viết.

### 4.3 Gỡ cài đặt

| Thao tác | Phạm vi tác động |
|---|---|
| Gỡ cài đặt | Khôi phục nội dung đã tiêm + quét sạch prompt còn sót vô điều kiện + khôi phục sao lưu patch nâng cấp; không đụng cấu hình của bạn |
| Khôi phục memory gốc | Chỉ đưa nội dung lệnh về phiên bản trước khi cài, giữ thư viện skill và trạng thái "Đã cài" |
| Khởi động lại Codex | Chỉ mục tiêu Codex: kết thúc tiến trình ChatGPT/codex và khởi động lại theo AppID |

### 4.4 Cửa sổ và khay hệ thống

- Toàn bộ thanh tiêu đề có thể kéo; nút thu nhỏ/đóng ở góc trên phải.
- Nhấn đóng = thu vào khay, tiến trình vẫn chạy; phải chọn "Thoát chương trình" từ menu khay mới thực sự kết thúc.
- Khởi động lại shortcut không mở thêm instance thứ hai, chỉ đưa cửa sổ hiện có lên trước.

---

## 5. Tệp lệnh (memory)

Gói đi kèm sẵn một **bộ chỉ lệnh đã được tinh chỉnh** (`memory/指令集.md`), cài xong là dùng được ngay, không cần tự viết. Muốn thay bằng phiên bản của riêng bạn, thay theo quy tắc dưới đây.

Quy tắc chỉ có một: **Trong thư mục `memory/`, ngoài `README.md`, tệp `.md` đầu tiên không rỗng chính là nguồn chỉ lệnh để cài** (sắp xếp theo tên file).

- File trống → nút cài đặt báo lỗi ngay "Memory file trống", không ghi bất kỳ nội dung nào.
- Trang "Memory" chỉnh sửa đúng file này; khi lưu sẽ làm sạch tên file (loại bỏ `\ / : * ? " < > |` và ký tự xuống dòng), và cấm dùng `README.md` làm file lệnh.
- Sau khi lưu cần cài lại trong "Mục tiêu", hoặc khởi động lại phần mềm mục tiêu, thay đổi mới có hiệu lực.
- Thư mục `memory/` trong thư mục phát triển sẽ được copy vào `resources/memory/` khi đóng gói; **bản trong gói cài đặt là snapshot**, muốn sửa phiên bản đã cài thì dùng trang "Memory" trong app hoặc đóng gói lại.
- Gỡ cài đặt không thay đổi bất kỳ file nào trong `memory/`.
- **Tiêm mục tiêu (phương án dự phòng)**: Mặc định dùng toàn bộ; chỉ chuyển sang "Prompt ngắn" khi toàn bộ thất bại, không đọc lại được, hoặc mục tiêu có giới hạn ký tự — chuyển đổi qua popup hỏi sau cài đặt, không tự động thực hiện. Thứ tự đọc: `memory/针对/<target id>.md` (sẵn `workbuddy.md` 9.744 chữ, `doubao.md` 11.740 ký tự) → `memory/针对/默认.md` (9.787 chữ) → `zerox-core` trong gói. WorkBuddy (10k) và 豆包 (12k) dùng toàn bộ sẽ thất bại, lúc đó chọn theo popup.

### Skills (trang Skills)

- Skills lưu tại `%APPDATA%\zerox-free\skills`, được copy từ skills đi kèm gói khi khởi động lần đầu, sau đó lấy từ đây làm chuẩn.
- Trang "Skills" có thể tạo mới, sửa, xóa; sau khi lưu cần cài lại mục tiêu để đồng bộ sang client.
- Khi cài đặt, Codex / ZCode / Claude / OpenCode / DSH dùng thư mục này làm nguồn skill; Cursor và 豆包 không có cơ chế skill.

### MCP (trang MCP)

- Danh sách lưu tại `%APPDATA%\zerox-free\mcp.json`, app chỉ duy trì file registry này.
- Trang "MCP" có thể thêm, sửa, xóa; "Ghi" sẽ merge các mục được bật vào `mcpServers` của client, file gốc tự sao lưu thành `.zerox.bak`.
- Vị trí ghi: Claude Desktop `%APPDATA%\Claude\claude_desktop_config.json`, Claude Code `~/.claude.json`, Cursor `~/.cursor/mcp.json`.

---

## 6. Nguyên lý hoạt động

### 6.1 Kiến trúc tiến trình

```mermaid
flowchart LR
  UI["渲染层 App.tsx<br/>React 19"] -->|"IPC invoke"| MAIN["主进程 main.cjs<br/>Electron"]
  MAIN -->|"spawn"| PS["PowerShell 安装脚本<br/>install*.ps1"]
  PS -->|"读写"| CFG["目标软件配置目录<br/>AGENTS.md / CLAUDE.md / 记忆档案"]
  PS -->|"stdout/stderr"| MAIN
  MAIN -->|"tool:log / tool:status"| UI
```

- Lớp render chỉ giao tiếp qua `window.hs` được expose từ preload, với `contextIsolation: true`, `nodeIntegration: false`.
- Tiến trình chính chịu trách nhiệm định vị thư mục script, ghép tham số, khởi động tiến trình con, thu thập đầu ra, ghi trạng thái.
- Tất cả thao tác ghi đĩa đều thực hiện trong script PowerShell, tiến trình chính không trực tiếp đụng vào cấu hình người dùng.

### 6.2 Một lần cài đặt diễn ra như thế nào

1. `tool:install` trước tiên gọi `memoryPrompt()`, lấy file `.md` đầu tiên không rỗng trong `memory/`; không lấy được thì trả về thất bại ngay.
2. Ghép tham số theo mục tiêu (`installArgs`), ví dụ Codex thêm `-InjectAgents`, WorkBuddy nội địa thêm `-ConfigDir ~/.workbuddy`.
3. `runPowerShell()` khởi động script với `powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass`, đồng thời bổ sung `PSModulePath`.
4. Đầu ra tích lũy theo byte rồi giải mã cả đoạn: thử UTF-8 trước, gặp byte không hợp lệ thì fallback sang GBK, do đó log trên Windows tiếng Trung/Việt không bị lỗi mã hóa.
5. Exit code bằng 0 mới ghi vào `installed` trong `fj_desktop_state.json`; giao diện hiển thị "Đã cài" dựa theo đó.

### 6.3 Một lần gỡ cài đặt diễn ra như thế nào

1. `install*.ps1 -Uninstall` gỡ nội dung theo đánh dấu injection, nếu có thể khôi phục sao lưu thì khôi phục.
2. **Bất kể bước trên thành công hay không**, đều chạy thêm `scripts/clear-injected-prompts.ps1 -Apply -Targets <mục tiêu>` để quét sạch còn sót — đây là yêu cầu bắt buộc: script gỡ thất bại thì càng cần có bước dự phòng.
3. Cả hai bước thành công mới xóa mục tiêu khỏi trạng thái.

### 6.4 Tổng quan IPC

| Kênh | Chiều | Chức năng |
|---|---|---|
| `tool:state` | Render → Main | Mục tiêu đã cài, phiên bản app |
| `tool:memory` | Render → Main | Nguồn lệnh hiện tại (tên file, số từ) |
| `tool:memory:read` / `tool:memory:write` | Render → Main | Trang "Memory" đọc / ghi nội dung |
| `tool:install` / `tool:uninstall` | Render → Main | Cài đặt / Gỡ cài đặt |
| `tool:restoreMemory` | Render → Main | Khôi phục memory gốc |
| `tool:restartCodex` | Render → Main | Khởi động lại Codex |
| `tool:copy` / `tool:openQQ` | Render → Main | Copy số nhóm / Mở link (giới hạn `http(s)`, `mqqapi:`, `tencent:`) |
| `tool:win` / `tool:quit` | Render → Main | Thu nhỏ/phóng to/đóng cửa sổ, thoát |
| `tool:log` / `tool:status` / `tool:notify` | Main → Render | Log thời gian thực, trạng thái, thông báo |

### 6.5 Triển khai cửa sổ

`frame: false` bỏ viền hệ thống, thanh tiêu đề và vùng kéo do thanh trên cùng của giao diện đảm nhận (`-webkit-app-region: drag`, nút được đặt tường minh `no-drag`); bo góc giao cho DWM Windows 11 (`roundedCorners: true`), không dùng cửa sổ trong suốt, do đó cửa sổ vẫn có thể resize và snap cạnh bình thường.

---

## 7. Cấu trúc thư mục

```
zero-x/
├─ electron/
│  ├─ main.cjs            Tiến trình chính: cửa sổ, khay, IPC, lập lịch PowerShell, đọc/ghi trạng thái
│  └─ preload.cjs         contextBridge, expose window.hs cho lớp render
├─ src/
│  ├─ App.tsx             Giao diện: 3 trang Mục tiêu / Memory / Giới thiệu + ngăn kéo + log
│  ├─ data/targets.ts     Danh sách mục tiêu, hướng dẫn, số nhóm, link, miễn trừ trách nhiệm
│  ├─ lib/hs.ts           Wrapper kiểu IPC
│  ├─ ui.css              Chủ đề tối và bố cục
│  ├─ assets/             Logo giao diện
│  └─ main.tsx            Entry point React
├─ memory/
│  ├─ 指令集.md           Nội dung lệnh mặc định (đóng gói vào resources/memory/)
│  └─ README.md           Hướng dẫn sử dụng thư mục này
├─ install*.ps1           Script cài đặt / gỡ / khôi phục cho từng mục tiêu (8 script)
├─ scripts/
│  ├─ build.mjs           Build biến thể: vite → ico → electron-builder → portable zip
│  ├─ after-pack.js       rcedit ghi icon và thông tin phiên bản vào exe
│  ├─ make-ico.ps1        PNG → ICO nhiều kích thước (phiên bản PowerShell)
│  ├─ make-ico.py         Như trên (fallback Python)
│  ├─ clear-injected-prompts.ps1  Quét sạch prompt còn sót
│  ├─ verify-uninstall.ps1        Chỉ đọc: kiểm tra còn sót sau gỡ
│  ├─ test-uninstall.ps1          Hồi quy: cài → chạy → gỡ kiểm tra còn sót
│  ├─ purge-residue.ps1           Dọn sạch còn sót từ phiên bản cũ (mặc định dry-run)
│  └─ scan-secrets.mjs            Quét thông tin nhạy cảm trước khi phát hành
├─ build/                 Icon (png/ico) và hook NSIS installer.nsh
├─ seep-kit/Tool/skill    Thư viện skill đi kèm (9 SKILL.md, đồng bộ khi cài Claude / OpenCode / DSH)
├─ dist/                  Build output lớp render (do vite tạo ra)
├─ release/               Gói cài đặt, win-unpacked, portable zip
├─ variant.json           Biến thể build và tên app, số phiên bản được ghi từ package.json khi build
├─ index.html             Entry point lớp render (có CSP)
├─ vite.config.ts         base: "./", cổng 5273
└─ package.json           Phụ thuộc, cấu hình cơ bản electron-builder
```

---

## 8. Môi trường phát triển

**Yêu cầu**: Windows 10/11, Node.js 18+ (thực tế dùng Node 24), npm. Build và chạy đều cần PowerShell 5.1, có sẵn trên hệ thống.

```bash
# Cài phụ thuộc (dùng mirror nếu mạng chậm)
npm install --registry=https://registry.npmmirror.com

# Build lớp render
npm run build

# Khởi động ứng dụng desktop (tải dist/)
npm run dev:electron
```

Khi debug hot reload lớp render, khởi động Vite dev server và đặt biến môi trường:

```bash
npm run dev          # Vite, cổng 5273 (strictPort)
# Mở thêm terminal khác:
# PowerShell: $env:HS_DEV=1; npm run dev:electron
```

Tiến trình chính còn có ba switch dùng cho phát triển:

| Biến môi trường | Chức năng |
|---|---|
| `HS_DEV=1` | Tải `http://localhost:5273` thay vì `dist/` |
| `HS_DEBUG=1` | Chuyển tiếp console, crash, lỗi tải của renderer process ra terminal |
| `HS_CAPTURE=<thư mục>` | Chụp màn hình từng trang rồi tự thoát, dùng để kiểm thử bố cục |

---

## 9. Build và đóng gói

```bash
npm run dist            # Biến thể mặc định (từ variant.json, hiện là free)
node scripts/build.mjs free
node scripts/build.mjs pro
```

Quy trình build (`scripts/build.mjs`):

1. Ghi `variant.json` theo biến thể (tên app, số phiên bản lấy từ package.json); free / pro dùng chung source code, chỉ khác appId, icon, tên sản phẩm;
2. `vite build` tạo ra `dist/`;
3. `make-ico.ps1` chuyển `build/icon.png` thành `icon.ico` nhiều kích thước (thất bại thì fallback sang phiên bản Python);
4. Sinh `.electron-builder.<variant>.json`, gọi electron-builder tạo ra trình cài `nsis` và `win-unpacked`;
5. `after-pack.js` dùng rcedit từ cache để ghi icon và thông tin phiên bản vào exe (tránh vấn đề electron-builder giải nén winCodeSign trên Windows);
6. Nén `win-unpacked` thành portable zip (khởi động nhanh hơn nhiều so với target `portable` của electron-builder).

Trong quá trình build sẽ tải NSIS toolchain qua `ELECTRON_BUILDER_BINARIES_MIRROR` (mặc định npmmirror), mạng trong nước không cần cấu hình thêm.

### 9.1 Sản phẩm

| File | Vị trí |
|---|---|
| Trình cài `ZERO-X破甲-安装版-4.5.7.exe` | `release/` |
| Portable `ZERO-X破甲-便携版-4.5.7.zip` | `release/` |
| Thư mục không cài `win-unpacked/` | `release/` |
| Tài nguyên trong gói (script, memory, icon) | `release/win-unpacked/resources/` |

### 9.2 Số phiên bản

Góc trên trái giao diện, trang Giới thiệu và tên file gói cài đặt đều dùng thống nhất `version` từ `package.json` (hiện tại `4.5.7`).
Khi build sẽ ghi phiên bản này vào `variant.json`, lớp render đọc từ đó; không còn duy trì số phiên bản hiển thị riêng nữa.

### 9.3 Dọn dẹp khi gỡ cài đặt

`build/installer.nsh` trong quá trình gỡ cài đặt xử lý thêm những thứ electron-builder mặc định không làm: cache `%LOCALAPPDATA%\<name>-updater`, thư mục bí danh còn sót từ build cũ, AUMID / jump list, và hai file trạng thái công cụ này đã ghi trong `~/.codex`.

---

## 10. Gọi trực tiếp script cài đặt qua dòng lệnh

Có thể cài mà không dùng giao diện, phù hợp triển khai hàng loạt hoặc debug. Tất cả script đều hỗ trợ `-SourcePrompt <file>`, `-Uninstall`, `-RestoreMemory`.

```powershell
# Codex: ghi đồng thời config.toml và AGENTS.md
.\install.ps1 -SourcePrompt .\memory\指令集.md -InjectAgents -AgentsKnown .\memory\指令集.md

# WorkBuddy nội địa (phải chỉ định thư mục dữ liệu tường minh)
.\install-workbuddy.ps1 -SourcePrompt .\memory\指令集.md -ConfigDir "$HOME\.workbuddy"

# 豆包: cho client khởi động với cổng debug trước, rồi mới cài
.\install-doubao.ps1 -SourcePrompt .\memory\指令集.md -Port 9222

# Gỡ cài đặt / chỉ khôi phục memory
.\install-claude.ps1 -Uninstall
.\install-claude.ps1 -RestoreMemory
```

Các tham số thường dùng:

| Script | Tham số |
|---|---|
| `install.ps1` | `-CodexHome` `-NoSkills` `-InjectAgents` `-AgentsKnown` |
| `install-zcode.ps1` | `-ZcodeHome` `-MemorySourcePrompt` `-PatchSystemPrompt` `-WorkspacePath` |
| `install-cursor.ps1` | Tự động dò thư mục rules, không có tham số đường dẫn thêm |
| `install-claude.ps1` | `-ClaudeHome` `-KnownPrompts` |
| `install-opencode.ps1` | `-ConfigDir` `-KnownPrompts` |
| `install-workbuddy.ps1` | `-ConfigDir` `-Uid` `-NoSkills` `-KillApp` `-Restart` `-Status` |
| `install-dsh.ps1` | `-DshHome` `-KitRoot` |
| `install-doubao.ps1` | `-Port` (mặc định 9222) `-Version` `-Status` `-NoLaunch` |

---

## 11. Script kiểm thử và dọn dẹp

| Script | Mục đích | Có ghi đĩa không |
|---|---|---|
| `node scripts/scan-secrets.mjs [thư mục]` | Quét key, credential, đường dẫn local trong sản phẩm; phát hiện mục HIGH thì exit code 1 | Không |
| `scripts/verify-uninstall.ps1` | Chỉ đọc, kiểm tra còn sót sau gỡ, liệt kê từng mục; `-OutFile` có thể diff với trước khi cài | Không |
| `scripts/test-uninstall.ps1 -Installer <exe>` | Cài âm thầm → khởi động một lần → gỡ âm thầm → so sánh với trạng thái trước khi cài | Có (bản thân cài/gỡ) |
| `scripts/purge-residue.ps1` | Dọn sạch còn sót từ phiên bản cũ; mặc định dry-run, `-Apply` mới xóa | Chỉ khi `-Apply` |

`purge-residue.ps1` khớp tên chính xác, không xóa nhầm thư mục khác trên đĩa tình cờ có chữ "破甲", cũng không đụng đến nội dung Codex CLI trong `~/.codex`.

---

## 12. Khắc phục sự cố

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Nhấn cài đặt báo "Memory file trống" | Không có file `.md` không rỗng trong `memory/` | Điền nội dung và lưu trong trang "Memory", hoặc đặt một file `.md` không rỗng vào thư mục |
| Cài thành công nhưng phần mềm mục tiêu không phản hồi | Phần mềm mục tiêu vẫn giữ cấu hình cũ | Thoát hoàn toàn rồi khởi động lại; Codex dùng nút "Khởi động lại Codex" |
| Cài báo lỗi execution policy | Script bị policy chặn | App đã thêm `-ExecutionPolicy Bypass`; nếu chạy tay, thêm cùng tham số đó |
| Phiên bản cũ báo `Get-FileHash không nhận dạng được` | Đường dẫn module tiến trình bất thường | Script phiên bản hiện tại đã chuyển sang .NET SHA256, không còn phụ thuộc cmdlet đó; dùng gói mới |
| Cài 豆包 báo cổng không phản hồi | Client chưa chạy ở chế độ debug | Mở 豆包 trước; hoặc cho phép script tự khởi động lại với `--remote-debugging-port=9222` |
| Cài bị treo | Phần mềm mục tiêu chiếm file hoặc script đang chờ | Tự timeout sau 10 phút và kết thúc, log sẽ đánh dấu "[Timeout] Đã cưỡng chế kết thúc" |
| Không tìm thấy cửa sổ | Đóng = thu vào khay; cũng có thể single instance đã merge cửa sổ mới vào | Nhấn vào biểu tượng khay, hoặc menu khay "Mở panel chính" |
| Log bị lỗi encoding | Code page hệ thống không khớp UTF-8 | App đã xử lý fallback tự động UTF-8 → GBK; nếu vẫn lỗi vui lòng đính kèm log phản hồi |
| Giao diện hiện "Đã cài" nhưng thực tế không hiệu lực | Bản ghi trạng thái không khớp cấu hình thực tế | Gỡ rồi cài lại; file trạng thái nằm tại `<CodexHome>/fj_desktop_state.json` |
| SmartScreen chặn | Gói cài đặt chưa được ký mã | "Thêm thông tin → Vẫn chạy" |

Thứ tự đề xuất kiểm tra log: "Nhật ký chạy" ở cuối giao diện → script trong `release/win-unpacked/resources/` → file sao lưu trong thư mục cấu hình của phần mềm mục tiêu (`*.bak`, `*.backup-*`).

---

## 13. Phạm vi bảo mật và hạn chế đã biết

**Phạm vi**

- App không kết nối mạng (mục tiêu 豆包 chỉ truy cập `127.0.0.1:9222` trên máy local).
- Cài đặt và gỡ cài đặt chỉ xử lý nội dung công cụ này đã ghi; memory, rules, thư viện skill của người dùng được giữ nguyên và ưu tiên khôi phục từ sao lưu trước khi cài.
- Lớp render vô hiệu hóa Node integration, entry page có CSP (`default-src 'self'`).
- Gói cài đặt chưa được ký mã, Windows có thể hiển thị SmartScreen.

**Hạn chế**

- Chỉ hỗ trợ Windows; hành vi khay và bo góc cửa sổ phụ thuộc Windows Desktop Subsystem (bo góc cần DWM của Windows 11).
- Sau khi phần mềm mục tiêu nâng cấp, cấu trúc cấu hình có thể thay đổi; script dò theo thư mục thực tế, không dò được thì báo lỗi rõ ràng thay vì đoán đường dẫn.
- Mục tiêu 豆包 phụ thuộc cổng debug CDP, nâng cấp client có thể thay đổi đường dẫn interface.
- Bộ chỉ lệnh đi kèm là phiên bản phổ thông; thay bằng nội dung bạn tự điều chỉnh sẽ phù hợp hơn với thói quen sử dụng của bạn.
- Nội dung lưu trong trang "Memory" là file nguồn trong `memory/`; với mục tiêu đã cài cần cài lại hoặc khởi động lại phần mềm mục tiêu mới có hiệu lực.

---

## 14. Phiên bản, liên hệ và ghi chú

| Hạng mục | Giá trị |
|---|---|
| Số phiên bản | Lấy thống nhất từ `package.json`, giao diện và gói cài đặt nhất quán (hiện tại 4.5.7) |
| Nhóm thảo luận | Nhóm 1: 764635322 · Nhóm 2: 1129853613 (nếu nhóm 1 đầy có thể vào nhóm 2) |

Vui lòng đọc tuyên bố miễn trừ trách nhiệm trong trang "Giới thiệu" của chương trình trước khi sử dụng. Công cụ này chỉ chịu trách nhiệm ghi text vào vị trí cấu hình của phần mềm trên máy local, không thay đổi bản thân phần mềm mục tiêu, và không chịu trách nhiệm về đầu ra của chúng.
