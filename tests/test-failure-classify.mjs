// 回归：stderr → 错误类型的判据。
//
// 背景（2026-12-06）：一条 `Errno 2` 被报成「疑似宿主权限模型拒绝」，
// 而真因是 settings.json 里一条悬空路径。原因是当时只认权限特征，
// 而 Scrapling 的浏览器降级日志里本来就带 `restricted`。
// 这里把「先认具体错、再认权限」的优先级钉死。
import assert from "node:assert/strict";
import { classifyFailure, stderrTail } from "../lib/runtime.js";

// 1) 真实采样（2026-12-06 那次失败的原样 stderr 片段）：
//    降级日志带 restricted，但致命的在后一行 Errno 2。
const realStderr = [
  "[bilibili_pipeline] extracting metadata via Scrapling: https://www.bilibili.com/video/BV1NEkYztErw/",
  "[bilibili_pipeline] Scrapling extraction failed: BrowserType.launch_persistent_context: "
    + "Access to this API has been restricted. Use --allow-fs-write to manage permissions., falling back to yt-dlp",
  "[collector] yt-dlp raw info failed: [Errno 2] No such file or directory: 'C:\\\\x\\\\cookies\\\\bilibili.txt'",
].join("\n");
assert.equal(classifyFailure(realStderr).code, "FILE_NOT_FOUND");

// 2) 真·权限拒绝（没有更具体的错在前）
assert.equal(
  classifyFailure("node: --allow-child-process is required\nAccess to this API has been restricted").code,
  "SPAWN_PERMISSION_DENIED",
);

// 3) 依赖缺失
assert.equal(classifyFailure("ModuleNotFoundError: No module named 'yt_dlp'").code, "MISSING_DEPENDENCY");

// 4) 网络
assert.equal(classifyFailure("yt_dlp.utils.DownloadError: HTTP Error 403: Forbidden").code, "NETWORK_ERROR");

// 5) 认不出 → 老实说认不出
assert.equal(classifyFailure("something odd happened").code, "COMMAND_FAILED");
assert.equal(classifyFailure("").code, "COMMAND_FAILED");

// 6) 末行提取：错误信息里要带这句，人才不用去翻日志
assert.equal(stderrTail("a\n  b  \n\n"), "b");
assert.equal(stderrTail(""), "");

console.log("runtime.js 错误分类：全部断言通过");