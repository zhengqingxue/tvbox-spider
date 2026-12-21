// @name 豆哔
// @author
// @description OmniBox 影视源（key: doubi）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/豆哔[影视].js

/**
 * 豆哔（key: doubi）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/豆哔.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：DOUBI_URLS=地址1,地址2（覆盖站点默认地址）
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
const { createHash, randomBytes } = __requireShim("node:crypto");
const axios = (() => { const m = __requireShim("axios"); return m && m.default ? m.default : m; })();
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
var getCookieCache = async (server) => {
  const obj = await server.db.getObjectDefault("/doubi", {});
  return String(obj?.cookie || "").trim();
};
var BILI_API = "https://api.bilibili.com";
var LIVE_API = "https://api.live.bilibili.com";
var BILI_HOME = "https://www.bilibili.com";
var PAGE_SIZE = 20;
var PLAY_ID_PREFIX = "doubi_";
var WBI_CACHE_TTL = 60 * 60 * 1e3;
var VISITOR_COOKIE_CACHE_TTL = 6 * 60 * 60 * 1e3;
var DASH_SESSION_MAX = 256;
var DASH_SESSION_MIN_TTL = 2 * 60 * 60 * 1e3;
var DASH_SESSION_MAX_TTL = 6 * 60 * 60 * 1e3;
var DASH_SESSION_EXPIRY_MARGIN = 60 * 1e3;
var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
var BASE_HEADERS = {
  "User-Agent": USER_AGENT,
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
  Referer: BILI_HOME + "/"
};
var PLAY_HEADERS = {
  "User-Agent": USER_AGENT,
  Referer: BILI_HOME + "/"
};
var dashSessions = new Map();
var CATEGORIES = [
  { type_id: "recommend", type_name: "推荐" },
  { type_id: "live", type_name: "直播" },
  { type_id: "1", type_name: "番剧" },
  { type_id: "2", type_name: "电影" },
  { type_id: "3", type_name: "纪录片" },
  { type_id: "4", type_name: "国创" },
  { type_id: "5", type_name: "电视剧" },
  { type_id: "7", type_name: "综艺" },
  { type_id: "rank", type_name: "排行榜" },
  { type_id: "popular", type_name: "综合热门" },
  { type_id: "weekly", type_name: "每周必看" },
  { type_id: "precious", type_name: "入站必刷" },
  { type_id: "favorite", type_name: "我的收藏" }
];
var PGC_ORDER_VALUES = {
  1: [
    { n: "追番人数", v: "3" },
    { n: "更新时间", v: "0" },
    { n: "最高评分", v: "4" },
    { n: "播放数量", v: "2" },
    { n: "开播时间", v: "5" }
  ],
  2: [
    { n: "播放数量", v: "2" },
    { n: "更新时间", v: "0" },
    { n: "上映时间", v: "6" },
    { n: "最高评分", v: "4" }
  ],
  3: [
    { n: "播放数量", v: "2" },
    { n: "最高评分", v: "4" },
    { n: "更新时间", v: "0" },
    { n: "上映时间", v: "6" },
    { n: "弹幕数量", v: "1" }
  ],
  4: [
    { n: "追番人数", v: "3" },
    { n: "更新时间", v: "0" },
    { n: "最高评分", v: "4" },
    { n: "播放数量", v: "2" },
    { n: "开播时间", v: "5" }
  ],
  5: [
    { n: "播放数量", v: "2" },
    { n: "更新时间", v: "0" },
    { n: "弹幕数量", v: "1" },
    { n: "最高评分", v: "4" },
    { n: "追剧人数", v: "3" }
  ],
  7: [
    { n: "最多播放", v: "2" },
    { n: "最近更新", v: "0" },
    { n: "最新上映", v: "6" },
    { n: "最高评分", v: "4" },
    { n: "弹幕数量", v: "1" }
  ]
};
var RANK_VALUES = [
  { n: "全部", v: "rank-all" },
  { n: "番剧", v: "rank-pgc-1" },
  { n: "国创", v: "rank-pgc-4" },
  { n: "纪录片", v: "rank-pgc-3" },
  { n: "电影", v: "rank-pgc-2" },
  { n: "电视剧", v: "rank-pgc-5" },
  { n: "综艺", v: "rank-pgc-7" },
  { n: "动画", v: "rank-1005" },
  { n: "游戏", v: "rank-1008" },
  { n: "鬼畜", v: "rank-1007" },
  { n: "音乐", v: "rank-1003" },
  { n: "舞蹈", v: "rank-1004" },
  { n: "影视", v: "rank-1001" },
  { n: "娱乐", v: "rank-1002" },
  { n: "知识", v: "rank-1010" },
  { n: "科技数码", v: "rank-1012" },
  { n: "美食", v: "rank-1020" },
  { n: "汽车", v: "rank-1013" },
  { n: "时尚美妆", v: "rank-1014" },
  { n: "体育运动", v: "rank-1018" },
  { n: "动物", v: "rank-1024" }
];
var QUALITY_NAME_MAP = {
  127: "8K",
  126: "杜比视界",
  125: "HDR 真彩",
  120: "4K",
  116: "1080P 高帧率",
  112: "1080P 高码率",
  80: "1080P",
  74: "720P 高帧率",
  64: "720P",
  32: "480P",
  16: "360P",
  6: "240P"
};
var LIVE_QUALITY_NAME_MAP = {
  1e4: "原画",
  400: "蓝光",
  250: "超清",
  150: "高清",
  80: "流畅"
};
var MIXIN_KEY_ENC_TAB = [
  46,
  47,
  18,
  2,
  53,
  8,
  23,
  32,
  15,
  50,
  10,
  31,
  58,
  3,
  45,
  35,
  27,
  43,
  5,
  49,
  33,
  9,
  42,
  19,
  29,
  28,
  14,
  39,
  12,
  38,
  41,
  13,
  37,
  48,
  7,
  16,
  24,
  55,
  40,
  61,
  26,
  17,
  0,
  1,
  60,
  51,
  30,
  4,
  22,
  25,
  54,
  21,
  56,
  59,
  6,
  63,
  57,
  62,
  11,
  36,
  20,
  34,
  44,
  52
];
var wbiKeysCache = {
  imgKey: "",
  subKey: "",
  timestamp: 0
};
var visitorCookieCache = {
  value: "",
  timestamp: 0
};
function text(value) {
  return String(value == null ? "" : value).trim();
}
function cleanHtml(value) {
  return text(value).replace(/<em\b[^>]*>/gi, "").replace(/<\/em>/gi, "").replace(/<[^>]+>/g, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/\s+/g, " ").trim();
}
function safePlayName(value, fallback) {
  return (cleanHtml(value) || fallback).replace(/[$#\r\n]+/g, " ").replace(/\s+/g, " ").trim() || fallback;
}
function normalizeImage(value) {
  const url = text(value);
  if (url.startsWith("//")) return "https:" + url;
  return url;
}
function parsePositiveInt(value, fallback = 1) {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}
function compactNumber(value, suffix) {
  const number = Number.parseInt(value, 10);
  if (!Number.isFinite(number) || number < 0) return "";
  if (number >= 1e8) {
    return (number / 1e8).toFixed(1).replace(/\.0$/, "") + "亿" + suffix;
  }
  if (number >= 1e4) {
    return (number / 1e4).toFixed(1).replace(/\.0$/, "") + "万" + suffix;
  }
  return number + suffix;
}
function formatUnixDate(value) {
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return "";
  const date = new Date(timestamp * 1e3);
  if (Number.isNaN(date.getTime())) return "";
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}
function getCookie(inReq) {
  return getCookieCache(inReq?.server).catch(() => "");
}
async function getVisitorCookie() {
  const now = Date.now();
  if (visitorCookieCache.value && now - visitorCookieCache.timestamp < VISITOR_COOKIE_CACHE_TTL) {
    return visitorCookieCache.value;
  }
  try {
    const data = ensureSuccess(
      await requestJson(BILI_API + "/x/frontend/finger/spi"),
      "获取匿名访客标识"
    );
    const buvid3 = text(data?.data?.b_3);
    const buvid4 = text(data?.data?.b_4);
    if (!buvid3 && !buvid4) throw new Error("匿名访客接口缺少 buvid");
    visitorCookieCache = {
      value: [
        buvid3 ? "buvid3=" + buvid3 : "",
        buvid4 ? "buvid4=" + buvid4 : "",
        "b_nut=" + Math.floor(now / 1e3)
      ].filter(Boolean).join("; "),
      timestamp: now
    };
    return visitorCookieCache.value;
  } catch (error) {
    if (visitorCookieCache.value) return visitorCookieCache.value;
    throw error;
  }
}
async function getApiCookie(inReq) {
  const cookie = await getCookie(inReq);
  if (cookie) return cookie;
  try {
    return await getVisitorCookie();
  } catch (_) {
    return "";
  }
}
function buildHeaders(cookie = "", referer = BILI_HOME + "/") {
  const headers = {
    ...BASE_HEADERS,
    Referer: referer
  };
  if (cookie) headers.Cookie = cookie;
  return headers;
}
async function requestJson(url, options = {}) {
  const response = await req_default.get(url, {
    params: options.params,
    headers: {
      ...buildHeaders(options.cookie, options.referer),
      ...options.headers || {}
    },
    timeout: options.timeout || 15e3,
    validateStatus: () => true
  });
  const status = Number(response?.status);
  if (Number.isFinite(status) && (status < 200 || status >= 400)) {
    throw new Error("HTTP " + status + " @ " + url);
  }
  let data = response?.data;
  if (Buffer.isBuffer(data)) data = data.toString("utf8");
  if (typeof data === "string") {
    if (/<!doctype\s+html/i.test(data)) {
      throw new Error("请求被哔哩哔哩风控拦截");
    }
    try {
      data = JSON.parse(data || "{}");
    } catch (_) {
      throw new Error("哔哩哔哩接口返回了非 JSON 数据");
    }
  }
  return data || {};
}
function ensureSuccess(data, label) {
  if (Number(data?.code) !== 0) {
    throw new Error(text(data?.message || data?.msg) || label + "失败");
  }
  return data;
}
function getMixinKey(origin) {
  return MIXIN_KEY_ENC_TAB.map((index) => origin[index] || "").join("").slice(0, 32);
}
function extractWbiKey(url) {
  const pathname = new URL(url).pathname;
  const filename = pathname.slice(pathname.lastIndexOf("/") + 1);
  return filename.slice(0, filename.lastIndexOf("."));
}
async function getWbiKeys(inReq) {
  const now = Date.now();
  if (wbiKeysCache.imgKey && wbiKeysCache.subKey && now - wbiKeysCache.timestamp < WBI_CACHE_TTL) {
    return wbiKeysCache;
  }
  try {
    const data = await requestJson(BILI_API + "/x/web-interface/nav", {
      cookie: await getApiCookie(inReq)
    });
    const wbi = data?.data?.wbi_img;
    if (!wbi?.img_url || !wbi?.sub_url) {
      if (wbiKeysCache.imgKey && wbiKeysCache.subKey) return wbiKeysCache;
      throw new Error("无法获取 WBI 密钥");
    }
    wbiKeysCache = {
      imgKey: extractWbiKey(wbi.img_url),
      subKey: extractWbiKey(wbi.sub_url),
      timestamp: now
    };
    return wbiKeysCache;
  } catch (error) {
    if (wbiKeysCache.imgKey && wbiKeysCache.subKey) return wbiKeysCache;
    throw error;
  }
}
function buildWbiUrl(path, params, keys) {
  const mixinKey = getMixinKey(keys.imgKey + keys.subKey);
  const signed = {
    ...params,
    wts: Math.floor(Date.now() / 1e3)
  };
  const query = Object.keys(signed).filter((key) => signed[key] !== void 0 && signed[key] !== null).sort().map((key) => {
    const value = String(signed[key]).replace(/[!'()*]/g, "");
    return encodeURIComponent(key) + "=" + encodeURIComponent(value);
  }).join("&");
  const signature = createHash("md5").update(query + mixinKey).digest("hex");
  const base = path.startsWith("http") ? path : BILI_API + path;
  return base + "?" + query + "&w_rid=" + signature;
}
async function requestWbi(path, params, inReq, options = {}) {
  const keys = await getWbiKeys(inReq);
  return requestJson(buildWbiUrl(path, params, keys), {
    ...options,
    cookie: text(options.cookie) || await getApiCookie(inReq)
  });
}
function buildPageResult(page, list, options = {}) {
  const limit = options.limit || PAGE_SIZE;
  const numericTotal = Number(options.total);
  const hasTotal = Number.isFinite(numericTotal) && numericTotal >= 0;
  let pagecount;
  if (options.fixed) {
    pagecount = 1;
  } else if (hasTotal) {
    pagecount = Math.max(page, 1, Math.ceil(numericTotal / limit));
  } else {
    const hasMore = options.hasMore ?? list.length >= limit;
    pagecount = page + (hasMore ? 1 : 0);
  }
  return {
    page,
    pagecount,
    limit,
    total: hasTotal ? numericTotal : (page - 1) * limit + list.length + (pagecount > page ? 1 : 0),
    list
  };
}
function emptyPage(page, options = {}) {
  return buildPageResult(page, [], {
    limit: options.limit || PAGE_SIZE,
    total: 0,
    fixed: options.fixed ?? false
  });
}
function mapUgcVod(item = {}, extra = {}) {
  const bvid = text(item.bvid || item.card_detail?.bvid);
  const aid = text(item.aid || item.param);
  if (!bvid && !aid) return null;
  const viewText = text(item.cover_left_text_1) || compactNumber(item.stat?.view ?? item.play ?? item.cnt_info?.play, extra.viewSuffix || "播放");
  return {
    vod_id: bvid ? "video_" + bvid : "video_aid_" + aid,
    vod_name: cleanHtml(item.title || item.name),
    vod_pic: normalizeImage(item.pic || item.cover),
    vod_remarks: viewText,
    type_name: text(item.tname || item.typename),
    ...extra.topRightRemarks ? { topRightRemarks: extra.topRightRemarks } : {}
  };
}
function mapPgcVod(item = {}, extra = {}) {
  const seasonId = text(item.season_id || item.season_id_str);
  if (!seasonId) return null;
  const view = item.stat?.view;
  const follow = item.stat?.follow;
  const stats = [
    view == null ? "" : compactNumber(view, "播放"),
    follow == null ? "" : compactNumber(follow, "追番")
  ].filter(Boolean).join(" · ");
  return {
    vod_id: "pgc_" + seasonId,
    vod_name: cleanHtml(item.title),
    vod_pic: normalizeImage(item.cover || item.pic),
    vod_remarks: text(item.index_show || item.label) || stats,
    ...extra.topRightRemarks ? { topRightRemarks: extra.topRightRemarks } : {}
  };
}
function mapLiveVod(item = {}, extra = {}) {
  const roomId = text(item.roomid || item.room_id);
  if (!roomId) return null;
  return {
    vod_id: "live_" + roomId,
    vod_name: cleanHtml(item.title || item.uname),
    vod_pic: normalizeImage(item.cover || item.pic || item.user_cover),
    vod_remarks: compactNumber(item.online, "观看"),
    ...extra.topRightRemarks ? { topRightRemarks: extra.topRightRemarks } : {}
  };
}
function createBaseFilters() {
  const filters = {};
  for (const [typeId, values] of Object.entries(PGC_ORDER_VALUES)) {
    filters[typeId] = [{
      key: "order",
      name: "",
      init: values[0]?.v || "",
      value: values.map((item) => ({ ...item }))
    }];
  }
  filters.rank = [{
    key: "rank",
    name: "",
    init: RANK_VALUES[0].v,
    value: RANK_VALUES.map((item) => ({ ...item }))
  }];
  filters.weekly = [{
    key: "number",
    name: "",
    init: "",
    value: []
  }];
  filters.favorite = [{
    key: "folder",
    name: "",
    init: "",
    value: []
  }];
  return filters;
}
async function getWeeklyValues(inReq) {
  const data = ensureSuccess(
    await requestWbi("/x/web-interface/popular/series/list", {}, inReq),
    "获取每周必看期数"
  );
  return (data?.data?.list || []).map((item) => ({
    n: text(item.name) || "第" + text(item.number) + "期",
    v: text(item.number)
  })).filter((item) => item.v);
}
async function getFavoriteValues(inReq) {
  const cookie = await getCookie(inReq);
  if (!cookie) return [];
  const nav = ensureSuccess(
    await requestJson(BILI_API + "/x/web-interface/nav", { cookie }),
    "获取用户信息"
  );
  const mid = text(nav?.data?.mid);
  if (!mid) return [];
  const data = ensureSuccess(
    await requestJson(BILI_API + "/x/v3/fav/folder/created/list-all", {
      cookie,
      params: { up_mid: mid, type: 2 }
    }),
    "获取收藏夹"
  );
  return (data?.data?.list || []).map((item) => ({ n: text(item.title), v: text(item.id) })).filter((item) => item.n && item.v);
}
function encodePlayId(meta) {
  const base64 = Buffer.from(JSON.stringify(meta), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return PLAY_ID_PREFIX + base64;
}
function decodePlayId(value) {
  const raw = text(value);
  if (raw.startsWith(PLAY_ID_PREFIX)) {
    try {
      const encoded = raw.slice(PLAY_ID_PREFIX.length).replace(/-/g, "+").replace(/_/g, "/");
      const padded = encoded + "=".repeat((4 - encoded.length % 4) % 4);
      const parsed = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }
  if (raw.startsWith("live_")) {
    return { t: "live", r: raw.slice("live_".length) };
  }
  const ugcMatch = raw.match(/^video_(?:(aid)_(\d+)|(BV[0-9A-Za-z]+))_(\d+)$/);
  if (ugcMatch) {
    return {
      t: "ugc",
      a: ugcMatch[1] ? ugcMatch[2] : "",
      b: ugcMatch[3] || "",
      c: ugcMatch[4]
    };
  }
  const pgcMatch = raw.match(/^(\d+)_(\d+)$/);
  if (pgcMatch) {
    return { t: "pgc", e: pgcMatch[1], c: pgcMatch[2] };
  }
  return null;
}
async function init(_inReq, _outResp) {
  return {};
}
async function home(inReq, _outResp) {
  const filters = createBaseFilters();
  const [weeklyResult, favoriteResult] = await Promise.allSettled([
    getWeeklyValues(inReq),
    getFavoriteValues(inReq)
  ]);
  if (weeklyResult.status === "fulfilled") {
    filters.weekly[0].value = weeklyResult.value;
    filters.weekly[0].init = weeklyResult.value[0]?.v || "";
  }
  if (favoriteResult.status === "fulfilled") {
    filters.favorite[0].value = favoriteResult.value;
    filters.favorite[0].init = favoriteResult.value[0]?.v || "";
  }
  return {
    class: CATEGORIES.map((item) => ({ ...item })),
    filters
  };
}
async function categoryRecommend(inReq, page) {
  const cookie = await getCookie(inReq);
  let data;
  if (cookie) {
    try {
      data = await requestWbi("/x/web-interface/wbi/index/top/feed/rcmd", {
        ps: PAGE_SIZE,
        fresh_idx: page
      }, inReq, { cookie });
      ensureSuccess(data, "获取推荐视频");
    } catch (error) {
      console.error("doubi personalized recommend failed:", error.message);
    }
  }
  if (!data || Number(data.code) !== 0) {
    data = ensureSuccess(
      await requestJson("https://app.bilibili.com/x/v2/feed/index", {
        params: {
          login_event: 1,
          feed_version: 1,
          ps: PAGE_SIZE,
          fresh_idx: page
        }
      }),
      "获取推荐视频"
    );
  }
  const items = data?.data?.item || data?.data?.items || [];
  const list = items.filter((item) => item.card_goto === "av" || item.goto === "av" || item.bvid).map((item) => mapUgcVod(item, { viewSuffix: "观看" })).filter((item) => item?.vod_id && item.vod_name);
  const apiHasMore = data?.data?.has_more;
  return buildPageResult(page, list, {
    hasMore: apiHasMore == null ? list.length > 0 : Boolean(apiHasMore)
  });
}
async function categoryLive(inReq, page) {
  const data = ensureSuccess(
    await requestJson(LIVE_API + "/xlive/web-interface/v1/webMain/getMoreRecList", {
      params: { platform: "web", page },
      cookie: await getCookie(inReq)
    }),
    "获取直播推荐"
  );
  const items = data?.data?.recommend_room_list || data?.data?.list || [];
  const list = items.map(mapLiveVod).filter((item) => item?.vod_id && item.vod_name);
  const apiHasMore = data?.data?.has_more;
  return buildPageResult(page, list, {
    hasMore: apiHasMore == null ? list.length > 0 : Boolean(apiHasMore)
  });
}
async function categoryPopular(inReq, page) {
  const data = ensureSuccess(
    await requestJson(BILI_API + "/x/web-interface/popular", {
      params: { pn: page, ps: PAGE_SIZE },
      cookie: await getCookie(inReq)
    }),
    "获取综合热门"
  );
  const list = (data?.data?.list || []).map(mapUgcVod).filter((item) => item?.vod_id && item.vod_name);
  return buildPageResult(page, list, {
    hasMore: !data?.data?.no_more && list.length >= PAGE_SIZE
  });
}
async function categoryPrecious(inReq, page) {
  if (page > 1) return emptyPage(page, { fixed: true });
  const data = ensureSuccess(
    await requestJson(BILI_API + "/x/web-interface/popular/precious", {
      cookie: await getCookie(inReq)
    }),
    "获取入站必刷"
  );
  const list = (data?.data?.list || []).map(mapUgcVod).filter((item) => item?.vod_id && item.vod_name);
  return buildPageResult(1, list, { fixed: true, total: list.length });
}
async function categoryPgc(inReq, typeId, page, filters) {
  const values = PGC_ORDER_VALUES[typeId] || [];
  const order = text(filters.order) || values[0]?.v || "2";
  const data = ensureSuccess(
    await requestJson(BILI_API + "/pgc/season/index/result", {
      params: {
        order,
        pagesize: PAGE_SIZE,
        type: 1,
        season_type: typeId,
        page,
        season_status: -1
      },
      cookie: await getCookie(inReq)
    }),
    "获取 PGC 列表"
  );
  const list = (data?.data?.list || []).map(mapPgcVod).filter((item) => item?.vod_id && item.vod_name);
  return buildPageResult(page, list, {
    total: data?.data?.total,
    hasMore: list.length >= PAGE_SIZE
  });
}
async function categoryWeekly(inReq, page, filters) {
  if (page > 1) return emptyPage(page, { fixed: true });
  let number = text(filters.number);
  if (!number) {
    const periods = await getWeeklyValues(inReq);
    number = periods[0]?.v || "";
  }
  if (!number) throw new Error("没有可用的每周必看期数");
  const data = ensureSuccess(
    await requestWbi("/x/web-interface/popular/series/one", { number }, inReq),
    "获取每周必看"
  );
  const list = (data?.data?.list || []).map(mapUgcVod).filter((item) => item?.vod_id && item.vod_name);
  return buildPageResult(1, list, { fixed: true, total: list.length });
}
async function categoryRank(inReq, page, filters) {
  if (page > 1) return emptyPage(page, { fixed: true });
  const rank = text(filters.rank) || RANK_VALUES[0].v;
  const cookie = await getCookie(inReq);
  let data;
  let items;
  let mapper;
  if (rank.startsWith("rank-pgc-")) {
    const seasonType = rank.slice("rank-pgc-".length);
    const endpoint = seasonType === "1" ? "/pgc/web/rank/list" : "/pgc/season/rank/web/list";
    data = ensureSuccess(
      await requestWbi(endpoint, {
        day: 3,
        season_type: seasonType,
        web_location: "333.934"
      }, inReq, { cookie }),
      "获取 PGC 排行榜"
    );
    items = data?.result?.list || data?.data?.list || [];
    mapper = mapPgcVod;
  } else {
    const rid = rank === "rank-all" ? "0" : rank.slice("rank-".length);
    data = ensureSuccess(
      await requestWbi("/x/web-interface/ranking/v2", {
        rid,
        type: "all",
        web_location: "333.934"
      }, inReq, { cookie }),
      "获取排行榜"
    );
    items = data?.data?.list || [];
    mapper = mapUgcVod;
  }
  const list = items.map(mapper).filter((item) => item?.vod_id && item.vod_name);
  return buildPageResult(1, list, { fixed: true, total: list.length });
}
async function categoryFavorite(inReq, page, filters) {
  const cookie = await getCookie(inReq);
  if (!cookie) throw new Error("我的收藏需要配置 B 站 Cookie");
  let folder = text(filters.folder);
  if (!folder) {
    const folders = await getFavoriteValues(inReq);
    folder = folders[0]?.v || "";
  }
  if (!folder) throw new Error("没有可用的收藏夹");
  const data = ensureSuccess(
    await requestJson(BILI_API + "/x/v3/fav/resource/list", {
      params: {
        media_id: folder,
        pn: page,
        ps: PAGE_SIZE,
        order: "mtime",
        type: 0,
        tid: 0,
        platform: "web"
      },
      cookie
    }),
    "获取收藏视频"
  );
  const list = (data?.data?.medias || []).map((item) => mapUgcVod(item, { viewSuffix: "观看" })).filter((item) => item?.vod_id && item.vod_name);
  return buildPageResult(page, list, {
    total: data?.data?.info?.media_count,
    hasMore: Boolean(data?.data?.has_more)
  });
}
async function category(inReq, _outResp) {
  const typeId = text(inReq.body?.id || "recommend");
  const page = parsePositiveInt(inReq.body?.page, 1);
  const filters = inReq.body?.filters || {};
  try {
    if (typeId === "recommend") return await categoryRecommend(inReq, page);
    if (typeId === "live") return await categoryLive(inReq, page);
    if (typeId === "popular") return await categoryPopular(inReq, page);
    if (typeId === "precious") return await categoryPrecious(inReq, page);
    if (typeId === "weekly") return await categoryWeekly(inReq, page, filters);
    if (typeId === "rank") return await categoryRank(inReq, page, filters);
    if (typeId === "favorite") return await categoryFavorite(inReq, page, filters);
    if (PGC_ORDER_VALUES[typeId]) return await categoryPgc(inReq, typeId, page, filters);
    return emptyPage(page);
  } catch (error) {
    console.error("doubi category failed:", typeId, error.message);
    return {
      ...emptyPage(page),
      error: error.message
    };
  }
}
function buildUgcPlayList(video = {}, mode = "") {
  const pages = Array.isArray(video.pages) ? video.pages : [];
  return pages.map((page, index) => {
    const cid = text(page.cid);
    if (!cid) return "";
    const name = safePlayName(page.part || video.title, "分P" + (index + 1));
    return name + "$" + encodePlayId({
      t: "ugc",
      b: text(video.bvid),
      a: text(video.aid),
      c: cid,
      p: parsePositiveInt(page.page, index + 1),
      ...mode === "mpd" ? { m: "mpd" } : {}
    });
  }).filter(Boolean).join("#");
}
function collectPgcEpisodes(season = {}) {
  const episodes = [];
  if (Array.isArray(season.episodes)) episodes.push(...season.episodes);
  for (const section of Array.isArray(season.section) ? season.section : []) {
    if (Array.isArray(section.episodes)) episodes.push(...section.episodes);
  }
  const deduped = new Map();
  for (const episode of episodes) {
    const episodeId = text(episode.id || episode.ep_id);
    const cid = text(episode.cid);
    if (!episodeId || !cid) continue;
    if (deduped.has(episodeId)) continue;
    const rawName = [episode.title, episode.long_title].map(text).filter(Boolean).join(" ");
    const name = safePlayName(rawName, "第" + (deduped.size + 1) + "集");
    deduped.set(episodeId, {
      name,
      playId: encodePlayId({ t: "pgc", e: episodeId, c: cid }),
      mpdPlayId: encodePlayId({ t: "pgc", e: episodeId, c: cid, m: "mpd" })
    });
  }
  return [...deduped.values()];
}
async function getUgcDetail(inReq, id) {
  const aidMatch = id.match(/^video_aid_(\d+)$/);
  const bvidMatch = id.match(/^video_(BV[0-9A-Za-z]+)$/);
  if (!aidMatch && !bvidMatch) throw new Error("无效的视频 ID");
  const params = aidMatch ? { aid: aidMatch[1] } : { bvid: bvidMatch[1] };
  const data = ensureSuccess(
    await requestJson(BILI_API + "/x/web-interface/view", {
      params,
      cookie: await getCookie(inReq)
    }),
    "获取视频详情"
  );
  const video = data.data || {};
  const playUrl = buildUgcPlayList(video);
  const mpdPlayUrl = buildUgcPlayList(video, "mpd");
  return {
    vod_id: text(video.bvid) ? "video_" + text(video.bvid) : id,
    vod_name: cleanHtml(video.title),
    vod_pic: normalizeImage(video.pic),
    type_name: text(video.tname),
    vod_year: formatUnixDate(video.pubdate).slice(0, 4),
    vod_actor: text(video.owner?.name),
    vod_director: text(video.owner?.name),
    vod_content: text(video.desc),
    vod_remarks: compactNumber(video.stat?.view, "播放"),
    vod_play_from: playUrl ? "豆哔$$$豆哔 MPD" : "",
    vod_play_url: playUrl ? `${playUrl}$$$${mpdPlayUrl}` : ""
  };
}
async function getLiveDetail(inReq, id) {
  const roomId = text(id.slice("live_".length));
  if (!roomId) throw new Error("无效的直播间 ID");
  const data = ensureSuccess(
    await requestJson(LIVE_API + "/room/v1/Room/get_info", {
      params: { room_id: roomId },
      cookie: await getCookie(inReq)
    }),
    "获取直播间详情"
  );
  const room = data.data || {};
  const finalRoomId = text(room.room_id || roomId);
  const playId = encodePlayId({ t: "live", r: finalRoomId });
  return {
    vod_id: "live_" + finalRoomId,
    vod_name: cleanHtml(room.title),
    vod_pic: normalizeImage(room.user_cover || room.keyframe),
    type_name: text(room.area_name || room.parent_area_name),
    vod_content: [
      text(room.description),
      text(room.area_name) ? "分区：" + text(room.area_name) : "",
      room.online == null ? "" : "在线：" + compactNumber(room.online, "人")
    ].filter(Boolean).join("\n"),
    vod_remarks: compactNumber(room.online, "观看"),
    vod_play_from: "豆哔",
    vod_play_url: "直播$" + playId
  };
}
async function getPgcDetail(inReq, id) {
  const seasonId = text(id.slice("pgc_".length));
  if (!seasonId) throw new Error("无效的 PGC ID");
  const data = ensureSuccess(
    await requestJson(BILI_API + "/pgc/view/web/season", {
      params: { season_id: seasonId },
      cookie: await getCookie(inReq)
    }),
    "获取 PGC 详情"
  );
  const season = data.result || data.data || {};
  const episodes = collectPgcEpisodes(season);
  const playUrl = episodes.map((item) => item.name + "$" + item.playId).join("#");
  const mpdPlayUrl = episodes.map((item) => item.name + "$" + item.mpdPlayId).join("#");
  return {
    vod_id: "pgc_" + text(season.season_id || seasonId),
    vod_name: cleanHtml(season.title),
    vod_pic: normalizeImage(season.cover),
    type_name: text(season.season_type_name || season.type_name),
    vod_year: text(season.publish?.pub_time).slice(0, 4),
    vod_area: (season.areas || []).map((item) => text(item.name)).filter(Boolean).join("、"),
    vod_actor: text(season.actors),
    vod_director: text(season.staff),
    vod_content: text(season.evaluate),
    vod_remarks: text(season.new_ep?.desc),
    vod_play_from: episodes.length ? "豆哔$$$豆哔 MPD" : "",
    vod_play_url: episodes.length ? `${playUrl}$$$${mpdPlayUrl}` : ""
  };
}
async function detail(inReq, _outResp) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const list = [];
  const errors = [];
  for (const rawId of ids) {
    const id = text(rawId);
    if (!id) continue;
    try {
      if (id.startsWith("video_")) {
        list.push(await getUgcDetail(inReq, id));
      } else if (id.startsWith("live_")) {
        list.push(await getLiveDetail(inReq, id));
      } else if (id.startsWith("pgc_")) {
        list.push(await getPgcDetail(inReq, id));
      }
    } catch (error) {
      console.error("doubi detail failed:", id, error.message);
      errors.push(id + ": " + error.message);
    }
  }
  return {
    list,
    ...errors.length ? {
      error: errors.join("；"),
      msg: errors.join("；")
    } : {}
  };
}
function mediaUrls(item = {}) {
  return [
    item.baseUrl,
    item.base_url,
    item.url,
    ...Array.isArray(item.backupUrl) ? item.backupUrl : [],
    ...Array.isArray(item.backup_url) ? item.backup_url : []
  ].map(text).filter(Boolean);
}
function mediaUrl(item = {}) {
  return mediaUrls(item)[0] || "";
}
function codecCompatibility(item = {}) {
  const codec = text(item.codecs || item.codec_name).toLowerCase();
  const codecId = Number(item.codecid);
  if (codecId === 7 || codec.includes("avc") || codec.includes("h264")) return 3;
  if (codecId === 12 || codec.includes("hev") || codec.includes("h265")) return 2;
  if (codecId === 13 || codec.includes("av01") || codec.includes("av1")) return 1;
  return 0;
}
function pickCompatibleVideo(items) {
  return [...items].filter((item) => mediaUrl(item)).sort((left, right) => {
    const codecDiff = codecCompatibility(right) - codecCompatibility(left);
    if (codecDiff) return codecDiff;
    return Number(right.bandwidth || 0) - Number(left.bandwidth || 0);
  })[0];
}
function qualityName(quality, supportFormats = []) {
  const format = supportFormats.find((item) => Number(item.quality) === Number(quality));
  return text(format?.new_description || format?.display_desc || format?.description) || QUALITY_NAME_MAP[quality] || "画质 " + quality;
}
function pickAudio(dash = {}) {
  const normalAudio = Array.isArray(dash.audio) ? dash.audio : [];
  const fallbackAudio = [
    ...Array.isArray(dash.dolby?.audio) ? dash.dolby.audio : [],
    ...dash.flac?.audio ? [dash.flac.audio] : []
  ];
  const candidates = normalAudio.length ? normalAudio : fallbackAudio;
  return [...candidates].filter((item) => mediaUrl(item)).sort((left, right) => Number(right.bandwidth || 0) - Number(left.bandwidth || 0))[0];
}
function isAllowedBiliMediaUrl(value) {
  try {
    const parsed = new URL(value);
    const hostname = parsed.hostname.toLowerCase();
    return parsed.protocol === "https:" && !parsed.username && !parsed.password && (hostname === "bilivideo.com" || hostname.endsWith(".bilivideo.com") || hostname === "bilivideo.cn" || hostname.endsWith(".bilivideo.cn"));
  } catch (_) {
    return false;
  }
}
function allowedMediaUrls(item) {
  return [...new Set(mediaUrls(item).filter(isAllowedBiliMediaUrl))].slice(0, 3);
}
function normalizeSegmentBase(item = {}) {
  const segmentBase = item.SegmentBase || item.segment_base || {};
  const initialization = text(segmentBase.Initialization || segmentBase.initialization);
  const indexRange = text(segmentBase.indexRange || segmentBase.index_range);
  if (!/^\d+-\d+$/.test(initialization) || !/^\d+-\d+$/.test(indexRange)) return null;
  return { initialization, indexRange };
}
function normalizeDashTrack(item, type) {
  const urls = allowedMediaUrls(item);
  const segmentBase = normalizeSegmentBase(item);
  const codecs = text(item?.codecs || item?.codec_name);
  const bandwidth = parsePositiveInt(item?.bandwidth, 0);
  if (!urls.length || !segmentBase || !codecs || !bandwidth) return null;
  if (type === "audio" && !codecs.toLowerCase().startsWith("mp4a")) return null;
  return {
    url: urls[0],
    urls,
    segmentBase,
    id: text(item?.id) || type,
    mimeType: text(item?.mimeType || item?.mime_type) || `${type}/mp4`,
    codecs,
    bandwidth,
    width: parsePositiveInt(item?.width, 0),
    height: parsePositiveInt(item?.height, 0),
    frameRate: text(item?.frameRate || item?.frame_rate),
    audioSamplingRate: text(item?.audioSamplingRate || item?.audio_sampling_rate)
  };
}
function dashDurationSeconds(playData = {}) {
  const dashDuration = Number(playData.dash?.duration);
  if (Number.isFinite(dashDuration) && dashDuration > 0) return dashDuration;
  const milliseconds = Number(playData.timelength);
  return Number.isFinite(milliseconds) && milliseconds > 0 ? milliseconds / 1e3 : 0;
}
function mediaDeadline(url) {
  try {
    const deadline = Number(new URL(url).searchParams.get("deadline"));
    return Number.isFinite(deadline) && deadline > 0 ? deadline * 1e3 : 0;
  } catch (_) {
    return 0;
  }
}
function pruneDashSessions(now = Date.now()) {
  for (const [token, session] of dashSessions) {
    if (session.expiresAt <= now) dashSessions.delete(token);
  }
  while (dashSessions.size >= DASH_SESSION_MAX) {
    const oldestToken = dashSessions.keys().next().value;
    if (!oldestToken) break;
    dashSessions.delete(oldestToken);
  }
}
function createDashSession(playData = {}) {
  const dash = playData.dash;
  if (!dash?.video?.length) return null;
  const audio = normalizeDashTrack(pickAudio(dash), "audio");
  if (!audio) return null;
  const groups = new Map();
  for (const video of dash.video) {
    const quality = Number(video.id || video.quality || 0);
    if (!quality) continue;
    if (!groups.has(quality)) groups.set(quality, []);
    groups.get(quality).push(video);
  }
  const representations = new Map();
  for (const [quality, videos] of groups) {
    const video = normalizeDashTrack(pickCompatibleVideo(videos), "video");
    if (video) representations.set(String(quality), { quality, video });
  }
  if (!representations.size) return null;
  const now = Date.now();
  const duration = dashDurationSeconds(playData);
  const desiredTtl = Math.min(
    DASH_SESSION_MAX_TTL,
    Math.max(DASH_SESSION_MIN_TTL, Math.ceil(duration * 1e3) + 10 * 60 * 1e3)
  );
  const deadlines = [audio, ...[...representations.values()].map((item) => item.video)].map((item) => mediaDeadline(item.url)).filter((value) => value > now);
  const signedUrlExpiry = deadlines.length ? Math.min(...deadlines) - DASH_SESSION_EXPIRY_MARGIN : Number.POSITIVE_INFINITY;
  const expiresAt = Math.min(now + desiredTtl, signedUrlExpiry);
  if (expiresAt <= now + DASH_SESSION_EXPIRY_MARGIN) return null;
  pruneDashSessions(now);
  const token = randomBytes(18).toString("base64url");
  const session = {
    expiresAt,
    duration,
    minBufferTime: Number(dash.minBufferTime) > 0 ? Number(dash.minBufferTime) : 1.5,
    audio,
    representations
  };
  dashSessions.set(token, session);
  return { token, session };
}
function getDashSession(token) {
  const session = dashSessions.get(text(token));
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    dashSessions.delete(text(token));
    return null;
  }
  return session;
}
function buildDashManifestUrl(inReq, token, quality) {
  const baseUrl = resolvePublicServerBaseUrl(inReq).replace(/\/$/, "");
  return `${baseUrl}/proxy/dash/${encodeURIComponent(token)}/${quality}/manifest.mpd`;
}
function escapeXmlAttribute(value) {
  return text(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function cdata(value) {
  return `<![CDATA[${text(value).replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}
function formatDuration(seconds, fallback = 1e-3) {
  const normalized = Number.isFinite(Number(seconds)) && Number(seconds) > 0 ? Number(seconds) : fallback;
  return `PT${Number(normalized.toFixed(3))}S`;
}
function xmlAttributes(values) {
  return Object.entries(values).filter(([, value]) => value !== "" && value !== 0 && value !== null && value !== void 0).map(([key, value]) => `${key}="${escapeXmlAttribute(value)}"`).join(" ");
}
function representationXml(track, baseUrl, type) {
  const attributes = {
    id: track.id,
    bandwidth: track.bandwidth,
    codecs: track.codecs,
    ...type === "video" ? {
      width: track.width,
      height: track.height,
      frameRate: track.frameRate
    } : {
      audioSamplingRate: track.audioSamplingRate
    }
  };
  return `      <Representation ${xmlAttributes(attributes)}>
        <BaseURL>${cdata(baseUrl)}</BaseURL>
        <SegmentBase indexRange="${escapeXmlAttribute(track.segmentBase.indexRange)}">
          <Initialization range="${escapeXmlAttribute(track.segmentBase.initialization)}"/>
        </SegmentBase>
      </Representation>`;
}
function buildDashManifest(session, representation) {
  const duration = formatDuration(session.duration);
  const minBufferTime = formatDuration(session.minBufferTime, 1.5);
  return `<?xml version="1.0" encoding="UTF-8"?>
<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="static" mediaPresentationDuration="${duration}" minBufferTime="${minBufferTime}" profiles="urn:mpeg:dash:profile:isoff-on-demand:2011">
  <Period duration="${duration}">
    <AdaptationSet mimeType="${escapeXmlAttribute(representation.video.mimeType)}" segmentAlignment="true" startWithSAP="1">
${representationXml(representation.video, "video.m4s", "video")}
    </AdaptationSet>
    <AdaptationSet mimeType="${escapeXmlAttribute(session.audio.mimeType)}" segmentAlignment="true" startWithSAP="1">
${representationXml(session.audio, "audio.m4s", "audio")}
    </AdaptationSet>
  </Period>
</MPD>`;
}
function platformUrl(meta) {
  if (meta.t === "pgc" && meta.e) return BILI_HOME + "/bangumi/play/ep" + meta.e;
  const page = parsePositiveInt(meta.p, 0);
  if (meta.t !== "ugc" || !page) return "";
  if (meta.b) return BILI_HOME + "/video/" + meta.b + "?p=" + page;
  if (meta.a) return BILI_HOME + "/video/av" + meta.a + "?p=" + page;
  return "";
}
function makePlaybackResponse(entries, meta, audioUrl = "") {
  if (!entries.length) {
    return {
      parse: 0,
      url: "",
      data: "",
      header: PLAY_HEADERS,
      error: "未找到可用的播放地址"
    };
  }
  const sorted = [...entries].sort((left, right) => right.priority - left.priority);
  const flatUrls = [];
  for (const item of sorted) flatUrls.push(item.name, item.url);
  const extra = {};
  if (audioUrl) extra.audio = audioUrl;
  const pageUrl = platformUrl(meta);
  return {
    parse: 0,
    url: flatUrls,
    data: sorted[0].url,
    urls: sorted.map((item) => ({
      name: item.name,
      url: item.url,
      headers: PLAY_HEADERS,
      priority: item.priority,
      ...audioUrl ? { audioUrl } : {},
      ...pageUrl ? { platformUrl: pageUrl } : {}
    })),
    header: PLAY_HEADERS,
    headers: PLAY_HEADERS,
    extra
  };
}
function buildVodPlayback(playData, meta, inReq) {
  const supportFormats = playData.support_formats || [];
  const dash = playData.dash;
  if (dash?.video?.length) {
    if (meta.m === "mpd") {
      const dashSession = createDashSession(playData);
      if (dashSession) {
        const entries2 = [...dashSession.session.representations.values()].map(({ quality }) => ({
          name: qualityName(quality, supportFormats),
          url: buildDashManifestUrl(inReq, dashSession.token, quality),
          priority: quality
        }));
        return makePlaybackResponse(entries2, meta);
      }
    }
    const groups = new Map();
    for (const video of dash.video) {
      const quality = Number(video.id || video.quality || 0);
      if (!groups.has(quality)) groups.set(quality, []);
      groups.get(quality).push(video);
    }
    const entries = [...groups.entries()].map(([quality, videos]) => ({
      name: qualityName(quality, supportFormats),
      url: mediaUrl(pickCompatibleVideo(videos)),
      priority: quality
    })).filter((item) => item.url);
    const audioUrl = mediaUrl(pickAudio(dash));
    return makePlaybackResponse(entries, meta, audioUrl);
  }
  const durl = Array.isArray(playData.durl) ? playData.durl.filter((item) => mediaUrl(item)) : [];
  if (durl.length > 1) {
    return {
      parse: 0,
      url: "",
      data: "",
      header: PLAY_HEADERS,
      error: "该视频为多段 MP4，当前播放器无法无损拼接，建议配置 Cookie 获取 DASH 地址"
    };
  }
  if (durl.length === 1) {
    const quality = Number(playData.quality || playData.accept_quality?.[0] || 0);
    return makePlaybackResponse([{
      name: qualityName(quality, supportFormats),
      url: mediaUrl(durl[0]),
      priority: quality
    }], meta);
  }
  return makePlaybackResponse([], meta);
}
function buildLivePlayback(playResponses, meta) {
  const responses = Array.isArray(playResponses) ? playResponses : [playResponses];
  const descMap = new Map();
  const candidates = [];
  for (const response of responses) {
    const playInfo = response?.data?.playurl_info?.playurl;
    for (const item of playInfo?.g_qn_desc || []) {
      descMap.set(Number(item.qn), text(item.desc));
    }
    for (const stream of playInfo?.stream || []) {
      for (const format of stream.format || []) {
        for (const codec of format.codec || []) {
          const urlInfo = (codec.url_info || []).find((item) => text(item.host).startsWith("https://")) || codec.url_info?.[0];
          const url = urlInfo ? text(urlInfo.host) + text(codec.base_url) + text(urlInfo.extra) : "";
          if (!url) continue;
          const quality = Number(codec.current_qn || codec.qn || 0);
          candidates.push({
            quality,
            url,
            codec,
            protocol: text(stream.protocol_name)
          });
        }
      }
    }
  }
  const groups = new Map();
  for (const candidate of candidates) {
    if (!groups.has(candidate.quality)) groups.set(candidate.quality, []);
    groups.get(candidate.quality).push(candidate);
  }
  const entries = [];
  for (const [quality, group] of groups.entries()) {
    const selected = [...group].sort((left, right) => {
      const codecDiff = codecCompatibility(right.codec) - codecCompatibility(left.codec);
      if (codecDiff) return codecDiff;
      const leftProtocol = left.protocol === "http_stream" ? 1 : 0;
      const rightProtocol = right.protocol === "http_stream" ? 1 : 0;
      return rightProtocol - leftProtocol;
    })[0];
    entries.push({
      name: descMap.get(quality) || LIVE_QUALITY_NAME_MAP[quality] || "画质 " + quality,
      url: selected.url,
      priority: quality
    });
  }
  return makePlaybackResponse(entries, meta);
}
async function dashManifest(inReq, outResp) {
  const token = text(inReq.params?.token);
  const quality = String(parsePositiveInt(inReq.params?.quality, 0));
  if (!token || quality === "0") {
    return outResp.code(400).send("bad dash request");
  }
  const session = getDashSession(token);
  if (!session) {
    return outResp.code(410).header("Cache-Control", "private, no-store").send("dash session expired");
  }
  const representation = session.representations.get(quality);
  if (!representation) {
    return outResp.code(404).header("Cache-Control", "private, no-store").send("quality not found");
  }
  const manifest = buildDashManifest(session, representation);
  return outResp.code(200).header("Content-Type", "application/dash+xml; charset=utf-8").header("Cache-Control", "private, no-store").send(manifest);
}
async function dashMedia(inReq, outResp) {
  const token = text(inReq.params?.token);
  const quality = String(parsePositiveInt(inReq.params?.quality, 0));
  const track = text(inReq.params?.track).toLowerCase();
  if (!token || quality === "0" || !["video", "audio"].includes(track)) {
    return outResp.code(400).send("bad dash media request");
  }
  const session = getDashSession(token);
  if (!session) {
    return outResp.code(410).header("Cache-Control", "private, no-store").send("dash session expired");
  }
  const representation = session.representations.get(quality);
  const media = track === "video" ? representation?.video : session.audio;
  const candidateUrls = [...new Set(Array.isArray(media?.urls) ? media.urls : [media?.url])].filter(isAllowedBiliMediaUrl);
  if (!candidateUrls.length) {
    return outResp.code(404).header("Cache-Control", "private, no-store").send("media track not found");
  }
  const isHead = String(inReq.method || "GET").toUpperCase() === "HEAD";
  const headers = {
    ...PLAY_HEADERS,
    "Accept-Encoding": "identity"
  };
  const forwardedHeaders = {
    range: "Range",
    "if-range": "If-Range",
    "if-none-match": "If-None-Match",
    "if-modified-since": "If-Modified-Since"
  };
  for (const [sourceName, targetName] of Object.entries(forwardedHeaders)) {
    const value = inReq.headers?.[sourceName];
    if (value) headers[targetName] = String(value);
  }
  if (isHead) headers.Range = "bytes=0-0";
  let upstream;
  let lastError;
  const preferredUrl = candidateUrls.includes(media.preferredUrl) ? media.preferredUrl : "";
  const orderedUrls = preferredUrl ? [preferredUrl, ...candidateUrls.filter((url) => url !== preferredUrl)] : candidateUrls;
  for (const [index, url] of orderedUrls.entries()) {
    const requestHeaders = index === 0 ? headers : { ...headers };
    if (index > 0) {
      delete requestHeaders["If-Range"];
      delete requestHeaders["If-None-Match"];
      delete requestHeaders["If-Modified-Since"];
    }
    try {
      upstream = await axios.request({
        url,
        method: "GET",
        headers: requestHeaders,
        responseType: "stream",
        timeout: 1e4,
        maxRedirects: 0,
        proxy: false,
        validateStatus: () => true
      });
      const retryableStatus = upstream.status >= 300 && upstream.status < 400 && upstream.status !== 304 || [401, 403, 404, 408, 429].includes(upstream.status) || upstream.status >= 500;
      if (retryableStatus && index < orderedUrls.length - 1) {
        upstream.data?.destroy?.();
        upstream = void 0;
        continue;
      }
      if (upstream.status < 300 || upstream.status === 304 || upstream.status === 416) {
        media.preferredUrl = url;
      }
      break;
    } catch (error) {
      error.response?.data?.destroy?.();
      lastError = error;
    }
  }
  if (!upstream) {
    console.error("doubi dash media proxy failed:", lastError?.message || "all media urls failed");
    return outResp.code(502).header("Cache-Control", "private, no-store").send("media proxy failed");
  }
  if (upstream.status >= 300 && upstream.status < 400 && upstream.status !== 304) {
    upstream.data?.destroy?.();
    return outResp.code(502).header("Cache-Control", "private, no-store").send("media redirect rejected");
  }
  if (isHead) {
    outResp.code(upstream.status === 206 ? 200 : upstream.status);
    for (const name of ["content-type", "accept-ranges", "etag", "last-modified"]) {
      const value = upstream.headers?.[name];
      if (value !== void 0 && value !== null) outResp.header(name, value);
    }
    const totalMatch = text(upstream.headers?.["content-range"]).match(/\/(\d+)$/);
    const contentLength = totalMatch?.[1] || upstream.headers?.["content-length"];
    if (contentLength !== void 0 && contentLength !== null) {
      outResp.header("content-length", contentLength);
    }
    outResp.header("Cache-Control", "private, no-store");
    upstream.data?.destroy?.();
    return outResp.send();
  }
  outResp.code(upstream.status);
  for (const name of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "etag",
    "last-modified"
  ]) {
    const value = upstream.headers?.[name];
    if (value !== void 0 && value !== null) outResp.header(name, value);
  }
  outResp.header("Cache-Control", "private, no-store");
  if (upstream.status === 304 || upstream.status === 416) {
    upstream.data?.destroy?.();
    return outResp.send();
  }
  if (outResp.raw?.once && upstream.data?.destroy) {
    outResp.raw.once("close", () => upstream.data.destroy());
  }
  return outResp.send(upstream.data);
}
async function play(inReq, _outResp) {
  const meta = decodePlayId(inReq.body?.id);
  if (!meta?.t) {
    return {
      parse: 0,
      url: "",
      data: "",
      header: PLAY_HEADERS,
      error: "播放链接格式错误"
    };
  }
  try {
    const cookie = await getCookie(inReq);
    if (meta.t === "live") {
      const qualityRequests = [1e4, 400, 250].map((quality) => requestJson(
        LIVE_API + "/xlive/web-room/v2/index/getRoomPlayInfo",
        {
          params: {
            room_id: meta.r,
            protocol: "0,1",
            format: "0,1,2",
            codec: "0,1",
            qn: quality,
            platform: "web",
            ptype: 8
          },
          cookie
        }
      ));
      const settled = await Promise.allSettled(qualityRequests);
      const responses = settled.filter((result) => result.status === "fulfilled" && Number(result.value?.code) === 0).map((result) => result.value);
      if (!responses.length) throw new Error("获取直播播放地址失败");
      return buildLivePlayback(responses, meta);
    }
    const params = {
      cid: meta.c,
      qn: 127,
      fnval: 4048,
      fnver: 0,
      fourk: 1
    };
    let endpoint;
    if (meta.t === "pgc") {
      endpoint = BILI_API + "/pgc/player/web/playurl";
      params.ep_id = meta.e;
    } else if (meta.t === "ugc") {
      endpoint = BILI_API + "/x/player/playurl";
      if (meta.b) params.bvid = meta.b;
      else if (meta.a) params.aid = meta.a;
      else throw new Error("播放 ID 缺少 BVID/AID");
    } else {
      throw new Error("不支持的播放类型");
    }
    const data = ensureSuccess(
      await requestJson(endpoint, { params, cookie }),
      "获取播放地址"
    );
    const playData = meta.t === "pgc" ? data.result : data.data;
    if (!playData) throw new Error("播放接口缺少有效数据");
    return buildVodPlayback(playData, meta, inReq);
  } catch (error) {
    console.error("doubi play failed:", error.message);
    return {
      parse: 0,
      url: "",
      data: "",
      header: PLAY_HEADERS,
      error: error.message
    };
  }
}
function searchResultList(data) {
  const result = data?.data?.result;
  if (Array.isArray(result)) return result;
  if (!result || typeof result !== "object") return [];
  return Object.values(result).flatMap((value) => Array.isArray(value) ? value : []);
}
function searchStats(data) {
  const payload = data?.data || {};
  return {
    pagecount: Number(payload.numPages || payload.num_pages || payload.pages || 0),
    total: Number(payload.numResults || payload.num_results || payload.total || 0)
  };
}
async function search(inReq, _outResp) {
  const keyword = text(inReq.body?.wd);
  const page = parsePositiveInt(inReq.body?.page, 1);
  if (!keyword) return emptyPage(page);
  try {
    const keys = await getWbiKeys(inReq);
    const cookie = await getApiCookie(inReq);
    const searches = [
      {
        kind: "video",
        params: {
          keyword,
          page,
          search_type: "video",
          order: "totalrank",
          duration: 0,
          tids: 0
        }
      },
      {
        kind: "live",
        params: {
          keyword,
          page,
          search_type: "live_room",
          order: "online"
        }
      },
      {
        kind: "bangumi",
        params: { keyword, page, search_type: "media_bangumi" }
      },
      {
        kind: "film",
        params: { keyword, page, search_type: "media_ft" }
      }
    ];
    const requests = searches.map((item) => requestJson(
      buildWbiUrl("/x/web-interface/wbi/search/type", item.params, keys),
      { cookie }
    ));
    const settled = await Promise.allSettled(requests);
    const successful = [];
    for (let index = 0; index < settled.length; index += 1) {
      const result = settled[index];
      if (result.status !== "fulfilled" || Number(result.value?.code) !== 0) continue;
      successful.push({
        kind: searches[index].kind,
        data: result.value
      });
    }
    if (!successful.length) throw new Error("搜索失败或被风控拦截");
    const pgcResults = [];
    const liveResults = [];
    const videoResults = [];
    let pagecount = page;
    let total = 0;
    for (const result of successful) {
      const stats = searchStats(result.data);
      if (Number.isFinite(stats.pagecount) && stats.pagecount > pagecount) {
        pagecount = stats.pagecount;
      }
      if (Number.isFinite(stats.total) && stats.total > 0) total += stats.total;
      const items = searchResultList(result.data);
      if (result.kind === "bangumi" || result.kind === "film") {
        const fallbackLabel = result.kind === "bangumi" ? "番剧" : "影视";
        for (const item of items) {
          const mapped = mapPgcVod(item, {
            topRightRemarks: text(item.season_type_name) || fallbackLabel
          });
          if (mapped?.vod_id && mapped.vod_name) pgcResults.push(mapped);
        }
      } else if (result.kind === "live") {
        for (const item of items) {
          if (liveResults.length >= 3) break;
          const mapped = mapLiveVod(item, { topRightRemarks: "直播" });
          if (mapped?.vod_id && mapped.vod_name) liveResults.push(mapped);
        }
      } else {
        for (const item of items) {
          const mapped = mapUgcVod(item, {
            viewSuffix: "观看",
            topRightRemarks: "视频"
          });
          if (mapped?.vod_id && mapped.vod_name) videoResults.push(mapped);
        }
      }
    }
    const deduped = new Map();
    for (const item of [...pgcResults, ...liveResults, ...videoResults]) {
      if (!deduped.has(item.vod_id)) deduped.set(item.vod_id, item);
    }
    const list = [...deduped.values()];
    return {
      page,
      pagecount: Math.max(page, pagecount),
      limit: PAGE_SIZE,
      total: total || (page - 1) * PAGE_SIZE + list.length,
      list
    };
  } catch (error) {
    console.error("doubi search failed:", error.message);
    return {
      ...emptyPage(page),
      error: error.message
    };
  }
}
var doubi_default = {
  meta: {
    key: "doubi",
    name: "豆哔",
    type: 3
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
    fastify.get("/proxy/dash/:token/:quality/manifest.mpd", dashManifest);
    fastify.head("/proxy/dash/:token/:quality/:track.m4s", dashMedia);
    fastify.get("/proxy/dash/:token/:quality/:track.m4s", dashMedia);
  }
};
module.exports = doubi_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
