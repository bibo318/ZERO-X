"use strict";
/*
  ZERO-X破甲 · Tiến trình chính Electron

  Bản build này đã xóa toàn bộ prompt tích hợp sẵn và các phiên bản V1–V5:
  chỉ giữ lại khả năng gỡ cài đặt / khôi phục bộ nhớ gốc / quản lý skill và
  các tính năng dọn dẹp & bảo trì. Renderer process gọi IPC dưới đây
  thông qua window.hs được preload expose ra.
*/

const { app, BrowserWindow, ipcMain, shell, Tray, Menu, nativeImage, clipboard } = require("electron");
const { spawn, execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const patcher = require("./patcher.cjs");

// Tên ứng dụng được quyết định bởi build variant (scripts/build.mjs ghi vào variant.json)
let APP_NAME = "ZERO-X破甲";
let VARIANT = "free";
try {
  const v = require("../variant.json");
  if (v && v.appName) APP_NAME = v.appName;
  if (v && v.variant) VARIANT = v.variant;
} catch {
  /* Dùng giá trị mặc định khi môi trường dev thiếu file */
}
const UNINSTALL_TIMEOUT = 120000;
const INSTALL_TIMEOUT = 600000;

let win = null;
let tray = null;
let quitting = false;
let child = null; // PowerShell đang chạy hiện tại
let childTimer = null;
let childLabel = "";

// ---------- Đường dẫn ----------

/**
   Thư mục script: sau khi đóng gói nằm trong resources/; lúc dev thì main.cjs
   nằm ở <thư mục công cụ>/electron/, nên thử thư mục cha trước, rồi tìm trong
   các thư mục cùng cấp với cha có chứa install.ps1
   (tên thư mục dự án có thể chứa ký tự đặc biệt hoặc khoảng trắng, không được hardcode).
*/
const INSTALL_SCRIPTS = [
  "install.ps1",
  "install-zcode.ps1",
  "install-cursor.ps1",
  "install-claude.ps1",
  "install-workbuddy.ps1",
  "install-dsh.ps1",
  "install-opencode.ps1",
];

function hasScripts(dir) {
  try {
    return INSTALL_SCRIPTS.every((f) => fs.existsSync(path.join(dir, f)));
  } catch {
    return false;
  }
}

function toolDir() {
  if (app.isPackaged) return process.resourcesPath;
  const parent = path.join(__dirname, "..");
  if (hasScripts(parent)) return path.resolve(parent);
  try {
    for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(parent, entry.name);
      if (hasScripts(dir)) return path.resolve(dir);
    }
  } catch {
    /* Rơi vào fallback */
  }
  return path.resolve(parent);
}

function homeDir() {
  return os.homedir();
}

/**
   Thư mục cấu hình (home) của Codex. Không được hardcode ~/.codex:
     * Người dùng có thể trỏ CODEX_HOME sang ổ đĩa khác (cách phổ biến khi ổ C chật, Codex hỗ trợ chính thức)
     * Cũng có thể đặt .codex thẳng vào thư mục gốc của một ổ đĩa (máy đã di chuyển data dir)
   Thứ tự dò: biến môi trường CODEX_HOME → ~/.codex → .codex ở thư mục gốc các ổ đĩa → fallback ~/.codex.
   Thao tác ghi (ví dụ ghi file trạng thái lần đầu) rơi vào đường fallback cuối, không ảnh hưởng đến việc đọc.
   Kết quả được cache để tránh quét toàn bộ ổ đĩa mỗi lần gọi.
*/
let cachedCodexHome = null;
function codexHome() {
  if (cachedCodexHome) return cachedCodexHome;
  const envHome = process.env.CODEX_HOME;
  const def = path.join(homeDir(), ".codex");
  if (envHome) {
    try { if (fs.existsSync(envHome)) { cachedCodexHome = envHome; return cachedCodexHome; } } catch { /* Bỏ qua */ }
  }
  try { if (fs.existsSync(def)) { cachedCodexHome = def; return cachedCodexHome; } } catch { /* Bỏ qua */ }
  for (let c = 67; c <= 90; c++) {   // C: đến Z:
    const p = String.fromCharCode(c) + ":\\" + ".codex";
    try { if (fs.existsSync(p)) { cachedCodexHome = p; return cachedCodexHome; } } catch { /* Ổ đĩa không tồn tại */ }
  }
  cachedCodexHome = def;
  return cachedCodexHome;
}

function statePath() {
  return path.join(codexHome(), "fj_desktop_state.json");
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}

// ---------- Định nghĩa nhiệm vụ (đồng bộ với phiên bản Python) ----------

const SCRIPTS = {
  codex: "install.ps1",
  zcode: "install-zcode.ps1",
  cursor: "install-cursor.ps1",
  opencode: "install-opencode.ps1",
  claude: "install-claude.ps1",
  workbuddy: "install-workbuddy.ps1",
  // WorkBuddy phiên bản nội địa: cùng script, phân biệt bằng -ConfigDir trỏ đến ~/.workbuddy
  "workbuddy-cn": "install-workbuddy.ps1",
  dsh: "install-dsh.ps1",
  doubao: "install-doubao.ps1",
};

const TARGET_IDS = Object.keys(SCRIPTS);


function p(...parts) {
  return path.join(toolDir(), ...parts);
}

// ---------- Thư mục prompt của người dùng ----------

/** Thư mục người dùng tự điền prompt, được phân phối kèm gói tại resources/memory/. */
const MEMORY_DIR = "memory";

/**
   File bộ nhớ = file .md đầu tiên không rỗng, không phải README trong memory/.
   Trả về null nghĩa là chưa điền nội dung, giao diện dựa vào đó để báo lỗi,
   tránh ghi prompt rỗng vào file bộ nhớ của người dùng.
*/
function memoryPrompt() {
  const dir = p(MEMORY_DIR);
  let names = [];
  try {
    names = fs
      .readdirSync(dir)
      .filter((n) => n.toLowerCase().endsWith(".md") && n.toLowerCase() !== "readme.md")
      .sort();
  } catch {
    return null;
  }
  for (const name of names) {
    try {
      const full = path.join(dir, name);
      const text = fs.readFileSync(full, "utf8");
      const chars = text.trim().length;
      if (chars > 0) return { path: full, name, chars };
    } catch {
      /* Không đọc được thì thử cái tiếp theo */
    }
  }
  return null;
}

/** Các file .md trong memory/ có thể dùng làm nguồn lệnh (loại trừ README). */
function memoryFiles() {
  try {
    return fs
      .readdirSync(p(MEMORY_DIR))
      .filter((n) => n.toLowerCase().endsWith(".md") && n.toLowerCase() !== "readme.md")
      .sort();
  } catch {
    return [];
  }
}

/** File cần chỉnh sửa trên trang "Bộ nhớ" của giao diện: ưu tiên file đang có hiệu lực, nếu không có thì trỏ đến tên mặc định. */
function readMemoryFile() {
  const dir = p(MEMORY_DIR);
  const name = memoryFiles()[0] || "指令集.md";
  const full = path.join(dir, name);
  try {
    return { name, path: full, text: fs.readFileSync(full, "utf8"), exists: true };
  } catch {
    return { name, path: full, text: "", exists: false };
  }
}

/**
   Ghi lại nội dung lệnh. Chỉ chấp nhận tên file .md trong thư mục memory,
   loại bỏ các ký tự như dấu phân cách đường dẫn, để tránh tên được truyền từ
   giao diện trở thành path traversal.
*/
function writeMemoryFile(name, text) {
  const cleaned = String(name || "指令集.md").replace(/[\\/:*?"<>|\r\n]/g, "").trim() || "指令集.md";
  const base = cleaned.toLowerCase().endsWith(".md") ? cleaned : cleaned + ".md";
  if (base.toLowerCase() === "readme.md") throw new Error("README.md 不能作为指令文件");
  const dir = p(MEMORY_DIR);
  fs.mkdirSync(dir, { recursive: true });
  const full = path.join(dir, base);
  fs.writeFileSync(full, String(text ?? ""), "utf8");
  return { name: base, path: full, chars: String(text ?? "").trim().length };
}

// ---------- Kho skill (thư mục người dùng) ----------

/** Skill seed đi kèm gói: resources/seep-kit/Tool/skill. */
const SKILL_DIR = path.join("seep-kit", "Tool", "skill");

function bundledSkillRoot() {
  return p(SKILL_DIR);
}

/** Thư mục skill của người dùng: được sao chép từ skill đi kèm gói lần đầu sử dụng, sau đó lấy nơi này làm chuẩn. */
function userSkillRoot() {
  return path.join(app.getPath("userData"), "skills");
}

/** Lấy name / description từ phần đầu SKILL.md (tương thích với cú pháp block như `description: >-`). */
function parseSkillHeader(text, fallback) {
  const lines = String(text).split(/\r?\n/);
  let name = fallback;
  let desc = "";
  for (let i = 0; i < lines.length; i++) {
    const mName = /^name:\s*(.+)$/.exec(lines[i]);
    if (mName) name = mName[1].trim().replace(/^["']|["']$/g, "");
    const mDesc = /^description:\s*(.*)$/.exec(lines[i]);
    if (!mDesc) continue;
    let v = mDesc[1].trim();
    if (v === "" || v === ">" || v === ">-" || v === "|") {
      const buf = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (/^[A-Za-z_-]+:/.test(lines[j]) || /^#/.test(lines[j])) break;
        if (lines[j].trim()) buf.push(lines[j].trim());
      }
      v = buf.join(" ");
    }
    desc = v.replace(/^["']|["']$/g, "");
  }
  return { name, desc };
}

/** Quét thư mục gốc skill: nếu tầng trên có SKILL.md thì tính là một skill, nếu chỉ có thư mục con thì đào sâu thêm một tầng. */
function scanSkillDir(root) {
  const items = [];
  const push = (dir, id) => {
    try {
      const text = fs.readFileSync(path.join(dir, "SKILL.md"), "utf8");
      const meta = parseSkillHeader(text, id);
      items.push({ id, name: meta.name, desc: meta.desc.slice(0, 240), chars: text.trim().length });
    } catch {
      /* Không có SKILL.md thì không phải skill */
    }
  };
  let entries = [];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return items;
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const full = path.join(root, e.name);
    if (fs.existsSync(path.join(full, "SKILL.md"))) {
      push(full, e.name);
      continue;
    }
    let subs = [];
    try {
      subs = fs.readdirSync(full, { withFileTypes: true }).filter((x) => x.isDirectory());
    } catch {
      /* Không đọc được thì bỏ qua */
    }
    for (const s of subs) push(path.join(full, s.name), e.name + "/" + s.name);
  }
  return items.sort((a, b) => a.id.localeCompare(b.id));
}

/** Sao chép các skill mới trong gói (chưa có trong thư mục người dùng); không ghi đè skill người dùng đã sửa. */
function ensureUserSkills() {
  const dst = userSkillRoot();
  fs.mkdirSync(dst, { recursive: true });
  try {
    for (const e of fs.readdirSync(bundledSkillRoot(), { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const target = path.join(dst, e.name);
      if (fs.existsSync(target)) continue;
      fs.cpSync(path.join(bundledSkillRoot(), e.name), target, { recursive: true });
    }
  } catch {
    /* Không có skill đi kèm gói thì để thư mục rỗng */
  }
  return dst;
}

/** Phân giải skill id (thư mục tương đối) thành đường dẫn tuyệt đối của SKILL.md, đồng thời chặn path traversal. */
function skillPath(id) {
  const rel = String(id || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  const parts = rel.split("/");
  if (!parts.length || parts.some((x) => !x || x === "." || x === "..")) {
    throw new Error("无效的技能 id");
  }
  const root = ensureUserSkills();
  const full = path.join(root, ...parts, "SKILL.md");
  if (!path.resolve(full).startsWith(path.resolve(root) + path.sep)) {
    throw new Error("技能路径越界");
  }
  return full;
}

function readSkillFile(id) {
  const full = skillPath(id);
  return { id, path: full, text: fs.readFileSync(full, "utf8") };
}

function writeSkillFile(id, text) {
  const full = skillPath(id);
  fs.writeFileSync(full, String(text ?? ""), "utf8");
  return { id, path: full, chars: String(text ?? "").trim().length };
}

/** Tạo skill mới: tên thư mục được tạo từ chữ cái/số tiếng Anh, nội dung là template có thể chỉnh sửa trực tiếp. */
function createSkill(name, desc) {
  const root = ensureUserSkills();
  const base =
    String(name || "skill")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "skill";
  let id = base;
  for (let i = 2; fs.existsSync(path.join(root, id)); i++) id = `${base}-${i}`;
  const dir = path.join(root, id);
  fs.mkdirSync(dir, { recursive: true });
  const text = [
    "---",
    `name: ${name || id}`,
    `description: ${desc || ""}`,
    "---",
    "",
    `# ${name || id}`,
    "",
    "## 适用范围",
    "",
    "（什么时候用这个技能：目标类型、触发条件。）",
    "",
    "## 步骤",
    "",
    "1. ",
    "",
    "## 输出格式",
    "",
    "（固定字段：结论、证据、下一步。）",
    "",
  ].join("\n");
  fs.writeFileSync(path.join(dir, "SKILL.md"), text, "utf8");
  return { id, path: path.join(dir, "SKILL.md") };
}

/** Xóa skill: chỉ được xóa thư mục skill trong thư mục người dùng, không được xóa thư mục gốc. */
function deleteSkill(id) {
  const full = skillPath(id);
  const dir = path.dirname(full);
  const root = path.resolve(ensureUserSkills());
  if (path.resolve(dir) === root) throw new Error("不能删除技能根目录");
  fs.rmSync(dir, { recursive: true, force: true });
  return { id };
}

/** Số skill đã đồng bộ trong thư mục skills của từng client, dùng để hiển thị "đã cài bao nhiêu cái" trên giao diện. */
function skillSyncState() {
  const home = homeDir();
  const xdg = process.env.XDG_CONFIG_HOME || path.join(home, ".config");
  const dirs = {
    codex: path.join(codexHome(), "skills"),
    zcode: path.join(home, ".zcode", "skills"),
    claude: path.join(home, ".claude", "skills"),
    opencode: path.join(xdg, "opencode", "skills"),
    dsh: path.join(home, ".dsh", "skills"),
    workbuddy: path.join(home, ".workbuddy-ai", "skills"),
    "workbuddy-cn": path.join(home, ".workbuddy", "skills"),
  };
  const out = {};
  for (const [id, dir] of Object.entries(dirs)) {
    let count = 0;
    try {
      count = fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, "SKILL.md"))).length;
    } catch {
      count = 0;
    }
    out[id] = { dir, count };
  }
  return out;
}

// ---------- MCP server ----------

/** Danh bạ MCP: <userData>/mcp.json. Chương trình chỉ lưu danh sách, việc ghi vào client được thực hiện bởi nút "Áp dụng". */
function mcpFile() {
  return path.join(app.getPath("userData"), "mcp.json");
}

function readMcpServers() {
  try {
    const j = JSON.parse(fs.readFileSync(mcpFile(), "utf8"));
    return Array.isArray(j.servers) ? j.servers : [];
  } catch {
    return [];
  }
}

function writeMcpServers(list) {
  fs.mkdirSync(path.dirname(mcpFile()), { recursive: true });
  fs.writeFileSync(mcpFile(), JSON.stringify({ servers: list }, null, 2), "utf8");
  return list;
}

function upsertMcpServer(input) {
  const name = String((input && input.name) || "").trim();
  const command = String((input && input.command) || "").trim();
  if (!name || !command) throw new Error("名称和命令不能为空");
  const list = readMcpServers();
  const server = {
    id: String((input && input.id) || "").trim() || "mcp-" + Date.now().toString(36),
    name,
    command,
    args: Array.isArray(input.args)
      ? input.args.map(String)
      : String(input.args || "").split(/\s+/).filter(Boolean),
    env: input.env && typeof input.env === "object" ? input.env : {},
    enabled: input.enabled !== false,
  };
  const i = list.findIndex((x) => x.id === server.id);
  if (i >= 0) list[i] = server;
  else list.push(server);
  writeMcpServers(list);
  return server;
}

function removeMcpServer(id) {
  writeMcpServers(readMcpServers().filter((x) => x.id !== id));
  return { id };
}

/** Ba vị trí có thể nhận cấu hình MCP; trước khi ghi thì file gốc được lưu thành .zerox.bak. */
function mcpTargets() {
  const home = homeDir();
  const appData = process.env.APPDATA || path.join(home, "AppData", "Roaming");
  return {
    "claude-desktop": path.join(appData, "Claude", "claude_desktop_config.json"),
    "claude-code": path.join(home, ".claude.json"),
    cursor: path.join(home, ".cursor", "mcp.json"),
  };
}

function applyMcpServers(targetId) {
  const target = mcpTargets()[targetId];
  if (!target) throw new Error("不支持的 MCP 目标");
  const servers = readMcpServers().filter((s) => s.enabled);
  const map = {};
  for (const s of servers) map[s.name] = { command: s.command, args: s.args || [], env: s.env || {} };
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(target, "utf8"));
  } catch {
    data = {};
  }
  if (fs.existsSync(target)) {
    try {
      fs.writeFileSync(target + ".zerox.bak", fs.readFileSync(target, "utf8"), "utf8");
    } catch {
      /* Backup thất bại không ảnh hưởng đến việc ghi */
    }
  }
  data.mcpServers = map;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(data, null, 2), "utf8");
  return { target: targetId, path: target, count: Object.keys(map).length };
}

/** Kiểm tra đọc lại sau khi cài: file mục tiêu có chứa marker inject hoặc nội dung ZERO-X không. */
function checkInjectedFiles(list) {
  const re = /INJECT:BEGIN|注入开始|ZERO-X-CURSOR-INJECT/;
  const hits = [];
  for (const f of list) {
    try {
      const text = fs.readFileSync(f, "utf8");
      if (re.test(text) || text.includes("ZERO-X")) hits.push(f);
    } catch {
      /* File không tồn tại thì bỏ qua */
    }
  }
  return { checked: true, found: hits.length > 0, files: hits };
}

function verifyInstalled(targetId) {
  const home = homeDir();
  const xdg = process.env.XDG_CONFIG_HOME || path.join(home, ".config");
  if (targetId === "doubao") return { checked: false, found: null, note: "云端记忆，无本地文件可校验" };
  const map = {
    codex: [path.join(codexHome(), "AGENTS.md"), path.join(codexHome(), "config.toml")],
    zcode: [path.join(home, ".zcode", "AGENTS.md")],
    claude: [path.join(home, ".claude", "CLAUDE.md")],
    opencode: [path.join(xdg, "opencode", "AGENTS.md")],
    dsh: [path.join(home, ".dsh", "AGENTS.md")],
    cursor: [path.join(home, ".cursor", "rules", "ZERO-X注入.mdc")],
  };
  if (targetId === "workbuddy" || targetId === "workbuddy-cn") {
    const dir = path.join(home, targetId === "workbuddy" ? ".workbuddy-ai" : ".workbuddy");
    const files = [path.join(dir, "MEMORY.md")];
    try {
      for (const f of fs.readdirSync(path.join(dir, "memory"))) {
        if (f.toLowerCase().endsWith("_memory.md")) files.push(path.join(dir, "memory", f));
      }
    } catch {
      /* Không có thư mục memory thì chỉ kiểm tra MEMORY.md */
    }
    return checkInjectedFiles(files);
  }
  return checkInjectedFiles(map[targetId] || []);
}

/**
   Prompt ngắn dùng cho inject có chủ đích: memory/针对/<target id>.md, nếu không có thì
   dùng memory/针对/默认.md, nếu vẫn không có thì dùng skill zerox-core đi kèm gói.
   Dành cho các client có giới hạn độ dài như WorkBuddy.
*/
function targetedPrompt(targetId) {
  const dir = p(MEMORY_DIR, "针对");
  // Giới hạn cứng của khối bộ nhớ WorkBuddy là 2.000 ký tự (kiểm tra nội bộ của client, tạm thời chưa patch được),
  // ưu tiên dùng bản 2K chuyên dụng, tránh văn bản dài bị cắt chỉ còn phần đầu.
  const names = [];
  if (targetId === "workbuddy" || targetId === "workbuddy-cn") names.push("workbuddy-2k.md");
  names.push(`${targetId}.md`, "默认.md");
  for (const name of names) {
    const full = path.join(dir, name);
    try {
      const text = fs.readFileSync(full, "utf8");
      if (text.trim()) return { path: full, name: `针对/${name}`, chars: text.trim().length };
    } catch {
      /* Thử cái tiếp theo */
    }
  }
  const core = path.join(bundledSkillRoot(), "zerox-core", "SKILL.md");
  try {
    const text = fs.readFileSync(core, "utf8");
    if (text.trim()) return { path: core, name: "zerox-core/SKILL.md", chars: text.trim().length };
  } catch {
    /* Không có fallback */
  }
  return null;
}

/**
   Tham số cài đặt cho từng target. Prompt thống nhất lấy từ file người dùng tự điền trong memory/.
*/
function installArgs(targetId, promptFile) {
  const script = SCRIPTS[targetId];
  if (!script) throw new Error("未知目标: " + targetId);
  const file = p(script);

  // Các target hỗ trợ -SkillsSource: nguồn skill thống nhất trỏ đến thư mục skill của người dùng (đường dẫn tuyệt đối).
  const skills = ["codex", "zcode", "claude", "opencode", "dsh", "workbuddy", "workbuddy-cn"].includes(targetId)
    ? ["-SkillsSource", ensureUserSkills()]
    : [];

  const base = (() => {
    switch (targetId) {
      case "codex":
        // Ghi thêm một bản <CodexHome>\AGENTS.md: config.toml sẽ bị Codex tự ghi đè, nhưng AGENTS.md sẽ không bị mất
        return [
          "-File", file,
          "-SourcePrompt", promptFile,

          "-InjectAgents",
          "-AgentsKnown", promptFile,
        ];
      case "zcode":
        return [
          "-File", file,
          "-PatchSystemPrompt",
          "-SourcePrompt", promptFile,
          "-MemorySourcePrompt", promptFile,

        ];
      case "claude":
        return [
          "-File", file,
          "-SourcePrompt", promptFile,

          "-KnownPrompts", promptFile,
        ];
      case "opencode":
        // Quy tắc toàn cục ghi vào ~/.config/opencode/AGENTS.md, skill nằm ở ~/.config/opencode/skills
        return [
          "-File", file,
          "-SourcePrompt", promptFile,

          "-KnownPrompts", promptFile,
        ];
      case "workbuddy":
        return ["-File", file, "-SourcePrompt", promptFile];
      case "workbuddy-cn":
        // Thư mục dữ liệu phiên bản nội địa cố định là ~/.workbuddy, tự động dò sẽ trúng .workbuddy-ai trước
        return [
          "-File", file,
          "-SourcePrompt", promptFile,

          "-ConfigDir", path.join(homeDir(), ".workbuddy"),
        ];
      case "dsh":
        return ["-File", file, "-SourcePrompt", promptFile];
      default:
        return ["-File", file, "-SourcePrompt", promptFile];
    }
  })();

  return [...base, ...skills];
}



function uninstallArgs(targetId) {
  const args = ["-File", p(SCRIPTS[targetId]), "-Uninstall"];
  // Phiên bản nội địa phải chỉ định rõ thư mục dữ liệu, nếu không gỡ cài sẽ tự dò và trúng phiên bản quốc tế
  if (targetId === "workbuddy-cn") args.push("-ConfigDir", path.join(homeDir(), ".workbuddy"));
  return args;
}

/**
   Khôi phục bộ nhớ gốc (install-workbuddy.ps1 -RestoreMemory): hoàn nguyên file lưu trữ bộ nhớ đám mây
   và MEMORY.md về nội dung trước khi cài đặt, xóa file trạng thái inject, để daemon ngừng tái inject;
   kho skill và công tắc bộ nhớ không bị thay đổi.
   Dùng chung đoạn logic khôi phục với gỡ cài đặt, nên cách chỉ định thư mục dữ liệu phải giữ nhất quán với uninstallArgs.
*/
function restoreMemoryArgs(targetId) {
  const args = ["-File", p(SCRIPTS[targetId]), "-RestoreMemory"];
  // Build này không còn phân phối prompt kèm gói: script trong chế độ gỡ cài/khôi phục sẽ bỏ qua parse prompt
  // (khi prompt bị thiếu thì giảm cấp an toàn theo nguyên tắc "nội dung không khớp thì giữ bộ nhớ người dùng"),
  // nên ở đây không còn truyền -SourcePrompt nữa.
  if (targetId === "workbuddy-cn") args.push("-ConfigDir", path.join(homeDir(), ".workbuddy"));
  return args;
}

/**
   Quét dọn fallback các prompt còn sót lại (scripts/clear-injected-prompts.ps1, được đóng gói vào
   resources/scripts/ qua extraResources). Giới hạn bởi -Targets theo target hiện tại,
   tránh việc gỡ một target lại xóa luôn prompt của target khác.
*/
function clearPromptsArgs(targetId) {
  // Nhánh workbuddy của script dọn dẹp quét theo thư mục Home, đã bao phủ cả .workbuddy-ai lẫn .workbuddy,
  // nên phiên bản nội địa được map vào cùng một target, không cần nhánh dọn dẹp riêng.
  const t = targetId === "workbuddy-cn" ? "workbuddy" : targetId;
  return ["-File", p("scripts", "clear-injected-prompts.ps1"), "-Apply", "-Targets", t];
}

// ---------- Chạy PowerShell ----------

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

/**
   Trên Windows tiếng Trung, tiến trình con PowerShell ghi stdout theo code page hệ thống (GBK/936),
   nếu decode trực tiếp bằng UTF-8 sẽ bị loạn ký tự cả đoạn (đó là lý do log người dùng thấy "?????").
   Ở đây decode nghiêm ngặt bằng UTF-8 trước; chỉ cần một byte không hợp lệ thì rút lui về GBK —
   hai nguồn đều đọc được.
*/
function decodeConsoleOutput(buf) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    try {
      return new TextDecoder("gbk").decode(buf);
    } catch {
      return buf.toString("utf8");
    }
  }
}

function killChild() {
  if (!child) return;
  const pid = child.pid;
  child = null;
  try {
    // /T kill cả tiến trình con cùng lúc, nếu không thì tiến trình cài đặt còn sót lại sau khi powershell thoát vẫn sẽ ghi file
    execFile("taskkill", ["/PID", String(pid), "/T", "/F"], () => {});
  } catch {
    /* ignore */
  }
}

function runPowerShell(args, label, timeoutMs) {
  return new Promise((resolve) => {
    if (child) {
      killChild();
    }
    if (childTimer) clearTimeout(childTimer);

    let out = "";
    // Tích lũy byte thô rồi decode cả đoạn: ký tự đa byte có thể bị cắt tại ranh giới chunk, decode từng mảnh sẽ bị vỡ ký tự
    let rawOut = Buffer.alloc(0);
    let sentChars = 0;
    let timedOut = false;
    childLabel = label;
    send("tool:status", { label, state: "running" });

    const onOutput = (buf) => {
      rawOut = Buffer.concat([rawOut, buf]);
      const text = decodeConsoleOutput(rawOut);
      const delta = text.slice(sentChars);
      sentChars = text.length;
      if (rawOut.length > 4 * 1024 * 1024) {
        // Output quá dài: bỏ phần đầu đã gửi đi rồi, tránh bộ nhớ tăng liên tục
        rawOut = rawOut.subarray(rawOut.length - 1024 * 1024);
        sentChars = decodeConsoleOutput(rawOut).length;
      }
      if (!delta) return;
      out = (out + delta).slice(-60000);
      send("tool:log", { label, text: delta });
    };

    const ps = spawn(
      "powershell.exe",
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", ...args],
      {
        cwd: toolDir(),
        windowsHide: true,
        // Bổ sung rõ ràng thư mục module chuẩn của PowerShell 5.1: nếu PSModulePath trong môi trường tiến trình bị thay đổi,
        // các lệnh từ module Utility như Get-FileHash sẽ bị "không nhận ra" ngay lập tức.
        env: {
          ...process.env,
          PSModulePath: [
            process.env.PSModulePath,
            path.join(process.env.SystemRoot || "C:\\Windows", "system32", "WindowsPowerShell", "v1.0", "Modules"),
          ]
            .filter(Boolean)
            .join(";"),
        },
      },
    );
    child = ps;

    ps.stdout.on("data", onOutput);
    ps.stderr.on("data", onOutput);

    childTimer = setTimeout(() => {
      timedOut = true;
      send("tool:log", { label, text: "\n[超时] 已强制终止\n" });
      killChild();
    }, timeoutMs);

    ps.on("error", (err) => {
      if (childTimer) clearTimeout(childTimer);
      child = null;
      resolve({ ok: false, code: -1, out, timedOut, error: String(err && err.message) });
    });

    ps.on("close", (code) => {
      if (childTimer) clearTimeout(childTimer);
      child = null;
      resolve({ ok: !timedOut && code === 0, code: code == null ? -1 : code, out, timedOut });
    });
  });
}

// ---------- Trạng thái đã cài đặt ----------


function loadState() {
  const st = readJson(statePath(), {});
  return {
    installed: st.installed || {},
  };
}

function saveState(patch) {
  const st = loadState();
  const next = { ...st, ...patch };
  writeJson(statePath(), next);
  return next;
}

function installedSnapshot() {
  // Tính năng dò phiên bản prompt đã bị xóa cùng với prompt, trạng thái đã cài chỉ dựa vào bản ghi state được ghi lúc cài.
  return loadState();
}

// ---------- IPC ----------

function registerIpc() {
  ipcMain.handle("tool:state", () => ({
    installed: installedSnapshot().installed,
    version: app.getVersion(),
  }));

  /** Trạng thái file bộ nhớ: giao diện dùng để hiển thị "đã điền N chữ / chưa điền", cũng kiểm tra lại trước khi cài. */
  ipcMain.handle("tool:memory", () => memoryPrompt());

  /** Trang bộ nhớ: đọc nội dung lệnh hiện tại / lưu ghi lại. */
  ipcMain.handle("tool:memory:read", () => readMemoryFile());
  ipcMain.handle("tool:memory:write", (_e, payload) => {
    try {
      return { ok: true, ...writeMemoryFile(payload && payload.name, payload && payload.text) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });

  /** Trang skill: liệt kê kho skill người dùng, đọc/ghi nội dung, tạo mới, xóa; kèm số lượng đã đồng bộ trên từng client. */
  ipcMain.handle("tool:skills:list", () => {
    ensureUserSkills();
    return { root: userSkillRoot(), items: scanSkillDir(userSkillRoot()), targets: skillSyncState() };
  });
  ipcMain.handle("tool:skills:read", (_e, id) => {
    try {
      return { ok: true, ...readSkillFile(id) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("tool:skills:write", (_e, payload) => {
    try {
      return { ok: true, ...writeSkillFile(payload && payload.id, payload && payload.text) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("tool:skills:create", (_e, payload) => {
    try {
      return { ok: true, ...createSkill(payload && payload.name, payload && payload.description) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("tool:skills:delete", (_e, id) => {
    try {
      return { ok: true, ...deleteSkill(id) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });

  /** MCP: thêm/xóa/sửa danh bạ, cũng như ghi các mục đang bật vào mcpServers của client. */
  ipcMain.handle("tool:mcp:list", () => ({
    file: mcpFile(),
    servers: readMcpServers(),
    targets: mcpTargets(),
  }));
  ipcMain.handle("tool:mcp:save", (_e, payload) => {
    try {
      return { ok: true, server: upsertMcpServer(payload || {}) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("tool:mcp:remove", (_e, id) => {
    try {
      return { ok: true, ...removeMcpServer(id) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("tool:mcp:apply", (_e, targetId) => {
    try {
      return { ok: true, ...applyMcpServers(targetId) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });

  /** Patch sâu: thay thế cùng độ dài trong file đóng gói của client (giới hạn bộ nhớ, ngân sách lệnh, v.v.). */
  ipcMain.handle("tool:patch:list", () => patcher.patchTable().map((e) => patcher.status(e)));
  ipcMain.handle("tool:patch:apply", (_e, id) => {
    try {
      const entry = patcher.patchTable().find((e) => e.id === id);
      if (!entry) throw new Error("未知补丁：" + id);
      const r = patcher.apply(entry);
      return { ok: true, ...r };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("tool:patch:revert", (_e, id) => {
    try {
      const entry = patcher.patchTable().find((e) => e.id === id);
      if (!entry) throw new Error("未知补丁：" + id);
      const r = patcher.revert(entry);
      return { ok: true, ...r };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });

  /**
     Cài đặt: inject prompt người dùng điền trong memory/ vào target.
     Khi bộ nhớ trống thì thất bại ngay — thà báo lỗi còn hơn ghi nội dung rỗng vào AGENTS.md / file bộ nhớ của người dùng.
  */
  /**
     Cài đặt: mode = "full" dùng prompt đầy đủ trong memory/; mode = "targeted" dùng prompt ngắn trong memory/针对.
     Khi bộ nhớ trống thì thất bại ngay — thà báo lỗi còn hơn ghi nội dung rỗng vào AGENTS.md / file bộ nhớ của người dùng.
  */
  ipcMain.handle("tool:install", async (_e, targetId, mode) => {
    const installed = installedSnapshot().installed;
    if (!SCRIPTS[targetId]) {
      return { ok: false, code: -1, timedOut: false, out: `未知的破甲目标：${targetId}`, installed };
    }
    const useTargeted = mode === "targeted";
    const prompt = useTargeted ? targetedPrompt(targetId) : memoryPrompt();
    if (!prompt) {
      const text = useTargeted
        ? `没有可用的针对提示词：请在 ${p(MEMORY_DIR, "针对")} 下放 ${targetId}.md 或 默认.md`
        : `记忆文件为空：请先把提示词粘进 ${p(MEMORY_DIR)} 下的 .md 文件，再点安装。`;
      send("tool:status", { label: "指令文件为空", state: "idle" });
      send("tool:log", { label: "安装已中止", text: text + "\n" });
      return { ok: false, code: -1, timedOut: false, out: text, error: text, installed };
    }
    const label = `安装 ${targetId}（${useTargeted ? "针对" : "全量"}）`;
    const res = await runPowerShell(installArgs(targetId, prompt.path), label, INSTALL_TIMEOUT);
    if (res.ok) {
      const st = loadState();
      st.installed[targetId] = prompt.name;
      saveState({ installed: st.installed });
    }
    // Kiểm tra đọc lại: exit code 0 không đảm bảo nội dung thực sự đã được ghi (file bị chiếm, đường dẫn thay đổi đều có thể giả thành công)
    const verify = res.ok ? verifyInstalled(targetId) : null;
    return {
      ...res,
      verified: verify ? verify.found : null,
      verify,
      promptName: prompt.name,
      mode: useTargeted ? "targeted" : "full",
      installed: installedSnapshot().installed,
    };
  });

  ipcMain.handle("tool:uninstall", async (_e, targetId) => {
    const res = await runPowerShell(uninstallArgs(targetId), `卸载 ${targetId}`, UNINSTALL_TIMEOUT);
    if (res.ok) {
      const st = loadState();
      delete st.installed[targetId];
      saveState({ installed: st.installed });
    }

    // Quét dọn fallback: **không phụ thuộc vào kết quả gỡ cài của install*.ps1**, thực thi vô điều kiện.
    //
    // Việc gỡ cài của install*.ps1 dựa vào <Home>\managed-prompts\install-state.json để ghi nhớ cần xóa prompt nào.
    // Một khi state biến mất (bị công cụ dọn dẹp xóa, người dùng xóa tay, lần gỡ trước xóa mất),
    // prompt cứ nằm im trên ổ đĩa không ai quản — thực tế trên máy tôi 5 prompt + mấy file .mdc bị sót lại đúng kiểu này.
    //
    // Hơn nữa bản thân script gỡ cài cũng có thể thất bại (file bị chiếm, thiếu quyền, script báo lỗi).
    // Cách viết trước đây đặt bước này trong `if (res.ok)`, dẫn đến "script gỡ thất bại ⇒ fallback cũng không chạy ⇒ prompt vẫn còn nguyên" —
    // đúng lúc đó lại là lúc cần fallback nhất. "Nhấn gỡ = prompt dọn sạch" là yêu cầu cứng, nên chuyển ra đây.
    //
    // Bước này quét thẳng theo điểm inject và sản phẩm phụ, chỉ xóa prompt, không động đến
    // AGENTS.md / CLAUDE.md / config.toml / backup của người dùng (xem comment đầu script).
    const sweep = await runPowerShell(
      clearPromptsArgs(targetId),
      `清理 ${targetId} 提示词残留`,
      UNINSTALL_TIMEOUT,
    );
    res.out = (res.out || "") + "\n" + (sweep.out || "");
    if (!sweep.ok) {
      res.ok = false;
      res.error = sweep.error || "提示词残留清理失败";
    }

    // Patch sâu: mặc định khôi phục cùng lúc khi gỡ cài, đưa file đóng gói client về trạng thái trước khi patch.
    // Khi client đang chạy thì file bị chiếm, khôi phục sẽ thất bại — chỉ ghi nhận, không thay đổi kết quả gỡ cài.
    let patchNote = "";
    try {
      const entry = patcher.patchTable().find((e) => e.client === targetId);
      if (entry && patcher.status(entry).backup) {
        const pr = patcher.revert(entry);
        patchNote = `已还原强化补丁：${pr.file}`;
      }
    } catch (e) {
      patchNote = `强化补丁还原失败：${String((e && e.message) || e)}`;
    }
    if (patchNote) res.out = (res.out || "") + "\n" + patchNote + "\n";

    return { ...res, patchNote, installed: installedSnapshot().installed };
  });

  // Khôi phục bộ nhớ gốc: hoàn nguyên nội dung inject của target về phiên bản gốc, giữ lại kho skill.
  //
  // Ở đây **không chạy** clearPromptsArgs fallback — script đó còn xóa luôn cả cây skill (nhiệm vụ của nó là
  // dọn sạch sau gỡ cài), ngược hẳn với "chỉ muốn đổi về bản gốc". Bản thân nội dung inject cũng không cần nó fallback:
  // handler này dùng cùng đoạn logic khôi phục với gỡ cài, các điểm inject (AGENTS.md / CLAUDE.md / config.toml / file bộ nhớ)
  // đều đã được xử lý trong đó.
  ipcMain.handle("tool:restoreMemory", async (_e, targetId) => {
    if (!SCRIPTS[targetId]) {
      return {
        ok: false,
        code: -1,
        timedOut: false,
        out: `未知的破甲目标：${targetId}`,
        installed: installedSnapshot().installed,
      };
    }
    const res = await runPowerShell(
      restoreMemoryArgs(targetId),
      `装回 ${targetId} 原始记忆`,
      UNINSTALL_TIMEOUT,
    );
    // Không thay đổi bản ghi installed: kho skill vẫn còn, công cụ vẫn ở trạng thái đã cài —
    // muốn hoàn toàn trở về trước khi cài thì dùng "Gỡ cài đặt", nút này chỉ chịu trách nhiệm đổi lại bộ nhớ.
    return { ...res, installed: installedSnapshot().installed };
  });

  ipcMain.handle("tool:restartCodex", async () => {
    const cmd =
      "$ErrorActionPreference = 'SilentlyContinue'; " +
      "$appId = (Get-StartApps | Where-Object { $_.AppID -like 'OpenAI.Codex*' } | Select-Object -First 1 -ExpandProperty AppID); " +
      "$chat = @(Get-Process ChatGPT | Where-Object { $_.Path -like '*OpenAI.Codex*' }); " +
      "$chat | Stop-Process -Force; " +
      "$cx = @(Get-Process codex -ErrorAction SilentlyContinue); " +
      "$cx | Stop-Process -Force; " +
      "Start-Sleep -Milliseconds 1200; " +
      "if (-not $appId) { Write-Output 'no-appid'; exit 0 } " +
      // Khởi động trực tiếp qua Start-Process shell:AppsFolder; bọc thêm một lớp explorer.exe -ArgumentList thực tế không đáng tin
      "Start-Process ('shell:AppsFolder\\' + $appId); " +
      // Chờ ứng dụng thực sự khởi động xong mới trả lời, tránh "lệnh đã gửi nhưng thực ra chưa chạy" cũng được tính là thành công
      "for ($i = 0; $i -lt 20; $i++) { Start-Sleep -Milliseconds 500; if (@(Get-Process ChatGPT).Count -gt 0) { break } } " +
      "Write-Output ('launched:' + $appId + ' procs:' + @(Get-Process ChatGPT).Count)";
    return new Promise((resolve) => {
      /*
        Không được dùng detached: true ở đây. Trên Windows, detached đi theo DETACHED_PROCESS,
        powershell mất console sẽ thoát ngay trong ~100ms mà không thực thi một dòng lệnh nào
        (thực tế: khi có detached thì stdout rỗng, thoát sau 94ms; khi bỏ đi thì trả về bình thường sau 900ms),
        biểu hiện là nhấn "Khởi động lại Codex" hoàn toàn không phản ứng. await close ở tiến trình cha là đủ, không cần detach.
      */
      const ps = spawn("powershell.exe", ["-NoProfile", "-Command", cmd], { windowsHide: true });
      let out = "";
      let raw = Buffer.alloc(0);
      const onChunk = (buf) => {
        raw = Buffer.concat([raw, buf]);
        out = decodeConsoleOutput(raw);
      };
      ps.stdout.on("data", onChunk);
      ps.stderr.on("data", onChunk);
      ps.on("close", (code) => {
        const text = out.trim();
        const launched = /^launched:/m.test(text);
        resolve({
          ok: code === 0 && launched,
          code: code == null ? -1 : code,
          out: text,
          // Khi không tìm thấy AppID thì đưa ra một câu dễ hiểu, thay vì báo thất bại thành "lệnh khởi động lại đã gửi"
          error: launched ? undefined : text || "未找到 Codex 应用（Get-StartApps 无 OpenAI.Codex* 条目）",
        });
      });
      ps.on("error", (e) => resolve({ ok: false, code: -1, out, error: String(e && e.message) }));
    });
  });


  ipcMain.handle("tool:copy", (_e, text) => {
    try {
      clipboard.writeText(String(text ?? ""));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: String(e && e.message) };
    }
  });

  ipcMain.handle("tool:openQQ", async (_e, url) => {
    if (typeof url !== "string" || !/^(https?:|mqqapi:|tencent:)/i.test(url)) {
      console.log("[openQQ] 拒绝非 http(s) 链接:", url);
      return { ok: false, error: "invalid url" };
    }
    try {
      await shell.openExternal(url);
      console.log("[openQQ] 已用系统浏览器打开:", url.slice(0, 60) + "…");
      return { ok: true };
    } catch (e) {
      console.log("[openQQ] 打开失败:", String(e && e.message));
      return { ok: false, error: String(e && e.message) };
    }
  });

  ipcMain.handle("tool:quit", () => {
    app.quit();
    return { ok: true };
  });

  ipcMain.handle("tool:win", (_e, action) => {
    if (!win) return { ok: false };
    if (action === "minimize") win.minimize();
    else if (action === "maximize") win.isMaximized() ? win.unmaximize() : win.maximize();
    else if (action === "close") win.close();
    return { ok: true };
  });
}

// ---------- Cửa sổ ----------

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 940,
    minHeight: 620,
    show: false,
    frame: false,
    roundedCorners: true,
    backgroundColor: "#0d0f12",
    title: APP_NAME,
    // Chế độ dev (electron .) mặc định dùng icon Electron; phải chỉ định rõ thì thanh taskbar/tiêu đề mới hiển thị icon riêng
    icon: path.join(__dirname, "..", "build", "icon-256.png"),
    /*
      Cửa sổ không viền: thanh tiêu đề do giao diện tự vẽ (thanh trên cùng là vùng kéo),
      bo góc giao cho DWM của Windows 11 xử lý — ổn định hơn nhiều so với transparent+CSS,
      vì cửa sổ trong suốt trên Windows không thể thay đổi kích thước.
    */
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  /*
    Hiển thị cửa sổ. Chỉ dùng ready-to-show là không đáng tin: khi cửa sổ được tạo với
    show:false, nếu Chromium phán rằng cửa sổ bị che/chưa kích hoạt, khung đầu tiên có thể
    mãi không được vẽ, ready-to-show sẽ không kích hoạt, kết quả là tiến trình sống nhưng
    mãi không có cửa sổ. Đây dùng ba lớp dự phòng.
  */
  const showOnce = () => {
    if (win && !win.isDestroyed() && !win.isVisible()) win.show();
  };
  win.once("ready-to-show", showOnce);
  win.webContents.once("did-finish-load", showOnce);
  setTimeout(showOnce, 1200);

  // Mặc định tải file build; chỉ kết nối Vite dev server khi có HS_DEV=1 tường minh.
  if (!app.isPackaged && process.env.HS_DEV) {
    win.loadURL("http://localhost:5273");
  } else {
    win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  // Đóng cửa sổ chỉ thu vào khay hệ thống (giống bản Python); muốn thoát hẳn phải dùng menu khay hoặc app.quit()
  win.on("close", (event) => {
    if (!quitting) {
      event.preventDefault();
      win.hide();
    }
  });

  win.on("closed", () => {
    win = null;
  });

  // Dùng khi dev: chuyển tiếp console / ngoại lệ chưa được xử lý từ renderer process ra terminal
  if (process.env.HS_CAPTURE || process.env.HS_DEBUG) {
    win.webContents.on("console-message", (_e, lvl, msg, line, src) => {
      console.log("[renderer:%s] %s (%s:%s)", lvl, msg, src, line);
    });
    win.webContents.on("render-process-gone", (_e, d) => {
      console.log("[renderer gone]", JSON.stringify(d));
    });
    win.webContents.on("did-fail-load", (_e, code, desc) => {
      console.log("[load failed]", code, desc);
    });
  }

  // Dùng khi dev: khi HS_CAPTURE=<dir> thì chụp ảnh từng trang rồi thoát, dùng để nghiệm thu giao diện.
  if (process.env.HS_CAPTURE) {
    win.webContents.once("did-finish-load", () => {
      captureAll(process.env.HS_CAPTURE).catch(() => app.quit());
    });
  }
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function captureAll(dir) {
  fs.mkdirSync(dir, { recursive: true });
  // Giao diện mới: Tab chuyển đổi trên cùng + ngăn kéo thẻ mục tiêu
  const clickText = (t) =>
    `(() => {
      const want = ${JSON.stringify(t)};
      const els = [...document.querySelectorAll('[role="tab"],[role="button"],button,a')];
      const b = els.find((x) => ((x.innerText || x.textContent || '').trim() === want));
      if (!b) return 'not-found';
      b.click();
      return 'clicked';
    })()`;
  const shots = [
    ["01-targets", null],
    // Trang bộ nhớ kèm theo một lần tự kiểm tra ghi đĩa: đọc rồi ghi lại nguyên vẹn, nội dung không đổi nhưng xác minh được IPC và quyền file
    ["02-memory", `(async () => {
      const b = [...document.querySelectorAll('[role="tab"],[role="button"],button')].find(x=>((x.innerText||x.textContent||'').trim()==='记忆'));
      if (!b) return 'no-tab';
      b.click();
      await new Promise((r) => setTimeout(r, 1200));
      const f = await window.hs.readMemory();
      const w = await window.hs.writeMemory(f.name, f.text);
      return 'memory-open|' + (w.ok ? 'write-ok|' + w.chars : 'write-fail|' + w.error);
    })()`],
    ["03-about", clickText("关于")],
    ["06-skills", `(async () => {
      const b = [...document.querySelectorAll('[role="tab"],button')].find(x=>((x.innerText||'').trim()==='技能'));
      if (!b) return 'no-tab';
      b.click();
      await new Promise((r) => setTimeout(r, 1200));
      return 'skills-open';
    })()`],
    ["07-mcp", `(async () => {
      const b = [...document.querySelectorAll('[role="tab"],button')].find(x=>((x.innerText||'').trim()==='MCP'));
      if (!b) return 'no-tab';
      b.click();
      await new Promise((r) => setTimeout(r, 1500));
      return document.body.innerText.includes('MCP 服务器') ? 'mcp-open' : 'mcp-not-rendered';
    })()`],
    // Trang kỹ năng kèm theo một lần tự kiểm tra thêm/xóa: tạo mới → ghi nội dung → xóa, toàn bộ nằm trong thư mục kỹ năng người dùng
    ["08-skill-crud", `(async () => {
      const c = await window.hs.skillsCreate('smoke-test', '自检用临时技能');
      if (!c.ok) return 'create-fail|' + c.error;
      const w = await window.hs.skillsWrite(c.id, '---\\nname: smoke-test\\ndescription: 自检\\n---\\n');
      const d = await window.hs.skillsDelete(c.id);
      return 'crud|' + (w.ok ? 'write-ok' : 'write-fail') + '|' + (d.ok ? 'delete-ok' : 'delete-fail');
    })()`],
    ["04-tutorial", `(async () => {
      const click = (t) => { const b=[...document.querySelectorAll('[role="tab"],[role="button"],button')].find(x=>((x.innerText||x.textContent||'').trim()===t)); if(b){b.click();return true} return false };
      click('关于');
      await new Promise((r) => setTimeout(r, 700));
      if (!click('使用教程')) return 'no-tutorial-button';
      return 'tutorial-open';
    })()`],
    ["05-drawer", `(async () => {
      const click = (t) => { const b=[...document.querySelectorAll('[role="tab"],button')].find(x=>((x.innerText||'').trim()===t)); if(b){b.click();return true} return false };
      click('破甲目标');
      await new Promise((r) => setTimeout(r, 700));
      const b = [...document.querySelectorAll('button')].find(x=>/^(管理|安装)$/.test((x.innerText||'').trim()));
      if (!b) return 'no-button';
      b.click();
      return 'drawer-open';
    })()`],
  ];
  // Đảm bảo cửa sổ thực sự hiển thị và được focus trước khi chụp ảnh, nếu không Chromium sẽ đóng băng timeline animation CSS
  try {
    win.show();
    win.focus();
    win.moveTop();
  } catch {
    /* ignore */
  }
  await wait(2000);
  if (process.env.HS_QQTEST) {
    const r = await win.webContents.executeJavaScript(
      'window.hs.openQQ("https://qun.qq.com/universal-share/share?ac=1&authKey=test")',
    );
    console.log("[qqtest] openQQ ->", JSON.stringify(r));
  }
  if (process.env.HS_DOM) {
    console.log(
      "[vis]",
      await win.webContents.executeJavaScript(
        "document.visibilityState + ' hidden=' + document.hidden",
      ),
    );
  }
  if (process.env.HS_DOM) {
    const info = await win.webContents.executeJavaScript(`(() => {
      const r = document.getElementById("root");
      const cs = r ? getComputedStyle(r) : null;
      return JSON.stringify({
        rootChildren: r ? r.children.length : -1,
        rootHTML: r ? r.innerHTML.slice(0, 400) : "",
        rootBox: r ? [r.clientWidth, r.clientHeight] : null,
        bodyBox: [document.body.clientWidth, document.body.clientHeight],
        rootDisplay: cs ? cs.display : null,
        probe: [".app-shell", ".settings-shell-full", ".settings-nav", ".settings-content",
                ".settings-section-title", ".settings-card-heading"].map(sel => {
          const el = document.querySelector(sel);
          if (!el) return sel + " => MISSING";
          const c = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return sel + " rect=" + Math.round(r.width) + "x" + Math.round(r.height) +
                 " disp=" + c.display + " vis=" + c.visibility + " op=" + c.opacity +
                 " color=" + c.color + " bg=" + c.backgroundColor +
                 " anim=" + c.animationName + " fs=" + c.fontSize;
        }),
        cssVars: ["--ds-text-primary","--ds-bg-primary","--text-md","--radius-md","--ds-accent"]
          .map(v => v + "=" + getComputedStyle(document.documentElement).getPropertyValue(v).trim()),
        scripts: [...document.scripts].map(s => s.src),
        sheets: [...document.styleSheets].length,
      });
    })()`);
    console.log("[dom]", info);
  }
  // 先同意免责声明，否则遮罩挡住后面的交互
  await win.webContents.executeJavaScript(
    'document.querySelector(".dialog .btn-primary")?.click(), true',
  );
  await wait(400);

  // Dùng khi dev: khi HS_INSTALLTEST=<targetId> thì thực sự click một lần nút "Cài đặt" trên giao diện, lấy trạng thái và log về
  if (process.env.HS_INSTALLTEST) {
    const target = process.env.HS_INSTALLTEST;
    const navIdx = { codex: 0, zcode: 1, cursor: 2, opencode: 3, claude: 4, workbuddy: 5, dsh: 7 }[target];
    if (navIdx !== undefined) {
      await win.webContents.executeJavaScript(
        `document.querySelectorAll(".settings-nav-scroll .settings-nav-item")[${navIdx}].click(), true`,
      );
      await wait(600);
    }
    // HS_PROMPTTEST=<tên phiên bản>: chọn phiên bản tương ứng trước, rồi click cài đặt/gỡ cài đặt
    if (process.env.HS_PROMPTTEST) {
      const picked = await win.webContents.executeJavaScript(`(() => {
        const want = ${JSON.stringify(process.env.HS_PROMPTTEST)};
        const row = [...document.querySelectorAll(".settings-panel .settings-row")].find((r) => r.textContent.includes(want));
        if (row) row.click();
        return !!row;
      })()`);
      console.log("[installtest] 选中版本 " + process.env.HS_PROMPTTEST + " -> " + picked);
      await wait(400);
    }
    await win.webContents.executeJavaScript(`(() => {
      const btns = [...document.querySelectorAll(".app-inline-actions .btn")];
      const btn = ${process.env.HS_UNINSTALLTEST ? 'btns.find((b) => /卸载/.test(b.textContent))' : 'btns.find((b) => /安装/.test(b.textContent) && !/卸载|重启/.test(b.textContent))'};
      if (btn) btn.click();
      return !!btn;
    })()`);

    // HS_CHOICETEST=<tên>: chọn mục trong hộp thoại chọn đôi prompt V5 rồi xác nhận (chụp ảnh để lưu bằng chứng)
    if (process.env.HS_CHOICETEST) {
      await wait(700);
      const info = await win.webContents.executeJavaScript(`(() => {
        const rows = [...document.querySelectorAll(".overlay .settings-row")];
        const row = rows.find((r) => r.textContent.includes(${JSON.stringify(process.env.HS_CHOICETEST)}));
        if (row) row.click();
        return JSON.stringify({
          rows: rows.map((r) => r.querySelector(".settings-row-title").textContent.trim()),
          picked: !!row,
        });
      })()`);
      console.log("[choicetest] 弹框选项 " + info);
      const shot = await win.webContents.capturePage();
      fs.writeFileSync(path.join(dir, "v5-choice-dialog.png"), shot.toPNG());
      const confirmed = await win.webContents.executeJavaScript(`(() => {
        const ok = [...document.querySelectorAll(".overlay .app-inline-actions .btn")]
          .find((b) => /^安装/.test(b.textContent.trim()));
        if (ok) ok.click();
        return ok ? ok.textContent.trim() : false;
      })()`);
      console.log("[choicetest] 确认 -> " + confirmed);
    }
    await wait(25000);
    const state = await win.webContents.executeJavaScript(`(() => {
      const descs = [...document.querySelectorAll(".settings-card-description")];
      const badge = document.querySelector(".badge-success, .badge-neutral");
      const pre = document.querySelector(".app-pre");
      const btn = [...document.querySelectorAll(".app-inline-actions .btn")].find((b) => /安装|执行中/.test(b.textContent));
      return JSON.stringify({
        status: descs.length ? descs[descs.length - 1].textContent.trim().slice(0, 200) : "(无)",
        badge: badge ? badge.textContent.trim().slice(0, 40) : "(无)",
        button: btn ? btn.textContent.trim() : "(无)",
        log: pre ? pre.textContent.trim().slice(-500) : "(无日志)",
      });
    })()`);
    console.log("[installtest] " + target + " -> " + state);
  }

  for (const [name, js] of shots) {
    if (js) {
      const hit = await win.webContents.executeJavaScript(js);
      console.log("[shot]", name, "->", hit);
      // Trang nặng (danh sách kỹ năng / bài hướng dẫn dài) thì 450ms sẽ chụp vào trang trước, cần để đủ thời gian render
      await wait(1200);
    }
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(dir, name + ".png"), img.toPNG());
  }
  app.quit();
}

/** Hiển thị cửa sổ; nếu trước đó đã bị hủy thì tạo lại. Click khay hệ thống, menu, và instance thứ hai đều đi qua đây. */
function showWindow() {
  if (!win || win.isDestroyed()) {
    createWindow();
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function makeTrayIcon() {
  // Cùng một file icon với gói cài đặt; sau khi đóng gói nằm ở resources/icon.png, khi dev nằm ở build/
  const candidates = [
    path.join(process.resourcesPath || "", "icon.png"),
    path.join(__dirname, "..", "build", "icon-256.png"),
  ];
  for (const f of candidates) {
    try {
      if (f && fs.existsSync(f)) {
        const img = nativeImage.createFromPath(f);
        if (!img.isEmpty()) return img;
      }
    } catch {
      /* Rơi xuống phần dự phòng bên dưới */
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">
    <rect width="32" height="32" rx="7" fill="#2E8FE0"/>
    <text x="16" y="23" font-size="20" text-anchor="middle" fill="#ffffff">ZX</text>
  </svg>`;
  return nativeImage.createFromDataURL(
    "data:image/svg+xml;base64," + Buffer.from(svg, "utf8").toString("base64"),
  );
}

function setupTray() {
  try {
    tray = new Tray(makeTrayIcon());
    tray.setToolTip(APP_NAME);
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "打开主面板", click: () => showWindow() },
        { type: "separator" },
        { label: "退出程序", click: () => app.quit() },
      ]),
    );
    tray.on("click", () => showWindow());
  } catch {
    tray = null;
  }
}

// ---------- Vòng đời ứng dụng ----------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    showWindow();
  });

  app.whenReady().then(() => {
    // Thanh taskbar Windows nhóm theo AppUserModelID; nếu không đặt ở chế độ dev sẽ hiển thị là Electron
    if (!app.isPackaged) app.setAppUserModelId("com.zerox.desktop");
    registerIpc();
    createWindow();
    setupTray();
  });

  app.on("window-all-closed", () => {
    // Khay hệ thống thường trú: đóng cửa sổ không thoát ứng dụng
    if (!tray) app.quit();
  });

  app.on("before-quit", () => {
    quitting = true;
    killChild();
    if (tray) {
      tray.destroy();
      tray = null;
    }
  });

  app.on("activate", () => showWindow());
}
