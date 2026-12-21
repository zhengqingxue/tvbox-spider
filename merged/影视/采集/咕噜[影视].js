// @name 咕噜
// @author
// @description OmniBox 影视源（key: gulu）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/咕噜[影视].js

/**
 * 咕噜（key: gulu）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/咕噜.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：GULU_URLS=地址1,地址2（覆盖站点默认地址）
 */
"use strict";

// ==================== OmniBox 适配层（生成器内嵌，勿手改） ====================
const OmniBox = require("omnibox_sdk");
const runner = require("spider_runner");

const __UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) " +
  "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1";

// ---- 网盘识别（getPanInfos 兼容形状：{key,name,pic,validator}） ----
const __PAN_DEFS = [
  ["quark", "夸克", /pan\.quark\.cn/i],
  ["uc", "UC", /drive\.uc\.cn/i],
  ["baidu", "百度", /pan\.baidu\.com/i],
  ["115", "115", /(?:115\.com|anxia\.com)/i],
  ["123", "123", /123(?:pan|684|865|912|pan\.cn)/i],
  ["tianyi", "天翼", /cloud\.189\.cn/i],
  ["yidong", "移动", /(?:yun\.139\.com|caiyun)/i],
  ["guangyapan", "光鸭", /guangya/i],
  ["xunlei", "迅雷", /pan\.xunlei\.com/i],
  ["ali", "阿里", /(?:aliyundrive|alipan)\.com/i],
];
function __getPanInfos() {
  return __PAN_DEFS.map(([key, name, re]) => ({
    key, name, pic: "",
    validator: (link) => typeof link === "string" && re.test(link),
  }));
}
function __deduplicateShareUrls(urls) {
  return [...new Set((urls || []).filter(Boolean))];
}

// ---- @catpaw/pan detail：分享链接 -> {froms, urls, links} ----
const __VIDEO_EXT = /\.(mp4|mkv|avi|mov|wmv|flv|ts|m3u8|webm|rmvb|mpg|mpeg|m4v)$/i;
async function __collectFiles(shareURL, fid, depth, out) {
  if (depth > 4 || out.length > 500) return out;
  let list;
  try { list = await OmniBox.getDriveFileList(shareURL, fid || "0"); }
  catch (e) { return out; }
  const files = (list && (list.files || list.list)) || [];
  for (const f of files) {
    const name = f.file_name || f.name || "";
    const id = f.fid || f.file_id || f.id || "";
    if (!id) continue;
    const isDir = f.dir === true || f.is_dir === true || f.type === "folder" ||
      (!__VIDEO_EXT.test(name) && !f.size && !f.file_size);
    if (isDir && !__VIDEO_EXT.test(name)) {
      await __collectFiles(shareURL, id, depth + 1, out);
    } else if (__VIDEO_EXT.test(name) || depth === 0) {
      out.push({ name: name || id, fid: id });
    }
  }
  return out;
}
async function __panDetail(shareUrls, inReq, opts) {
  const urls = __deduplicateShareUrls(
    Array.isArray(shareUrls) ? shareUrls : [shareUrls]);
  if (!urls.length) return null;
  const froms = [], urlGroups = [], links = [];
  const nameCount = {};
  for (const shareURL of urls) {
    let displayName = "网盘";
    try {
      const info = await OmniBox.getDriveInfoByShareURL(shareURL);
      if (info && info.displayName) displayName = info.displayName;
    } catch (e) { /* 忽略 */ }
    const files = await __collectFiles(shareURL, "0", 0, []);
    if (!files.length) continue;
    nameCount[displayName] = (nameCount[displayName] || 0) + 1;
    const from = nameCount[displayName] > 1
      ? displayName + nameCount[displayName] : displayName;
    froms.push(from);
    urlGroups.push(files.map((f) =>
      f.name.replace(/[$#]/g, " ") + "$" + shareURL + "|" + f.fid).join("#"));
    links.push(shareURL);
  }
  if (!froms.length) return null;
  return { froms: froms.join("$$$"), urls: urlGroups.join("$$$"), links };
}
// ---- @catpaw/pan play：inReq.body {flag,id=shareURL|fid} ----
async function __panPlay(inReq, outResp) {
  const body = (inReq && inReq.body) || {};
  const id = String(body.id || body.playId || "");
  const idx = id.indexOf("|");
  if (idx < 0) return { parse: 0, urls: [], header: {} };
  const shareURL = id.slice(0, idx), fid = id.slice(idx + 1).split("|")[0];
  // OmniBox 宿主 flag 是线路类型（直连/本地代理/服务端代理），
  // 不是网盘名（夸克/百度）；传网盘名宿主无法识别
  let routeType = "直连";
  const flag = String(body.flag || "");
  for (const r of ["本地代理", "服务端代理", "直连"]) {
    if (flag.indexOf(r) >= 0) routeType = r;
  }
  const info = await OmniBox.getDriveVideoPlayInfo(shareURL, fid, routeType);
  if (!info) return { parse: 0, urls: [], header: {} };
  // 宿主返回 {url:[{name,url}], header, danmaku}；OmniBox play 期望 urls 数组
  let urls = [];
  if (Array.isArray(info.url)) {
    urls = info.url.map((u) => typeof u === "string"
      ? { name: "播放", url: u } : { name: u.name || "播放", url: u.url });
  } else if (typeof info.url === "string" && info.url) {
    urls = [{ name: "播放", url: info.url }];
  } else if (Array.isArray(info.urls)) {
    urls = info.urls.map((u) => typeof u === "string"
      ? { name: "播放", url: u } : { name: u.name || "播放", url: u.url });
  }
  return { parse: 0, urls: urls.filter((u) => u.url),
    header: info.header || info.headers || {},
    danmaku: info.danmaku || [] };
}
const __panModule = {
  ua: __UA,
  init: async () => {},
  detail: __panDetail,
  play: __panPlay,
  proxy: async () => ({ parse: 0, url: "" }),
  getPanInfos: __getPanInfos,
  deduplicateShareUrls: __deduplicateShareUrls,
};
// 其他 @catpaw/* 专用模块：无 OmniBox 等价物，调用时明确报错
function __stubModule(name) {
  return new Proxy({}, { get: (t, prop) => {
    if (prop === "__esModule") return true;
    return function () {
      throw new Error("OmniBox 适配层不支持 " + name + "." + String(prop) +
        "（该站依赖 CatPawOpen 宿主专用模块）");
    };
  }});
}
const __shimModules = { "@catpaw/pan": __panModule };
// OmniBox 环境未必有 dayjs/tough-cookie/crypto-js/acorn（已证实有的只有
// axios/cheerio），这四个模块 require 失败时用内置最小实现兜底，
// 免得豆瓣/厂长/金牌/JJ搜整站加载失败；环境里有真模块时优先用真的。
function __fallbackModule(name) {
  if (name === "dayjs") {
    return function (input) {
      const d = input ? new Date(input) : new Date();
      return {
        unix: () => Math.floor(d.getTime() / 1000),
        valueOf: () => d.getTime(),
        toISOString: () => d.toISOString(),
        format: () => d.toISOString(),
      };
    };
  }
  if (name === "tough-cookie") {
    class CookieJar {
      constructor() { this.__jar = new Map(); }
      setCookieSync(cookie) {
        const first = String(cookie || "").split(";")[0];
        const eq = first.indexOf("=");
        if (eq < 0) return;
        const k = first.slice(0, eq).trim();
        const v = first.slice(eq + 1).trim();
        if (/max-age\s*=\s*0/i.test(String(cookie))) this.__jar.delete(k);
        else if (k) this.__jar.set(k, v);
      }
      getCookieStringSync() {
        return [...this.__jar.entries()]
          .map(([k, v]) => k + "=" + v).join("; ");
      }
      async setCookie(cookie) { this.setCookieSync(cookie); }
      async getCookieString() { return this.getCookieStringSync(); }
    }
    return { CookieJar };
  }
  if (name === "crypto-js") {
    const crypto = require("node:crypto");
    const wrap = (buf) => ({
      __buf: buf,
      toString: () => buf.toString("hex"),
    });
    const hash = (algo) => (msg) =>
      wrap(crypto.createHash(algo).update(String(msg)).digest());
    return {
      MD5: hash("md5"),
      SHA1: hash("sha1"),
      SHA256: hash("sha256"),
      HmacSHA1: (msg, key) => wrap(crypto.createHmac("sha1", String(key))
        .update(String(msg)).digest()),
      HmacSHA256: (msg, key) => wrap(crypto.createHmac("sha256", String(key))
        .update(String(msg)).digest()),
      enc: {
        Base64: { stringify: (w) => w.__buf.toString("base64") },
        Hex: { stringify: (w) => w.__buf.toString("hex") },
        Utf8: {
          stringify: (w) => w.__buf.toString("utf8"),
          parse: (s) => wrap(Buffer.from(String(s), "utf8")),
        },
      },
    };
  }
  if (name === "acorn") {
    // 只需 JJ搜 用到的 parseExpressionAt 解析字符串字面量
    return {
      parseExpressionAt(input, pos) {
        const s = String(input);
        let i = pos;
        while (i < s.length && /\s/.test(s[i])) i++;
        const quote = s[i];
        if (quote !== "'" && quote !== '"' && quote !== String.fromCharCode(96))
          throw new Error("acorn 兜底只支持字符串字面量");
        let j = i + 1;
        while (j < s.length) {
          if (s[j] === "\\") { j += 2; continue; }
          if (s[j] === quote) { j++; break; }
          j++;
        }
        const literal = s.slice(i, j);
        const value = Function('"use strict"; return (' + literal + ");")();
        return { type: "Literal", value, start: i, end: j };
      },
    };
  }
  return null;
}
function __requireShim(name) {
  if (__shimModules[name]) return __shimModules[name];
  if (name.indexOf("@catpaw/") === 0) return __stubModule(name);
  try {
    const m = require(name);
    if (name === "axios") {
      // CatPawOpen 宿主给 axios.defaults 预置了 httpsAgent，OmniBox 的
      // 裸 axios 没有；厂长加载时读 defaults.httpsAgent.options 会直接崩
      const ax = (m && m.default) || m;
      if (ax) {
        ax.defaults = ax.defaults || {};
        if (!ax.defaults.httpsAgent) ax.defaults.httpsAgent = { options: {} };
        if (!ax.defaults.httpAgent) ax.defaults.httpAgent = { options: {} };
      }
    }
    return m;
  } catch (e) {
    const fb = __fallbackModule(name);
    if (fb) return fb;
    throw e;
  }
}

// ---- server 对象（db/config/prefix/inject） ----
function __makeServer(meta) {
  const key = (meta && meta.key) || "site";
  const envUrls = process.env[key.toUpperCase() + "_URLS"] ||
    process.env[key.toUpperCase() + "_URL"] || "";
  const config = {};
  config[key] = envUrls
    ? { urls: envUrls.split(",").map((s) => s.trim()).filter(Boolean),
        url: envUrls.split(",")[0].trim() }
    : {};
  return {
    config,
    prefix: "/spider/" + key + "/3",
    db: {
      getObjectDefault: async (pathKey, def) => {
        try {
          const v = await OmniBox.getCache("catpaw:" + key + ":" + pathKey);
          return v == null ? def : v;
        } catch (e) { return def; }
      },
      // push 是写回（如豆瓣持久化 device），不能空转，否则每次都换新 device
      push: async (pathKey, val) => {
        try { await OmniBox.setCache("catpaw:" + key + ":" + pathKey, val, 2592000); }
        catch (e) { /* 忽略 */ }
      },
      setObject: async (pathKey, val) => {
        try { await OmniBox.setCache("catpaw:" + key + ":" + pathKey, val, 86400); }
        catch (e) { /* 忽略 */ }
      },
    },
    inject: () => {
      const chain = { post: () => chain, get: () => chain,
        payload: () => chain, headers: () => chain,
        json: () => ({}), statusCode: 200 };
      return chain;
    },
  };
}

// ---- 列表返回归一：保证 {page,pagecount,limit,total,list[]} 形状 ----
// 豆瓣等站 search/detail 直接 return {}（无此功能），原样透传会让
// OmniBox 拿到缺 list 的结果；这里统一补齐，extra 字段保留。
function __alignListResult(result, pg) {
  const r = result && typeof result === "object" && !Array.isArray(result)
    ? result : {};
  if (!Array.isArray(r.list)) r.list = [];
  if (r.page == null) r.page = pg || 1;
  if (r.pagecount == null) r.pagecount = r.list.length ? (pg || 1) : 0;
  if (r.limit == null) r.limit = r.list.length;
  if (r.total == null) r.total = r.list.length;
  return r;
}
// ---- detail 返回对齐：vod_play_from/url -> vod_play_sources ----
function __alignDetail(result, reqId) {
  const r = result && typeof result === "object" && !Array.isArray(result)
    ? result : {};
  if (!Array.isArray(r.list)) r.list = [];
  for (const vod of r.list) {
    if (!vod || typeof vod !== "object") continue;
    if (!vod.vod_play_sources) {
      const froms = String(vod.vod_play_from || "").split("$$$").filter(Boolean);
      const groups = String(vod.vod_play_url || "").split("$$$");
      if (froms.length) {
        vod.vod_play_sources = froms.map((name, i) => ({
          name,
          episodes: String(groups[i] || "").split("#").filter(Boolean).map((ep) => {
            const j = ep.indexOf("$");
            return j < 0 ? { name: ep, playId: ep }
              : { name: ep.slice(0, j), playId: ep.slice(j + 1) };
          }),
        })).filter((s) => s.episodes.length);
      }
    }
    // PanSou/TG搜² 等网盘站 detail 不带 vod_id、vod_name 靠搜索缓存，
    // 缓存 miss（重启后直达详情）时为空；补请求 id 与首集名兜底
    if (vod.vod_id == null || vod.vod_id === "") vod.vod_id = reqId || "";
    if (!vod.vod_name) {
      const s0 = Array.isArray(vod.vod_play_sources) && vod.vod_play_sources[0];
      const ep0 = s0 && Array.isArray(s0.episodes) && s0.episodes[0];
      vod.vod_name = (ep0 && ep0.name) || (s0 && s0.name) || "详情";
    }
  }
  return r;
}
function __alignPlay(result) {
  if (!result || typeof result !== "object")
    return { parse: 0, urls: [], header: {} };
  if (Array.isArray(result.urls) && result.urls.length) {
    result.urls = result.urls.map((u) => typeof u === "string"
      ? { name: "播放", url: u } : u).filter((u) => u && u.url);
    if (result.parse == null) result.parse = 0;
    if (!result.header) result.header = {};
    return result;
  }
  // CatVod 形状 {parse,url,header} -> OmniBox {urls:[{name,url}],header,parse}
  let urls = [];
  if (Array.isArray(result.url)) {
    urls = result.url.map((u) => typeof u === "string"
      ? { name: "播放", url: u } : { name: u.name || "播放", url: u.url });
  } else if (typeof result.url === "string" && result.url) {
    urls = [{ name: "播放", url: result.url }];
  }
  return { parse: result.parse != null ? result.parse : 0,
    urls: urls.filter((u) => u.url),
    header: result.header || result.headers || {},
    danmaku: result.danmaku || [] };
}

// ---- 注册捕获 + OmniBox 五函数包装 ----
function __wrapSite(site) {
  const handlers = {};
  const fastify = new Proxy({}, { get: (t, prop) => {
    if (prop === "log") return console;
    return (p, h) => { if (typeof p === "string" && typeof h === "function") handlers[p] = h; };
  }});
  let registered = null;
  const server = __makeServer(site && site.meta);
  async function ensure() {
    if (!registered) {
      registered = (async () => {
        if (site && typeof site.api === "function") await site.api(fastify);
      })();
    }
    return registered;
  }
  async function call(action, body) {
    await ensure();
    const handler = handlers["/" + action];
    if (!handler) {
      if (action === "home") return { class: [], list: [] };
      if (action === "search" || action === "category")
        return { page: 1, pagecount: 0, limit: 0, total: 0, list: [] };
      if (action === "detail") return { list: [] };
      if (action === "play") return { parse: 0, url: "" };
      throw new Error("站点未注册 /" + action);
    }
    const inReq = { body: body || {}, server, query: {}, params: {},
      headers: {} };
    const outResp = { code: () => outResp, status: () => outResp,
      header: () => outResp, send: (x) => x };
    if (handlers["/init"] && !call.__inited) {
      call.__inited = true;
      try { await handlers["/init"](inReq, outResp); } catch (e) { /* 忽略 */ }
    }
    try {
      return await handler(inReq, outResp);
    } catch (e) {
      // TG搜² 等需配置站点地址的站，未配置时抛裸 TypeError: Invalid URL，
      // 用户看不懂；换成带环境变量名的提示（key 见文件头注释）
      if (e && /Invalid URL/.test(String(e.message || e))) {
        const k = ((site && site.meta && site.meta.key) || "site").toUpperCase();
        throw new Error("站点地址未配置或无效，可在 OmniBox 环境变量设置 " +
          k + "_URLS=地址 后重试（原错误：" + e.message + "）");
      }
      throw e;
    }
  }
  const num = (v, d) => { const n = Number(v); return isFinite(n) && n > 0 ? n : d; };
  return {
    home: async (params) => {
      let r = await call("home", Object.assign({}, params));
      // 影探 home 返回 list:[]、推荐在 homeVod；空数组也要合并，
      // 只判 !r.list 会漏掉（立播无 list、影探空 list 两种都要覆盖）
      if (r && (!Array.isArray(r.list) || !r.list.length) &&
          handlers["/homeVod"]) {
        try {
          const hv = await call("homeVod", Object.assign({}, params));
          if (hv && hv.list) r.list = hv.list;
        } catch (e) { /* 忽略 */ }
      }
      r = r || { class: [], list: [] };
      // 搜索型站 home 返回空 class、无 list，OmniBox 打开即空白；
      // 补占位分类让站点能打开并使用搜索
      if (!Array.isArray(r.class) || !r.class.length) {
        r.class = [{ type_id: "__omnibox_search__", type_name: "搜索" }];
      }
      if (!Array.isArray(r.list)) r.list = [];
      return r;
    },
    category: async (params) => {
      params = params || {};
      const tid = params.categoryId != null ? params.categoryId
        : params.tid != null ? params.tid
        : params.type_id != null ? params.type_id
        : params.id != null ? params.id : "";
      const pg = num(params.page || params.pg, 1);
      if (String(tid) === "__omnibox_search__") {
        return { page: pg, pagecount: 1, limit: 0, total: 0, list: [] };
      }
      // 筛选参数宿主可能叫 filters/extend/ext/filter（对象），全认；
      // 旧版只认前两个且把 filter 覆盖成 true，ext/filter 形式会丢筛选
      let filters = params.filters || params.extend || params.ext ||
        (params.filter && typeof params.filter === "object"
          ? params.filter : {}) || {};
      if (typeof filters === "string") {
        try { filters = JSON.parse(filters); } catch (e) { filters = {}; }
      }
      if (!filters || typeof filters !== "object" || Array.isArray(filters))
        filters = {};
      const r = await call("category", Object.assign({}, params, {
        id: String(tid), tid: String(tid), categoryId: String(tid),
        page: pg, pg, filters, extend: filters, ext: filters, filter: true,
      }));
      return __alignListResult(r, pg);
    },
    detail: async (params) => {
      params = params || {};
      let id = params.videoId != null ? params.videoId
        : params.id != null ? params.id
        : params.ids != null ? params.ids : "";
      if (Array.isArray(id)) id = id[0] || "";
      const r = await call("detail", Object.assign({}, params, {
        id: String(id), ids: String(id), videoId: String(id),
      }));
      return __alignDetail(r, String(id));
    },
    search: async (params) => {
      params = params || {};
      const wd = params.keyword != null ? params.keyword
        : params.wd != null ? params.wd : "";
      const pg = num(params.page || params.pg, 1);
      await ensure();
      // 推送站（type 4）没有 /search、/home、/category，只有
      // detail/play 处理分享链接；OmniBox 里搜链接时合成一条结果，
      // 点进去走 detail 网盘展开，否则该站在 OmniBox 里完全打不开
      if (!handlers["/search"] && /^https?:\/\/\S+$/i.test(String(wd).trim())) {
        const link = String(wd).trim();
        return { page: 1, pagecount: 1, limit: 1, total: 1, list: [{
          vod_id: link, vod_name: link, vod_pic: "",
          vod_remarks: "推送链接",
        }] };
      }
      let r = await call("search", Object.assign({}, params, {
        wd: String(wd), keyword: String(wd), page: pg, pg,
      }));
      r = __alignListResult(r, pg);
      // CatVod 文件夹分组（vod_tag=folder）OmniBox 不识别，点击进 detail
      // 会空；展开为各分组的真实结果列表
      if (Array.isArray(r.list) && r.list.length &&
          r.list.every((v) => v && v.vod_tag === "folder")) {
        const merged = [];
        for (const folder of r.list) {
          try {
            const sub = await call("category", {
              id: String(folder.vod_id), tid: String(folder.vod_id),
              categoryId: String(folder.vod_id), page: 1, pg: 1,
            });
            if (sub && Array.isArray(sub.list)) merged.push(...sub.list);
          } catch (e) { /* 单组失败不影响其他组 */ }
        }
        if (merged.length) r.list = merged;
      }
      return r;
    },
    play: async (params) => {
      params = params || {};
      const id = params.playId != null ? params.playId
        : params.id != null ? params.id : "";
      const r = await call("play", Object.assign({}, params, {
        id: String(id), playId: String(id), flag: params.flag || "",
      }));
      return __alignPlay(r);
    },
  };
}

// ==================== 原站点脚本（转换后） ====================
const __site = (() => {
  const module = { exports: {} };
  const exports = module.exports;
const crypto = (() => { const m = __requireShim("node:crypto"); return m && m.default ? m.default : m; })();
const { Readable } = __requireShim("node:stream");
const { deflateSync, deflateRawSync, inflateSync, inflateRawSync } = __requireShim("node:zlib");
const _axios = (() => { const m = __requireShim("axios"); return m && m.default ? m.default : m; })();
const https = (() => { const m = __requireShim("https"); return m && m.default ? m.default : m; })();
const http = (() => { const m = __requireShim("http"); return m && m.default ? m.default : m; })();
var DEFAULT_REQ_TIMEOUT_MS = Number.parseInt(process.env.CATPAW_REQ_TIMEOUT_MS || "20000", 10) || 2e4;
var req = _axios.create({
  timeout: DEFAULT_REQ_TIMEOUT_MS,
  httpsAgent: new https.Agent({ keepAlive: false, rejectUnauthorized: false, maxCachedSessions: 0 }),
  httpAgent: new http.Agent({ keepAlive: false }),
  proxy: false
});
var req_default = req;
var resolvePublicServerBaseUrl = (request, options = {}) => {
  const includePrefix = options.includePrefix !== false;
  const forwardedHost = String(request.headers?.["x-forwarded-host"] || "").split(",")[0].trim();
  const host = forwardedHost || String(request.headers?.host || "").split(",")[0].trim();
  const forwardedProto = String(request.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = forwardedProto || String(request.protocol || "").trim() || (request.socket?.encrypted ? "https" : "http");
  const prefix = includePrefix ? String(request.server?.prefix || "").replace(/\/$/, "") : "";
  if (host) return `${proto}://${host}${prefix}`;
  const address = request.server?.address?.();
  if (address?.url) return `${String(address.url).replace(/\/$/, "")}${prefix}`;
  if (address?.port) return `http://127.0.0.1:${address.port}${prefix}`;
  return prefix || "";
};
var ENDPOINT = "http://103.45.132.22:19987/app/bn/v2";
var PARSERS = [
  [
    "CO4K_",
    "https://co4k.1ljx.com:32010/api/?key=6db7285d-c228-4cee-918e-67a01ef7c3f8&url="
  ],
  [
    "rose_",
    "https://co4k.1ljx.com:32010/api/?key=6db7285d-c228-4cee-918e-67a01ef7c3f8&url="
  ],
  [
    "NBY-",
    "https://api.nbyjson.top:7788/api/?key=8LJohkjTZHC2F9ct48&url="
  ],
  [
    "qsvip-",
    "https://jf.hxx2023.cc/api?key=Uw5rZokFSAywqcLN&url="
  ],
  [
    "qingshan-",
    "https://jf.hxx2023.cc/api?key=Uw5rZokFSAywqcLN&url="
  ],
  [
    "JP-",
    "http://111.170.58.215:4470/api.php?id="
  ],
  [
    "xfy-",
    "http://172.247.189.48:7788/dsxt/api.php?user=xt&key=969632c8da19b3ef8c56e5b51011d5e0&j=19227eae77225a30&url="
  ]
];
var UA = "Dalvik/2.1.0 (Linux; U; Android 11; Pixel 4)";
var GROUP_NAMES = {
  dyttm3u8: "电影天堂",
  bfzym3u8: "暴风资源",
  lzm3u8: "量子资源",
  ffm3u8: "非凡资源",
  qq: "腾讯视频",
  qiyi: "爱奇艺",
  youku: "优酷",
  newxfyun: "咕噜4K",
  xfyun: "咕噜4K二线",
  CO4K: "咖啡4K超清",
  jplink: "金牌极速",
  rose: "玫瑰4K",
  NBY: "蚂蚁资源",
  qsvip: "旋风VIP",
  qingshan: "青山资源"
};
var CLASSES = [["8", "电影"], ["9", "电视剧"], ["10", "综艺"], ["11", "动漫"], ["12", "短剧"], ["6", "纪录片"]].map(([type_id, type_name]) => ({ type_id, type_name }));
var APP_BOOT_BODY = encodeProto([
  [1, "v2"],
  [2, "android"],
  [3, "gulu"],
  [4, encodeProto([
    [1, "咕噜咕噜"],
    [2, "2.3.0"],
    [3, "com.asjdhjhd.mgd.p5"],
    [4, "ac5255c0b1c436df1790e011b772bc1f"],
    // APK 公开签名证书的 MD5 指纹。
    [5, "20127"]
  ])]
]);
function varint(value) {
  let n = BigInt(value);
  if (n < 0n) throw new Error("咕噜字段不能为负数");
  const bytes = [];
  do {
    bytes.push(Number(n & 127n) | (n > 127n ? 128 : 0));
    n >>= 7n;
  } while (n);
  return Buffer.from(bytes);
}
function encodeProto(fields) {
  return Buffer.concat(fields.map(([field2, value]) => {
    if (typeof value === "number" || typeof value === "bigint") {
      return Buffer.concat([varint(field2 * 8), varint(value)]);
    }
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(String(value));
    return Buffer.concat([varint(field2 * 8 + 2), varint(bytes.length), bytes]);
  }));
}
function decodeProto(data) {
  const bytes = Buffer.from(data || []);
  let offset = 0;
  const read = () => {
    let value = 0n;
    for (let shift = 0n; shift < 70n && offset < bytes.length; shift += 7n) {
      const byte = bytes[offset++];
      value |= BigInt(byte & 127) << shift;
      if (!(byte & 128)) return value;
    }
    throw new Error("咕噜 Protobuf varint 截断");
  };
  const fields = [];
  while (offset < bytes.length) {
    const tag = read();
    const field2 = Number(tag >> 3n), wire = Number(tag & 7n);
    if (!field2) throw new Error("咕噜 Protobuf 字段无效");
    if (wire === 0) {
      const value = read();
      fields.push([field2, wire, value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value]);
    } else {
      const length = wire === 2 ? Number(read()) : wire === 1 ? 8 : wire === 5 ? 4 : -1;
      if (length < 0 || !Number.isSafeInteger(length) || offset + length > bytes.length) {
        throw new Error("咕噜 Protobuf 长度无效");
      }
      fields.push([field2, wire, bytes.subarray(offset, offset + length)]);
      offset += length;
    }
  }
  return fields;
}
var field = (fields, id, wire = 2) => fields.find(([f, w]) => f === id && w === wire)?.[2];
var string = (fields, id) => field(fields, id)?.toString("utf8") || "";
var label = (value) => String(value || "").replace(/[$#]/g, "_").trim();
var pageNumber = (value) => Math.max(1, Number.parseInt(value, 10) || 1);
var httpUrl = (value) => /^https?:\/\//i.test(String(value || ""));
var mediaUrl = (value) => /\.(?:m3u8|mp4|mkv|flv|mpd)(?:[?#]|$)/i.test(value);
function rewritePlaylist(content, baseUrl, link) {
  if (!String(content).trimStart().startsWith("#EXTM3U")) throw new Error("咕噜未返回 HLS 播放列表");
  let variant = false;
  const rewrite = (uri, kind) => {
    if (uri.startsWith("data:")) return uri;
    const url = new URL(uri, baseUrl).href;
    if (!httpUrl(url)) throw new Error("咕噜媒体协议不支持");
    return link(url, kind);
  };
  return String(content).split(/\r?\n/).map((line) => {
    const value = line.trim();
    if (!value) return line;
    if (!value.startsWith("#")) {
      const result = rewrite(value, variant ? "hls" : "media");
      variant = false;
      return result;
    }
    if (value.startsWith("#EXT-X-STREAM-INF:")) variant = true;
    const kind = /^#EXT-X-(?:SESSION-)?KEY:/.test(value) ? "key" : /^#EXT-X-MAP:/.test(value) ? "map" : /^#EXT-X-(?:MEDIA|I-FRAME-STREAM-INF|RENDITION-REPORT):/.test(value) ? "hls" : "media";
    return line.replace(/URI="([^"]+)"/g, (_, uri) => `URI="${rewrite(uri, kind)}"`);
  }).join("\n");
}
function binaryType(bytes, kind) {
  if (kind === "key") return "application/octet-stream";
  const head = bytes.subarray(0, 512), text = head.toString("utf8").trimStart();
  if (head.subarray(0, 3).equals(Buffer.from([255, 216, 255])) || head.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) || /^(?:GIF8|RIFF....WEBP)/s.test(head.toString("latin1")) || /^<(?:!doctype|html|\?xml|svg)/i.test(text)) {
    throw new Error("咕噜媒体返回图片或网页");
  }
  if (head[0] === 71 && head[188] === 71) return "video/mp2t";
  if (/^(?:ftyp|styp|moof|moov|sidx)$/.test(head.subarray(4, 8).toString())) return "video/mp4";
  return "application/octet-stream";
}
function mediaLink(base, session, url, kind) {
  return `${base}/proxy/${session}/${kind}/${kind === "hls" ? "index.m3u8" : "segment.bin"}?url=${Buffer.from(url).toString("base64url")}`;
}
async function proxyMedia(request, reply, sessions) {
  const { session, kind } = request.params;
  const context = sessions.get(session), url = Buffer.from(String(request.query.url || ""), "base64url").toString();
  if (!context || context.expires < Date.now()) return reply.code(410).send("播放地址已过期，请重新播放");
  if (!httpUrl(url) || !["hls", "media", "key", "map"].includes(kind)) return reply.code(400).send("无效媒体地址");
  context.expires = Date.now() + 6 * 36e5;
  const headers = { ...context.header };
  if (kind !== "hls" && request.headers.range) headers.Range = request.headers.range;
  try {
    if (kind === "hls") {
      const response2 = await req_default.get(url, { headers, timeout: 15e3, responseType: "text", maxContentLength: 4 * 1024 * 1024 });
      const finalUrl = response2.request?.res?.responseUrl || url;
      const content = rewritePlaylist(response2.data, finalUrl, (uri, type) => mediaLink(context.base, session, uri, type));
      return reply.type("application/vnd.apple.mpegurl").header("Cache-Control", "no-store").send(content);
    }
    const response = await req_default.get(url, { headers, timeout: 15e3, responseType: "stream" });
    const upstream = response.data, iterator = upstream[Symbol.asyncIterator]();
    try {
      const chunks = [];
      let length = 0;
      while (length < 512) {
        const part = await iterator.next();
        if (part.done) break;
        chunks.push(part.value);
        length += part.value.length;
      }
      const head = Buffer.concat(chunks);
      if (!head.length) throw new Error("空媒体响应");
      reply.code(response.status).type(binaryType(head, kind));
      for (const key of ["content-range", "accept-ranges"]) {
        if (response.headers[key]) reply.header(key, response.headers[key]);
      }
      return reply.send(Readable.from((async function* () {
        try {
          yield head;
          for (let part = await iterator.next(); !part.done; part = await iterator.next()) yield part.value;
        } catch {
          throw new Error("咕噜媒体传输中断");
        } finally {
          upstream.destroy();
        }
      })()));
    } catch (error) {
      upstream.destroy();
      throw error;
    }
  } catch {
    return reply.code(502).send("咕噜媒体获取失败");
  }
}
var GuluClient = class {
  constructor(endpoint = ENDPOINT) {
    this.endpoint = endpoint;
    this.session = null;
    this.pending = null;
  }
  async post(data, headers) {
    try {
      const response = await req_default.post(this.endpoint, data, {
        headers: { "User-Agent": UA, "X-Player-Page-Protection": "1", ...headers },
        responseType: "arraybuffer",
        timeout: 15e3
      });
      return Buffer.from(response.data);
    } catch (error) {
      throw new Error(`咕噜接口请求失败 (${error.response?.status || error.code || "network"})`);
    }
  }
  async ensureSession() {
    if (this.session?.expires > Date.now()) return this.session;
    if (this.pending) return this.pending;
    const pending = (async () => {
      const ecdh = crypto.createECDH("prime256v1");
      const publicKey = ecdh.generateKeys();
      const handshakeKey = crypto.randomBytes(16).toString("hex");
      const iv = crypto.randomBytes(16);
      const body = encodeProto([[1, publicKey], [2, "1.0.0"], [3, encodeProto([[1, 1], [2, 1], [3, 1]])]]);
      const cipher = crypto.createCipheriv("aes-256-cbc", Buffer.from(handshakeKey), iv);
      const encrypted = Buffer.concat([cipher.update(deflateSync(body, { level: 5 })), cipher.final()]);
      const response = await this.post(Buffer.from(Buffer.concat([iv, encrypted]).toString("base64")), {
        "Content-Type": "text/plain",
        "X-Handshake-Key": handshakeKey
      });
      const blob = Buffer.from(response.toString("utf8").trim(), "base64");
      if (blob.length < 32) throw new Error("咕噜握手响应不完整");
      const decipher = crypto.createDecipheriv("aes-256-cbc", Buffer.from(handshakeKey), blob.subarray(0, 16));
      const fields = decodeProto(inflateSync(Buffer.concat([decipher.update(blob.subarray(16)), decipher.final()])));
      const id = string(fields, 1), serverPublicKey = field(fields, 2);
      if (!id || serverPublicKey?.length !== 65) throw new Error("咕噜握手未返回有效会话");
      const shared = ecdh.computeSecret(serverPublicKey);
      const mac = crypto.createHmac("sha256", id).update(shared).digest();
      const key = crypto.createHmac("sha256", mac).update(Buffer.from("v2-session")).digest();
      const session = { id, key, device: crypto.randomBytes(16).toString("hex"), expires: Date.now() + 3 * 36e5 };
      await this.request(session, 1, 0, APP_BOOT_BODY);
      this.session = session;
      return session;
    })();
    this.pending = pending;
    try {
      return await pending;
    } finally {
      if (this.pending === pending) this.pending = null;
    }
  }
  async request(session, api, action, body) {
    const timestamp = Date.now();
    const inner = encodeProto([[1, timestamp], [2, api], [3, action], [4, session.device], [5, ""], [6, body], [7, timestamp]]);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", session.key, iv);
    const ciphertext = Buffer.concat([cipher.update(deflateRawSync(inner)), cipher.final()]);
    const outer = encodeProto([[1, timestamp], [2, Buffer.concat([iv, ciphertext, cipher.getAuthTag()])]]);
    const raw = await this.post(outer, { "Content-Type": "application/x-protobuf", "X-Session-Id": session.id });
    const blob = field(decodeProto(raw), 2);
    if (!blob || blob.length < 28) throw new Error("咕噜会话响应无效");
    const decipher = crypto.createDecipheriv("aes-256-gcm", session.key, blob.subarray(0, 12));
    decipher.setAuthTag(blob.subarray(-16));
    const response = inflateRawSync(Buffer.concat([decipher.update(blob.subarray(12, -16)), decipher.final()]));
    const envelope = decodeProto(response);
    const status = field(envelope, 2, 0) || 0;
    if (status !== 0 && status !== 200) throw new Error(`咕噜上游返回 ${status}`);
    return field(envelope, 4) || Buffer.alloc(0);
  }
  async call(api, action, body = Buffer.alloc(0)) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const session = await this.ensureSession();
      try {
        return await this.request(session, api, action, body);
      } catch (error) {
        if (this.session === session) this.session = null;
        if (attempt) throw new Error(`咕噜请求失败：${error.message}`);
      }
    }
  }
};
function parseItem(data) {
  const fields = decodeProto(data);
  const id = field(fields, 1, 0), name = string(fields, 3);
  if (!id || !name) return null;
  return {
    vod_id: String(id),
    vod_name: name,
    vod_pic: string(fields, 6) || string(fields, 7),
    vod_remarks: string(fields, 11) || string(fields, 9) || string(fields, 20),
    vod_year: String(field(fields, 2, 0) || ""),
    vod_area: string(fields, 16),
    type_name: fields.filter(([f, w]) => f === 17 && w === 2).map(([, , v]) => v.toString()).slice(0, 2).join("、")
  };
}
function parseItems(data) {
  const fields = decodeProto(data);
  for (const id of [66, 1]) {
    const items = fields.filter(([f, w]) => f === id && w === 2).map(([, , v]) => parseItem(v)).filter(Boolean);
    if (items.length) return items;
  }
  return [];
}
function pageResult(page, list) {
  return { page, pagecount: list.length >= 10 ? page + 1 : page, limit: 20, list };
}
function parseDetail(data, id) {
  const fields = decodeProto(data), groups = [];
  for (const [, , group] of fields.filter(([f, w]) => f === 75 && w === 2)) {
    const entries = decodeProto(group), code = string(entries, 1), episodes = [];
    for (const [, , entry] of entries.filter(([f, w]) => f === 2 && w === 2)) {
      const ep = decodeProto(entry), url = string(ep, 3);
      if (!url) continue;
      let name = string(ep, 4);
      if (!name || /^\d+$/.test(name)) name = `第${name || field(ep, 1, 0) || episodes.length + 1}集`;
      const playId = Buffer.from(JSON.stringify({ url, source: code })).toString("base64url");
      episodes.push(`${label(name)}$${playId}`);
    }
    if (episodes.length) groups.push({ name: label(GROUP_NAMES[code] || code || "线路"), episodes });
  }
  const texts = (id2) => fields.filter(([f, w]) => f === id2 && w === 2).map(([, , v]) => v.toString());
  return {
    vod_id: String(id),
    vod_name: string(fields, 5),
    vod_pic: string(fields, 13),
    vod_content: (string(fields, 21) || string(fields, 6)).replace(/<[^>]+>/g, ""),
    vod_remarks: string(fields, 22),
    vod_year: string(fields, 30),
    vod_actor: texts(17).join("、"),
    vod_director: texts(18).join("、"),
    type_name: texts(11).slice(0, 3).join("、"),
    vod_play_from: groups.map((g) => g.name).join("$$$"),
    vod_play_url: groups.map((g) => g.episodes.join("#")).join("$$$")
  };
}
var gulu_default = {
  meta: { key: "gulu", name: "咕噜", type: 3 },
  api: async (fastify) => {
    const client = new GuluClient();
    const sessions = new Map();
    const category = async (request) => {
      const body = request.body || {}, page = pageNumber(body.page);
      const data = await client.call(3, 66, encodeProto([[1, Number(body.id || 9)], [2, page]]));
      return pageResult(page, parseItems(data));
    };
    fastify.post("/init", async () => {
      await client.ensureSession();
      return {};
    });
    fastify.post("/home", async () => ({ class: CLASSES, filters: {}, list: (await category({ body: { id: 9 } })).list }));
    fastify.post("/category", category);
    fastify.post("/search", async (request) => {
      const body = request.body || {}, page = pageNumber(body.page), keyword = String(body.wd || "").trim();
      if (!keyword) return pageResult(page, []);
      const data = await client.call(3, 61, encodeProto([[1, keyword], [2, page], [5, encodeProto([[1, 1], [2, 0], [3, "vod_hits_week"]])]]));
      return pageResult(page, parseItems(data));
    });
    fastify.post("/detail", async (request) => {
      const id = String(request.body?.id || "");
      if (!/^\d+$/.test(id)) return { list: [] };
      const data = await client.call(3, 62, encodeProto([[1, BigInt(id)], [4, "APP_PLATFORM_ANDROID_TV"], [5, 0]]));
      return { list: data.length ? [parseDetail(data, id)] : [] };
    });
    fastify.post("/play", async (request) => {
      const id = String(request.body?.id || "");
      let raw = id;
      if (!httpUrl(raw)) {
        try {
          raw = JSON.parse(Buffer.from(id, "base64url").toString()).url || id;
        } catch {
        }
      }
      let url = raw, header = { "User-Agent": "Mozilla/5.0" };
      if (!httpUrl(raw)) {
        const parser = PARSERS.find(([prefix]) => raw.startsWith(prefix))?.[1];
        if (!parser) return { parse: 0, url: "", msg: "当前线路暂无可用解析，请选择咕噜4K或其他线路" };
        try {
          const response = await req_default.get(parser + encodeURIComponent(raw), {
            headers: { "User-Agent": "okhttp/4.1.0", Referer: "https://glgl.tv/" },
            timeout: 15e3
          });
          const data = typeof response.data === "string" ? JSON.parse(response.data) : response.data;
          if (!httpUrl(data?.url)) throw new Error("无播放地址");
          url = data.url;
          header = { ...header, ...data.header || data.headers || {} };
        } catch {
          return { parse: 0, url: "", msg: "当前线路解析失败，请选择其他线路" };
        }
      }
      if (!/\.m3u8(?:[?#]|$)/i.test(url)) return { parse: mediaUrl(url) || url !== raw ? 0 : 1, url, header };
      for (const [key, value] of sessions) if (value.expires < Date.now()) sessions.delete(key);
      if (sessions.size >= 64) sessions.delete(sessions.keys().next().value);
      const session = crypto.randomBytes(12).toString("hex"), base = resolvePublicServerBaseUrl(request);
      sessions.set(session, { base, header, expires: Date.now() + 6 * 36e5 });
      return { parse: 0, url: mediaLink(base, session, url, "hls") };
    });
    fastify.get("/proxy/:session/:kind/:end", (request, reply) => proxyMedia(request, reply, sessions));
  }
};
module.exports = gulu_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
