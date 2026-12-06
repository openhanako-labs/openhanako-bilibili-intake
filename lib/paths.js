/**
 * lib/paths.js — 「本该落在 <dataDir> 下」的配置路径：校验与跨机器重定向。
 *
 * ⚠️ 这个文件里**不许出现任何绝对路径、盘符、用户名、宿主目录名**。
 *   理由是这条 bug 的形状本身就是「写死的前缀换了」：
 *
 *   旧版把 <dataDir> 下的文件（cookies/bilibili.txt 之类）按绝对路径存进
 *   settings.json。宿主后来改了家目录布局（多一层容器目录、或挪了根），
 *   那条字符串就永远指不到东西 —— 而代码是「非空就原样传给子进程」，
 *   于是 yt-dlp 一读就 Errno 2，把整条采集链带崩（实测退出码 3）。
 *
 *   修法不能是「把那条绝对路径改成一个新位置」—— 那只是换一份写死，
 *   别人装到别的盘、别的家目录照样崩。能跟机器无关地认出来的只有**结构尾巴**：
 *   路径里属于本 App 的那截（`app-data/<appId>/...` 或 `apps/<appId>/...`），
 *   再拼到**当前**的 dataDir 上。
 */

import fs from "node:fs";
import path from "node:path";

/** 宿主的两种「App 数据/安装」目录名（结构标记，不是某台机器的路径）。 */
const DATA_ROOTS = ["app-data", "apps"];

/** 把 Windows / POSIX 两种分隔符统一切段（纯字符串处理，不解析盘符）。 */
function segments(value) {
  return String(value || "").split(/[\\/]+/).filter(Boolean);
}

/** a、b 是否同一路径（Windows 大小写不敏感，其它平台敏感）。 */
export function samePath(a, b) {
  const na = path.normalize(String(a || ""));
  const nb = path.normalize(String(b || ""));
  return process.platform === "win32" ? na.toLowerCase() === nb.toLowerCase() : na === nb;
}

/**
 * 从一条历史路径里取「属于 dataDir 的相对尾巴」。
 *
 *   <…>/app-data/bilibili-intake-v2/cookies/bilibili.txt
 *     → cookies/bilibili.txt
 *
 * 取**最后**一次出现的结构段，避免路径别处也带 app-data 字样造成误截。
 * 认不出结构返回 ""（调用方据此走别的兜底，不许硬猜）。
 */
export function dataRelativeTail(rawPath, appId) {
  if (!appId) return "";
  const segs = segments(rawPath);
  let cut = -1;
  for (let i = 0; i < segs.length - 1; i += 1) {
    if (!DATA_ROOTS.includes(segs[i])) continue;
    if (segs[i + 1] !== appId) continue;
    cut = i + 2;
  }
  if (cut < 0 || cut >= segs.length) return "";
  return segs.slice(cut).join("/");
}

/** existsSync 的收敛版：权限模型会抛，一律当「不在这里」，绝不抛给调用方。 */
function exists(p) {
  try {
    return !!p && fs.existsSync(p);
  } catch {
    return false;
  }
}

/**
 * 解析一条本应落在 <dataDir> 下的配置路径。
 *
 * 每一步都只认「文件真的在那里」，不做任何猜测性改写：
 *   1. 原值就是它          → as-is
 *   2. 结构尾巴拼到 dataDir → remapped（宿主改过家目录布局）
 *   3. dataDir/<subdir>/<basename> → relocated（文件早被挪进标准位置）
 *   4. 全不成立            → missing
 *
 * 返回 { path, source, original }；path 为空串 = 「没有可用路径」。
 * ⚠️ 调用方拿到空串时必须当成「没配置」处理，**不许把原值原样传下去** ——
 *    这正是 Errno 2 的来源。
 */
export function resolveDataFile(rawPath, { dataDir = "", appId = "", subdir = "" } = {}) {
  const original = String(rawPath || "").trim();
  if (!original) return { path: "", source: "empty", original: "" };

  if (exists(original)) return { path: path.normalize(original), source: "as-is", original };

  if (dataDir) {
    const tail = dataRelativeTail(original, appId);
    if (tail) {
      const remapped = path.join(dataDir, ...tail.split("/"));
      if (exists(remapped)) return { path: remapped, source: "remapped", original };
    }
    if (subdir) {
      const relocated = path.join(dataDir, subdir, path.basename(original));
      if (exists(relocated)) return { path: relocated, source: "relocated", original };
    }
  }

  return { path: "", source: "missing", original };
}