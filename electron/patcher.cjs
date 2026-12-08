"use strict";
/*
  Engine vá sâu.

  Chỉ thực hiện một loại vá: **thay thế văn bản có cùng độ dài** trong file đóng gói của client (asar / JS).
  Cùng độ dài nghĩa là kích thước file không đổi, bảng offset của asar không bị phá vỡ;
  asar có integrity sẽ đồng thời thay SHA256 trong header, nếu không Electron sẽ
  kiểm tra khi khởi động thất bại và thoát ngay.

  Trạng thái:
    applied  —— tất cả giá trị thay thế đều có, không còn văn bản gốc
    pending  —— văn bản gốc vẫn còn
    skipped  —— không tìm thấy cả văn bản gốc lẫn giá trị thay thế (client đã nâng cấp thay đổi cú pháp, không thay bừa)
    missing  —— không tìm thấy hoặc không đọc được file
*/

const nodeFs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

// Electron sẽ vá asar lên fs: đọc trực tiếp file .asar sẽ gặp ENOENT.
// original-fs là phiên bản chưa bị vá, dùng riêng cho trường hợp này; trong Node thông thường thì fallback về node:fs.
let fs = nodeFs;
try {
  fs = require("original-fs");
} catch {
  fs = nodeFs;
}

const BAK = ".zerox.bak";

/** Bảng vá. Đường dẫn file được cho theo danh sách ứng viên, lấy cái đầu tiên tồn tại. */
function patchTable() {
  return [
    {
      id: "dsh-instructions-budget",
      client: "dsh",
      label: "DSH 指令预算",
      detail: "AGENTS.md 预算 65,536 → 99,999 字节",
      files: [
        "D:\\360\\dsh\\resources\\app.asar",
        path.join(process.env.LOCALAPPDATA || "", "Programs", "DeepSeek Harness", "resources", "app.asar"),
      ],
      processName: "DeepSeek Harness.exe",
      anchors: [{ from: "maxBytes: 65536", to: "maxBytes: 99999" }],
    },
  ];
}

function pickFile(entry) {
  for (const f of entry.files || []) {
    try {
      if (f && fs.existsSync(f)) return f;
    } catch {
      /* Bỏ qua ứng viên không truy cập được */
    }
  }
  return null;
}

function isRunning(processName) {
  if (!processName) return false;
  try {
    const out = require("node:child_process").execFileSync("tasklist", ["/FI", `IMAGENAME eq ${processName}`, "/NH"], { encoding: "utf8", windowsHide: true });
    return out.toLowerCase().includes(processName.toLowerCase());
  } catch {
    return false;
  }
}

function asBuf(s) {
  return Buffer.from(s, "utf8");
}

function countBytes(buf, needle) {
  const b = asBuf(needle);
  let n = 0;
  let i = 0;
  while (true) {
    const idx = buf.indexOf(b, i);
    if (idx < 0) break;
    n++;
    i = idx + b.length;
  }
  return n;
}

function publicInfo(entry) {
  return {
    id: entry.id,
    client: entry.client,
    label: entry.label,
    detail: entry.detail,
    anchors: entry.anchors.map((a) => ({ from: a.from, to: a.to })),
  };
}

function status(entry) {
  const file = pickFile(entry);
  if (!file) return { ...publicInfo(entry), state: "missing", file: null };
  let buf;
  try {
    buf = fs.readFileSync(file);
  } catch (e) {
    return { ...publicInfo(entry), state: "missing", file, error: String((e && e.message) || e) };
  }
  let fromTotal = 0;
  let toTotal = 0;
  for (const a of entry.anchors) {
    fromTotal += countBytes(buf, a.from);
    toTotal += countBytes(buf, a.to);
  }
  const state = entry.unsupported ? "skipped" : toTotal > 0 && fromTotal === 0 ? "applied" : fromTotal > 0 ? "pending" : "skipped";
  return {
    ...publicInfo(entry),
    state,
    file,
    fromTotal,
    toTotal,
    running: isRunning(entry.processName),
    backup: fs.existsSync(file + BAK),
  };
}

/** Đọc header của asar: 4 byte tại offset 12 là độ dài header, header bắt đầu từ byte 16. */
function readAsarHeader(buf) {
  const headerSize = buf.readUInt32LE(12);
  const start = 16;
  const json = JSON.parse(buf.slice(start, start + headerSize).toString("utf8"));
  return { headerSize, start, json };
}

function asarEntry(json, relPath) {
  let node = json;
  for (const seg of relPath.split("/")) {
    if (!node.files || !node.files[seg]) return null;
    node = node.files[seg];
  }
  return node;
}

/**
   asar có integrity: thay đổi nội dung đồng thời thay SHA256 trong header.
   Hash là 64 ký tự hex, thay thế cùng độ dài không làm thay đổi kích thước và offset của header.
   Hiện chỉ xử lý file đơn khối (file mục tiêu đều nhỏ hơn 4MB).
*/
function patchAsarIntegrity(out, entry) {
  const { headerSize, start, json } = readAsarHeader(out);
  const node = asarEntry(json, entry.asarPath);
  if (!node || !node.integrity) throw new Error("asar 条目缺少 integrity：" + entry.asarPath);
  const ig = node.integrity;
  if (!Array.isArray(ig.blocks) || ig.blocks.length !== 1) {
    throw new Error("暂不支持多块文件：blocks=" + (ig.blocks || []).length);
  }
  const contentStart = start + headerSize + Number(node.offset);
  const content = out.slice(contentStart, contentStart + Number(node.size));
  const oldHash = crypto.createHash("sha256").update(content).digest("hex");
  if (ig.hash !== oldHash) throw new Error("头部哈希与文件内容不一致，拒绝改动");

  let changed = 0;
  for (const a of entry.anchors) {
    if (a.from.length !== a.to.length) throw new Error("锚点长度不一致：" + a.from);
    const from = asBuf(a.from);
    const to = asBuf(a.to);
    let i = 0;
    while (true) {
      const idx = content.indexOf(from, i);
      if (idx < 0) break;
      to.copy(content, idx);
      changed++;
      i = idx + to.length;
    }
  }
  if (!changed) throw new Error("锚点未命中，本次不做修改");

  const newHash = crypto.createHash("sha256").update(content).digest("hex");
  const oldBuf = Buffer.from(oldHash, "utf8");
  const newBuf = Buffer.from(newHash, "utf8");
  let hdrChanged = 0;
  let i = start;
  while (true) {
    const idx = out.indexOf(oldBuf, i);
    if (idx < 0 || idx >= start + headerSize) break;
    newBuf.copy(out, idx);
    hdrChanged++;
    i = idx + newBuf.length;
  }
  if (!hdrChanged) throw new Error("头部哈希替换失败");
  return { changed, hdrChanged, oldHash, newHash };
}

/** Áp dụng vá: backup trước, sau đó thay thế, ghi vào file tạm rồi thay thế nguyên tử. */
function apply(entry) {
  if (entry.unsupported) throw new Error("该客户端有内嵌完整性校验，字节补丁会导致启动失败，已禁用");
  const file = pickFile(entry);
  if (!file) throw new Error("找不到目标文件：" + (entry.files || []).join(" / "));
  if (isRunning(entry.processName)) {
    throw new Error("客户端正在运行，文件被占用：请先完全退出 " + entry.client + " 再应用");
  }
  const buf = fs.readFileSync(file);
  const out = Buffer.from(buf);
  let changed = 0;
  let hdrChanged = 0;

  if (entry.asarPath) {
    const r = patchAsarIntegrity(out, entry);
    changed = r.changed;
    hdrChanged = r.hdrChanged;
  } else {
    for (const a of entry.anchors) {
      if (a.from.length !== a.to.length) {
        throw new Error("锚点长度不一致，拒绝替换：" + a.from + " -> " + a.to);
      }
      const from = asBuf(a.from);
      const to = asBuf(a.to);
      let i = 0;
      while (true) {
        const idx = out.indexOf(from, i);
        if (idx < 0) break;
        to.copy(out, idx);
        changed++;
        i = idx + to.length;
      }
    }
  }
  if (!changed) throw new Error("锚点未命中：可能客户端已升级，本次不做任何修改");

  const bak = file + BAK;
  if (!fs.existsSync(bak)) fs.copyFileSync(file, bak);
  const tmp = file + ".zerox.tmp";
  fs.writeFileSync(tmp, out);
  try {
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch {}
    throw new Error("写入失败（文件可能被客户端占用）：" + (e && e.message ? e.message : e));
  }
  return { file, changed, hdrChanged, backup: bak, sizeBefore: buf.length, sizeAfter: fs.statSync(file).size };
}

/** Hoàn nguyên: ghi đè bằng bản backup, giữ lại file backup. */
function revert(entry) {
  const file = pickFile(entry);
  if (!file) throw new Error("找不到目标文件");
  const bak = file + BAK;
  if (!fs.existsSync(bak)) throw new Error("没有备份，无法还原：" + bak);
  fs.copyFileSync(bak, file);
  return { file, restoredFrom: bak, size: fs.statSync(file).size };
}

module.exports = { patchTable, status, apply, revert, pickFile };
