// 回归：lib/paths.js 的结构尾巴识别与三级回退。
// 全程用 os.tmpdir() 里的临时目录，不依赖本机家目录布局。
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dataRelativeTail, resolveDataFile, samePath } from "../lib/paths.js";

const APP = "bilibili-intake-v2";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bili-paths-"));

// 1) 结构尾巴
assert.equal(
  dataRelativeTail(`W:/some/where/app-data/${APP}/cookies/bilibili.txt`, APP),
  "cookies/bilibili.txt",
);
assert.equal(
  dataRelativeTail(`/home/u/.hana/x/app-data/${APP}/a/b/c.json`, APP),
  "a/b/c.json",
);
assert.equal(dataRelativeTail(`/home/u/app-data/other-app/x.txt`, APP), "");
assert.equal(dataRelativeTail("", APP), "");

// 2) as-is
const realFile = path.join(tmp, "real.txt");
fs.writeFileSync(realFile, "x");
assert.equal(resolveDataFile(realFile, { dataDir: tmp, appId: APP }).source, "as-is");

// 3) remapped：宿主机家目录换了，旧绝对前缀指向不存在的地方
const nested = path.join(tmp, "cookies");
fs.mkdirSync(nested, { recursive: true });
fs.writeFileSync(path.join(nested, "bilibili.txt"), "y");
const bogus = path.join(tmp, "nowhere", `app-data/${APP}/cookies/bilibili.txt`);
const remapped = resolveDataFile(bogus, { dataDir: tmp, appId: APP, subdir: "cookies" });
assert.equal(remapped.source, "remapped");
assert.ok(samePath(remapped.path, path.join(nested, "bilibili.txt")));

// 4) relocated：路径结构都认不出，但标准位置里有同名文件
const relocated = resolveDataFile("/totally/unknown/bilibili.txt", {
  dataDir: tmp, appId: APP, subdir: "cookies",
});
assert.equal(relocated.source, "relocated");

// 5) missing：哪都不在 → 空串（调用方必须当「没配置」）
const missing = resolveDataFile("/totally/unknown/nope.txt", {
  dataDir: tmp, appId: APP, subdir: "cookies",
});
assert.equal(missing.source, "missing");
assert.equal(missing.path, "");

// 6) empty
assert.equal(resolveDataFile("", { dataDir: tmp, appId: APP }).path, "");

fs.rmSync(tmp, { recursive: true, force: true });
console.log("paths.js: 全部断言通过");