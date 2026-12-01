import { serializeError } from "./errors.js";

export function toToolResult(payload, text) {
  // 成功信封统一：显式传了 ok 的调用方（含业务失败 ok:false）原样保留，
  // 没传的补 ok:true —— 与 toToolError 的 {ok:false} 对称。
  const data =
    payload && typeof payload === "object" && !Array.isArray(payload) && !("ok" in payload)
      ? { ok: true, ...payload }
      : payload;
  return {
    content: [{
      type: "text",
      text: text || JSON.stringify(data, null, 2),
    }],
    details: {
      data,
    },
  };
}

export function toToolError(error, extra = {}) {
  const payload = {
    ok: false,
    error: serializeError(error),
    ...extra,
  };
  return toToolResult(payload);
}
