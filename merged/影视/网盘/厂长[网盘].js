// @name 厂长
// @author
// @description OmniBox 影视源（key: czzy）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/厂长[网盘].js

/**
 * 厂长（key: czzy）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/厂长.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：CZZY_URLS=地址1,地址2（覆盖站点默认地址）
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
const { createHmac, randomBytes, timingSafeEqual } = __requireShim("node:crypto");
const { Readable } = __requireShim("node:stream");
const { Agent: HttpsAgent } = __requireShim("node:https");
const { load } = __requireShim("cheerio");
const { CookieJar } = __requireShim("tough-cookie");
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
var resolvePublicServerBaseUrl = (request2, options = {}) => {
  const includePrefix = options.includePrefix !== false;
  const forwardedHost = String(request2.headers?.["x-forwarded-host"] || "").split(",")[0].trim();
  const host = forwardedHost || String(request2.headers?.host || "").split(",")[0].trim();
  const forwardedProto = String(request2.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = forwardedProto || String(request2.protocol || "").trim() || (request2.socket?.encrypted ? "https" : "http");
  const prefix = includePrefix ? String(request2.server?.prefix || "").replace(/\/$/, "") : "";
  if (host) return `${proto}://${host}${prefix}`;
  const address = request2.server?.address?.();
  if (address?.url) return `${String(address.url).replace(/\/$/, "")}${prefix}`;
  if (address?.port) return `http://127.0.0.1:${address.port}${prefix}`;
  return prefix || "";
};
const { detail: panDetail, init: panInit, play: panPlay, proxy: panProxy } = __requireShim("@catpaw/pan");
var DEFAULT_URL = "https://czzy.top";
function normalizeUrl(value) {
  let text2 = String(value || "").trim();
  if (!text2) return DEFAULT_URL;
  if (!/^https?:\/\//i.test(text2)) {
    if (/^[a-z][a-z\d+.-]*:(?!\d)/i.test(text2)) return DEFAULT_URL;
    text2 = `https://${text2}`;
  }
  try {
    const url = new URL(text2);
    return ["http:", "https:"].includes(url.protocol) && url.hostname && !url.username && !url.password ? url.origin : DEFAULT_URL;
  } catch {
    return DEFAULT_URL;
  }
}
var getUrlCache = async (server) => {
  const setting = await server?.db?.getObjectDefault?.("/czzy", {});
  return normalizeUrl(setting?.url);
};
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 Edg/148.0.0.0";
var siteHttpsAgent = new HttpsAgent({
  ...req_default.defaults.httpsAgent.options,
  ciphers: [
    "TLS_AES_256_GCM_SHA384",
    "TLS_CHACHA20_POLY1305_SHA256",
    "TLS_AES_128_GCM_SHA256",
    "ECDHE-RSA-AES256-GCM-SHA384",
    "ECDHE-RSA-AES128-GCM-SHA256",
    "ECDHE-ECDSA-AES256-GCM-SHA384",
    "ECDHE-ECDSA-AES128-GCM-SHA256"
  ].join(":")
});
var PAGE_LIMIT = 25;
var SEARCH_LIMIT = 20;
var PLAY_PREFIX = "czzy:";
var text = (value) => String(value || "").replace(/\s+/g, " ").trim();
var pageNumber = (value) => {
  const page = Number.parseInt(value, 10);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
};
function httpUrl(value, base = DEFAULT_URL) {
  if (!text(value)) return "";
  try {
    const url = new URL(text(value), base);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}
function solveChallenge(input) {
  if (!Array.isArray(input) || !input.length || input.length > 1024 || input.some((value2) => !Number.isInteger(value2) || value2 < -2147483648 || value2 > 4294967295)) {
    throw new Error("厂长验证数据格式不受支持");
  }
  const values = input.map((value2) => BigInt.asIntN(32, BigInt(value2)));
  const length = BigInt(values.length);
  const sum = values.reduce((total, value2) => total + value2, 0n);
  let value = 6n ** ((6n + length + sum) % 6n + 6n);
  if (value < 6666n) value *= length;
  if (value > 66666666n) value /= length;
  values.forEach((item, index) => {
    value = BigInt.asUintN(64, value + item ** 3n);
    value = BigInt.asUintN(64, value ^ BigInt(index) ^ item + BigInt(index));
  });
  const result = [];
  while (value > 0n) {
    result.unshift(Number(value & 63n));
    value >>= 6n;
  }
  return result;
}
async function request(state, target, { referer = state.site + "/", data, verifying = false } = {}) {
  let url = httpUrl(target, state.site);
  if (!url) throw new Error("厂长请求地址无效");
  const version = state.version;
  for (let redirects = 0; redirects <= 3; redirects++) {
    const cookie = state.jar.getCookieStringSync(url);
    let response;
    try {
      response = await req_default.request({
        url,
        method: data === void 0 ? "GET" : "POST",
        ...url.startsWith("https:") && new URL(url).origin === state.site ? { httpsAgent: siteHttpsAgent } : {},
        headers: {
          "User-Agent": UA,
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
          Referer: referer,
          ...cookie ? { Cookie: cookie } : {},
          ...data === void 0 ? {} : { "Content-Type": "application/json" }
        },
        ...data === void 0 ? {} : { data: JSON.stringify(data) },
        timeout: 15e3,
        maxContentLength: 4 * 1024 * 1024,
        maxRedirects: 0,
        responseType: "text",
        transformResponse: [(value) => value],
        validateStatus: () => true
      });
    } catch {
      throw new Error("厂长网络请求失败或超时");
    }
    if (new URL(url).origin !== state.site || version === state.version && (!state.verification || verifying)) {
      const cookies = response.headers?.["set-cookie"] || [];
      for (const item of Array.isArray(cookies) ? cookies : [cookies]) {
        state.jar.setCookieSync(item, url, { ignoreError: true });
      }
    }
    if (data === void 0 && [301, 302, 303, 307, 308].includes(response.status)) {
      url = httpUrl(response.headers?.location, url);
      if (!url) throw new Error("厂长重定向地址无效");
      continue;
    }
    return { ...response, url };
  }
  throw new Error("厂长重定向次数过多");
}
function challengeId(response) {
  return String(response.data || "").match(/SafeLineChallenge\(\s*["']([\w-]{1,256})["']/)?.[1] || "";
}
async function challengeApi(state, action, body) {
  const response = await request(state, `${state.site}/.safeline/challenge/v2/api/${action}`, { data: body, verifying: true });
  let result;
  try {
    result = typeof response.data === "string" ? JSON.parse(response.data) : response.data;
  } catch {
    throw new Error("厂长验证接口未返回有效数据");
  }
  if (response.status !== 200 || result?.code !== 200 || !result.data) {
    throw new Error("厂长验证接口拒绝请求");
  }
  return result.data;
}
async function verify(state, challenge, version) {
  if (version !== state.version) return;
  if (!state.verification) {
    state.verification = (async () => {
      const cookies = challenge.headers?.["set-cookie"] || [];
      for (const cookie of Array.isArray(cookies) ? cookies : [cookies]) {
        state.jar.setCookieSync(cookie, challenge.url, { ignoreError: true });
      }
      state.jar.setCookieSync("sl-challenge-jwt=; Path=/; Max-Age=0", state.site);
      const issue = await challengeApi(state, "issue", { client_id: challengeId(challenge), level: 1 });
      if (typeof issue.issue_id !== "string" || !issue.issue_id) throw new Error("厂长验证缺少任务标识");
      const result = await challengeApi(state, "verify", {
        issue_id: issue.issue_id,
        result: solveChallenge(issue.data),
        serials: [],
        client: {
          userAgent: UA,
          platform: "Win32",
          language: "zh-CN,en,zh",
          vendor: "Google Inc.",
          screen: [1920, 1080],
          visitorId: state.visitorId,
          score: 0,
          target: []
        }
      });
      if (result.verified !== true || typeof result.jwt !== "string" || !/^[\w.-]{1,16384}$/.test(result.jwt)) {
        throw new Error("厂长站点验证未通过");
      }
      state.jar.setCookieSync(`sl-challenge-jwt=${result.jwt}; Path=/${state.site.startsWith("https:") ? "; Secure" : ""}`, state.site);
      state.version++;
    })().finally(() => {
      state.verification = null;
    });
  }
  await state.verification;
}
async function fetchPage(state, target, referer) {
  if (state.verification) await state.verification;
  const version = state.version;
  let response = await request(state, target, { referer });
  const clientId = challengeId(response);
  if (clientId && new URL(response.url).origin === state.site) {
    await verify(state, response, version);
    response = await request(state, target, { referer });
  }
  if (response.status === 468 || challengeId(response)) throw new Error("厂长站点验证仍未通过");
  if (response.status === 403) throw new Error("厂长站点拒绝当前网络访问（HTTP 403）");
  if (response.status !== 200) throw new Error(`厂长请求失败（HTTP ${response.status}）`);
  return { html: String(response.data || ""), url: response.url };
}
function rememberSearch(state, $) {
  const url = httpUrl($("form.w-search-form[action]").first().attr("action"), state.site);
  if (url && new URL(url).origin === state.site) state.searchUrl = url;
}
function movieId(value) {
  return String(value || "").match(/^\d+$/)?.[0] || httpUrl(value).match(/\/movie\/(\d+)\.html(?:[?#]|$)/)?.[1] || "";
}
function parseCards($, elements, base) {
  const seen = new Set();
  const list = [];
  elements.each((_, element) => {
    const item = $(element);
    const link = item.find('h3.dytit a, a[href*="/movie/"]').first();
    const id = movieId(link.attr("href"));
    const img = item.find("img").first();
    const name = text(img.attr("alt") || link.attr("title") || link.text());
    if (!id || !name || seen.has(id)) return;
    seen.add(id);
    list.push({
      vod_id: id,
      vod_name: name,
      vod_pic: httpUrl(img.attr("data-original") || img.attr("src"), base),
      vod_remarks: text(item.find(".jidi span").text() || item.find(".hdinfo span").text())
    });
  });
  return list;
}
function pagedResult($, list, page, limit = PAGE_LIMIT) {
  let pagecount = page;
  $(".pagenavi_txt a[href]").each((_, element) => {
    const url = httpUrl($(element).attr("href"));
    const match = url.match(/\/page\/(\d+)(?:[/?#]|$)/) || url.match(/[?&](?:page|paged|p)=(\d+)/);
    if (match) pagecount = Math.max(pagecount, pageNumber(match[1]));
  });
  return { page, pagecount, limit, total: pagecount === page ? (page - 1) * limit + list.length : pagecount * limit, list };
}
async function home(state) {
  const { html, url } = await fetchPage(state, state.site + "/");
  const $ = load(html);
  rememberSearch(state, $);
  const classes = new Map();
  $("ul.navlist.hidden-md-and-down > li > a[href]").each((_, element) => {
    const href = httpUrl($(element).attr("href"), url);
    if (!href || new URL(href).origin !== state.site) return;
    const id = new URL(href).pathname.match(/^\/([\w-]+)\/?$/)?.[1];
    const name = text($(element).text());
    if (id && name) classes.set(id, { type_id: id, type_name: name });
  });
  if (!classes.size) throw new Error("厂长首页未返回有效分类");
  return {
    class: [...classes.values()],
    filters: {},
    list: parseCards($, $(".mi_btcon").slice(1).find(".bt_img.mi_ne_kd ul li"), url)
  };
}
async function category(state, inReq) {
  const id = String(inReq.body?.id || "zuixindianying");
  if (!/^[\w-]+$/.test(id)) throw new Error("厂长分类 ID 无效");
  const page = pageNumber(inReq.body?.page);
  const { html, url } = await fetchPage(state, `${state.site}/${id}${page > 1 ? `/page/${page}` : ""}`);
  const $ = load(html);
  rememberSearch(state, $);
  return pagedResult($, parseCards($, $(".bt_img.mi_ne_kd.mrb > ul > li"), url), page);
}
async function search(state, inReq) {
  const wd = text(inReq.body?.wd);
  const page = pageNumber(inReq.body?.page);
  if (!wd) return { page, pagecount: page, limit: SEARCH_LIMIT, total: 0, list: [] };
  if (!state.searchUrl) await home(state);
  if (!state.searchUrl) throw new Error("厂长搜索入口未找到");
  let target = new URL(state.searchUrl);
  if (page > 1) {
    if (!state.searchPages.has(wd)) await search(state, { ...inReq, body: { wd, page: 1 } });
    if (!state.searchPages.get(wd)) return { page, pagecount: 1, limit: SEARCH_LIMIT, total: 0, list: [] };
    target = new URL(state.searchPages.get(wd));
    target.searchParams.set("p", String(page));
  }
  target.searchParams.set("q", wd);
  const { html, url } = await fetchPage(state, target.href);
  const $ = load(html);
  rememberSearch(state, $);
  const next = $(".pagenavi_txt a[href]").map((_, element) => httpUrl($(element).attr("href"), url)).get().find((href) => href && new URL(href).origin === state.site && /^\d+$/.test(new URL(href).searchParams.get("p") || ""));
  state.searchPages.set(wd, next || "");
  if (state.searchPages.size > 20) state.searchPages.delete(state.searchPages.keys().next().value);
  return pagedResult($, parseCards($, $(".bt_img.mi_ne_kd.search_list > ul > li"), url), page, SEARCH_LIMIT);
}
function parseDetailPage(html, id, base = DEFAULT_URL) {
  const $ = load(html);
  const origin = new URL(base).origin;
  const metadata = {};
  $("ul.moviedteail_list > li").each((_, element) => {
    const item = $(element);
    const match = text(item.text()).match(/^([^：:]+)[：:]\s*(.*)$/);
    if (match) metadata[match[1]] = item.find("a").map((__, anchor) => text($(anchor).text())).get().filter(Boolean).join(" / ") || match[2];
  });
  const episodes = new Map();
  $(".paly_list_btn > a[href]").each((_, element) => {
    const url = httpUrl($(element).attr("href"), base);
    if (!url || new URL(url).origin !== origin || !/^\/v_play\/.+\.html$/.test(new URL(url).pathname)) return;
    const name = text($(element).text()).replace(/[$#]/g, " ").trim() || `第${episodes.size + 1}集`;
    const payload = Buffer.from(JSON.stringify({ kind: "page", url })).toString("base64url");
    episodes.set(url, `${name}$${PLAY_PREFIX}${payload}`);
  });
  const img = $(".dyimg.fl img").first();
  const panResources = [...new Set($(".ypbt_down_list > ul > li a[href]").map((_, element) => httpUrl($(element).attr("href"), base)).get().filter(Boolean))];
  return {
    vod: {
      vod_id: String(id),
      vod_name: text($(".moviedteail_tt h1").first().text()),
      vod_pic: httpUrl(img.attr("data-original") || img.attr("src"), base),
      type_name: metadata["类型"] || "",
      vod_area: metadata["地区"] || "",
      vod_year: metadata["年份"] || "",
      vod_lang: metadata["语言"] || "",
      vod_actor: metadata["主演"] || "",
      vod_director: metadata["导演"] || "",
      vod_remarks: metadata["更新"] || metadata["状态"] || "",
      vod_content: text($(".yp_context").text()),
      vod_play_from: episodes.size ? "厂长" : "",
      vod_play_url: [...episodes.values()].join("#")
    },
    panResources
  };
}
async function mergePlaySources(parsed, inReq, resolvePanDetail = panDetail) {
  const vod = { ...parsed.vod, vod_links: [] };
  if (!parsed.panResources.length) return vod;
  try {
    const pan = await resolvePanDetail(parsed.panResources, inReq);
    if (pan?.froms && pan?.urls) {
      vod.vod_play_from = [vod.vod_play_from, pan.froms].filter(Boolean).join("$$$");
      vod.vod_play_url = [vod.vod_play_url, pan.urls].filter(Boolean).join("$$$");
    }
    vod.vod_links = pan?.links || [];
  } catch {
    inReq.server?.log?.warn("厂长网盘线路获取失败，保留直连线路");
  }
  return vod;
}
async function detail(state, inReq) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const list = [];
  for (const rawId of ids) {
    const id = movieId(rawId);
    if (!id) throw new Error("厂长详情 ID 无效");
    const { html, url } = await fetchPage(state, `${state.site}/movie/${id}.html`);
    const parsed = parseDetailPage(html, id, url);
    if (!parsed.vod.vod_name) throw new Error("厂长详情页未返回影片信息");
    list.push(await mergePlaySources(parsed, inReq));
  }
  return { list };
}
function isMediaUrl(url) {
  if (!url) return false;
  const target = new URL(url);
  const mediaExtension = /\.(?:mp4|m3u8|mkv|flv|ts)$/i;
  return mediaExtension.test(target.pathname) || !/\.[^/]+$/.test(target.pathname) && mediaExtension.test(target.searchParams.get("name") || "");
}
function parsePlayerUrl(html, base) {
  const $ = load(html);
  const script = $("#player + script").text();
  const match = script.match(/\bmysvg\s*=\s*(["'])((?:\\.|(?!\1)[^\\])*)\1/);
  if (!match) return "";
  const value = match[2].replace(
    /\\u([\da-f]{4})|\\x([\da-f]{2})|\\([\\/'"])/gi,
    (_, unicode, hex, literal) => literal || String.fromCharCode(Number.parseInt(unicode || hex, 16))
  );
  if (value.includes("\\")) return "";
  const url = httpUrl(value, base);
  return isMediaUrl(url) ? url : "";
}
function rewritePlaylist(content, base, link) {
  if (!String(content).trimStart().startsWith("#EXTM3U")) throw new Error("厂长未返回 HLS 播放列表");
  let variant = false, encrypted = false;
  const rewrite = (value, kind) => {
    if (value.startsWith("data:")) return value;
    const url = httpUrl(value, base);
    if (!url) throw new Error("厂长 HLS 地址无效");
    return link(url, kind);
  };
  return String(content).split(/\r?\n/).map((line) => {
    const value = line.trim();
    if (!value) return line;
    if (!value.startsWith("#")) {
      const result = rewrite(value, variant ? "hls" : encrypted ? "encrypted" : "segment");
      variant = false;
      return result;
    }
    if (value.startsWith("#EXT-X-STREAM-INF:")) variant = true;
    if (value.startsWith("#EXT-X-KEY:")) encrypted = !/(?:^|,)METHOD=NONE(?:,|$)/.test(value.slice(11));
    const kind = /^#EXT-X-(?:SESSION-)?KEY:/.test(value) ? "key" : /^#EXT-X-MAP:/.test(value) ? encrypted ? "encrypted" : "map" : /^#EXT-X-(?:MEDIA|I-FRAME-STREAM-INF|RENDITION-REPORT):/.test(value) ? "hls" : "segment";
    return line.replace(/URI="([^"]+)"/g, (_, uri) => `URI="${rewrite(uri, kind)}"`);
  }).join("\n");
}
function mediaPrefix(bytes, kind) {
  if (/^\s*<(?:!doctype|html|head|body|\?xml|svg)/i.test(bytes.subarray(0, 128).toString())) throw new Error("厂长媒体返回网页");
  if (kind === "key") {
    if (bytes.length !== 16) throw new Error("厂长 HLS 密钥长度无效");
    return { offset: 0, type: "application/octet-stream" };
  }
  const png = bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
  for (let offset = 0; offset <= (png ? Math.min(4096, bytes.length - 5 * 188) : 0); offset++) {
    if ([0, 1, 2, 3, 4].every((index) => bytes[offset + index * 188] === 71 && (bytes[offset + index * 188 + 3] >> 4 & 3) !== 0)) return { offset, type: "video/mp2t" };
  }
  if (png || bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) || /^(?:GIF8|RIFF....WEBP)/s.test(bytes.subarray(0, 16).toString("latin1"))) throw new Error("厂长媒体返回图片");
  if (/^(?:ftyp|styp|moof|moov|sidx)$/.test(bytes.subarray(4, 8).toString())) return { offset: 0, type: "video/mp4" };
  if (kind === "encrypted" && bytes.length) return { offset: 0, type: "application/octet-stream" };
  throw new Error("厂长媒体数据无效");
}
function mediaLink(state, inReq, url, kind) {
  const payload = Buffer.from(url).toString("base64url");
  const signature = createHmac("sha256", state.mediaKey).update(kind + ":" + payload).digest("hex");
  const file = kind === "hls" ? "index.m3u8" : kind === "segment" ? "segment.ts" : "segment.bin";
  return `${resolvePublicServerBaseUrl(inReq)}/media/${kind}/${signature}/${file}?url=${payload}`;
}
function playResult(state, inReq, url) {
  const target = new URL(url);
  if (/\.m3u8$/i.test(target.pathname) || /\.m3u8$/i.test(target.searchParams.get("name") || "")) {
    return { parse: 0, url: mediaLink(state, inReq, url, "hls") };
  }
  return { parse: 0, url, header: { "User-Agent": UA } };
}
async function proxyMedia(state, inReq, outResp) {
  const { kind, signature } = inReq.params;
  const payload = String(inReq.query.url || "");
  const expected = createHmac("sha256", state.mediaKey).update(kind + ":" + payload).digest();
  if (!["hls", "segment", "map", "key", "encrypted"].includes(kind) || !/^[\w-]{1,16384}$/.test(payload) || !/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
    return outResp.code(403).send("厂长媒体地址无效或已过期");
  }
  const url = httpUrl(Buffer.from(payload, "base64url").toString());
  if (!url) return outResp.code(400).send("厂长媒体地址无效");
  let upstream;
  try {
    const response = await req_default.request({
      url,
      method: "GET",
      headers: { "User-Agent": UA, "Accept-Encoding": "identity" },
      timeout: 15e3,
      maxRedirects: 3,
      responseType: kind === "hls" ? "text" : "stream",
      ...kind === "hls" ? { maxContentLength: 2 * 1024 * 1024 } : { decompress: false },
      validateStatus: () => true
    });
    if (response.status !== 200) {
      response.data?.destroy?.();
      throw new Error("厂长媒体请求失败");
    }
    if (kind === "hls") {
      const base = response.request?.res?.responseUrl || url;
      const playlist = rewritePlaylist(response.data, base, (uri, type2) => mediaLink(state, inReq, uri, type2));
      return outResp.type("application/vnd.apple.mpegurl").header("Cache-Control", "no-store").send(playlist);
    }
    upstream = response.data;
    const iterator = upstream[Symbol.asyncIterator]();
    const chunks = [];
    let length = 0;
    while (length < 5 * 188 + 4096) {
      const part = await iterator.next();
      if (part.done) break;
      chunks.push(part.value);
      length += part.value.length;
    }
    const head = Buffer.concat(chunks);
    const { offset, type } = mediaPrefix(head, kind);
    const total = Number(response.headers["content-length"]) - offset;
    let start = 0, end = Infinity;
    const range = inReq.headers.range;
    if (Number.isSafeInteger(total) && total > 0) {
      end = total - 1;
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!match || !match[1] && !match[2]) {
          upstream.destroy();
          return outResp.code(416).header("Content-Range", `bytes */${total}`).send();
        }
        start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
        if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end) {
          upstream.destroy();
          return outResp.code(416).header("Content-Range", `bytes */${total}`).send();
        }
        outResp.code(206).header("Content-Range", `bytes ${start}-${end}/${total}`);
      }
      outResp.header("Content-Length", String(end - start + 1)).header("Accept-Ranges", "bytes");
    }
    outResp.type(type).header("Cache-Control", "no-store");
    return outResp.send(Readable.from((async function* () {
      let skip = start, remaining = end - start + 1;
      try {
        let chunk = head.subarray(offset);
        while (true) {
          const skipped = Math.min(skip, chunk.length);
          skip -= skipped;
          chunk = chunk.subarray(skipped, skipped + Math.min(remaining, chunk.length - skipped));
          if (chunk.length) {
            remaining -= chunk.length;
            yield chunk;
          }
          if (remaining <= 0) break;
          const part = await iterator.next();
          if (part.done) break;
          chunk = part.value;
        }
      } catch {
        throw new Error("厂长媒体传输中断");
      } finally {
        upstream.destroy();
      }
    })()));
  } catch {
    upstream?.destroy();
    return outResp.code(502).send("厂长媒体获取失败");
  }
}
async function play(state, inReq, outResp) {
  const id = String(inReq.body?.id || "");
  if (!id.startsWith(PLAY_PREFIX) && inReq.body?.flag !== "厂长") return panPlay(inReq, outResp);
  let page;
  try {
    if (!/^czzy:[\w-]{1,8192}$/.test(id)) throw new Error();
    const payload = JSON.parse(Buffer.from(id.slice(PLAY_PREFIX.length), "base64url").toString());
    const target = new URL(httpUrl(payload.url, state.site));
    if (payload.kind !== "page" || !/^\/v_play\/.+\.html$/.test(target.pathname)) throw new Error();
    page = new URL(target.pathname + target.search + target.hash, state.site).href;
  } catch {
    throw new Error("厂长播放 ID 无效");
  }
  const { html } = await fetchPage(state, page);
  const iframe = httpUrl(load(html)(".videoplay > .viframe").attr("src"), page);
  if (isMediaUrl(iframe)) return playResult(state, inReq, iframe);
  if (iframe) {
    try {
      const player = await fetchPage(state, iframe, page);
      const url2 = parsePlayerUrl(player.html, player.url);
      if (url2) return playResult(state, inReq, url2);
    } catch {
    }
  }
  const url = iframe || page;
  const cookie = state.jar.getCookieStringSync(url);
  return { parse: 1, url, header: { "User-Agent": UA, Referer: page, ...cookie ? { Cookie: cookie } : {} } };
}
var czzy_default = {
  meta: { key: "czzy", name: "厂长", type: 3 },
  api: async (fastify) => {
    const media = { mediaKey: randomBytes(32) };
    let state;
    const getState = async (inReq) => {
      const site = await getUrlCache(inReq.server);
      if (!state || state.site !== site) {
        state = {
          site,
          jar: new CookieJar(),
          visitorId: randomBytes(16).toString("hex"),
          version: 0,
          verification: null,
          searchUrl: "",
          searchPages: new Map(),
          mediaKey: media.mediaKey
        };
        state.jar.setCookieSync(`sl-challenge-server=local; Path=/${site.startsWith("https:") ? "; Secure" : ""}`, site);
      }
      return state;
    };
    fastify.post("/init", panInit);
    fastify.post("/home", async (inReq) => home(await getState(inReq)));
    fastify.post("/homeVod", async (inReq) => ({ list: (await home(await getState(inReq))).list }));
    fastify.post("/category", async (inReq) => category(await getState(inReq), inReq));
    fastify.post("/search", async (inReq) => search(await getState(inReq), inReq));
    fastify.post("/detail", async (inReq) => detail(await getState(inReq), inReq));
    fastify.post("/play", async (inReq, outResp) => play(await getState(inReq), inReq, outResp));
    fastify.get("/media/:kind/:signature/:file", (inReq, outResp) => proxyMedia(media, inReq, outResp));
    fastify.get("/proxy/:site/:what/:flag/:shareId/:fileId/:end", panProxy);
  },
  check: getUrlCache
};
module.exports = czzy_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
