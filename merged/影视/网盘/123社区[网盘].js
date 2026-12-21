// @name 123社区
// @author
// @description OmniBox 影视源（key: 123ypzysq）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/123社区[网盘].js

/**
 * 123社区（key: 123ypzysq）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/123社区.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：123YPZYSQ_URLS=地址1,地址2（覆盖站点默认地址）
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
const { load } = __requireShim("cheerio");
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
const { init: _init, detail: _detail, proxy, play } = __requireShim("@catpaw/pan");
var defaultUrl = "https://pan1.me";
function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj || {}, key);
}
function normalizeUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "") || defaultUrl;
}
var getCache = async (server, key, defaultValue) => {
  const obj = await server.db.getObjectDefault(`/123ypzysq`, {});
  if (hasOwn(obj, key)) return obj[key];
  const config = server.config?.["123ypzysq"] || {};
  if (hasOwn(config, key)) return config[key];
  return defaultValue;
};
var getUrlCache = async (server) => normalizeUrl(await getCache(server, "url", defaultUrl));
var getCookieCache = async (server) => String(await getCache(server, "cookie", "") || "").trim();
var getSettingCache = async (server) => ({
  url: await getUrlCache(server),
  cookie: await getCookieCache(server)
});
var DEFAULT_BASE_URL = "https://pan1.me";
var COOKIE_ENV_KEYS = ["CATPAW_123YPZYSQ_COOKIE", "PAN1_ME_COOKIE", "YPZYSQ_COOKIE"];
var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
var PAN_URL_RE = /https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+/g;
var PAN_DOMAIN_RE = /(?:www\.)?(?:123684\.com|123865\.com|123912\.com|123pan\.com|123pan\.cn|123592\.com)/i;
var classes = [
  { type_id: "2", type_name: "电影" },
  { type_id: "48", type_name: "电视剧" },
  { type_id: "37", type_name: "动漫" },
  { type_id: "52", type_name: "综艺" },
  { type_id: "56", type_name: "4K原盘" }
];
var replyMessages = [
  "哈哈，不错哦！",
  "不错的帖子！",
  "非常棒！！！",
  "感谢分享,太棒了！",
  "这不正是我苦苦寻找的资源吗！",
  "好人一胎生十个！",
  "看完楼主的这个帖子以后，我的心久久不能平静，震撼啊！",
  "为什么会有如此好的帖子！",
  "虎躯一震，三分走人。",
  "港，是一种美德。",
  "流氓并不可怕，可怕的是流氓有文化。",
  "好人一胎生10086个"
];
function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}
async function getSiteSetting(inReq) {
  const setting = await getSettingCache(inReq.server).catch(() => ({ url: DEFAULT_BASE_URL, cookie: "" }));
  const baseUrl = String(setting.url || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  const fromEnv = COOKIE_ENV_KEYS.map((key) => process.env[key]).find(Boolean);
  return {
    baseUrl: baseUrl || DEFAULT_BASE_URL,
    cookie: String(setting.cookie || fromEnv || "").trim()
  };
}
function buildHeaders(setting, ajax = false) {
  const headers = {
    "User-Agent": USER_AGENT,
    Referer: setting.baseUrl,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"
  };
  if (ajax) {
    headers.Origin = setting.baseUrl;
    headers["X-Requested-With"] = "XMLHttpRequest";
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  }
  if (setting.cookie) {
    headers.Cookie = setting.cookie;
  }
  return headers;
}
function resolveUrl(value, baseUrl = DEFAULT_BASE_URL) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return new URL(raw, baseUrl).toString();
}
async function requestHtml(url, inReq, setting, options = {}) {
  const resp = await req_default.request({
    url: resolveUrl(url, setting.baseUrl),
    method: options.method || "GET",
    headers: buildHeaders(setting, options.ajax),
    data: options.data || void 0
  });
  return String(resp?.data || "");
}
function extractThreadId(value) {
  const text = String(value || "");
  return text.match(/thread-(\d+)/)?.[1] || text.match(/^\d+$/)?.[0] || "";
}
function parseThreadList(html) {
  const $ = load(html);
  const list = [];
  $("li.media.thread.tap").each((_, element) => {
    const item = $(element);
    const link = item.find('a[href*="thread-"]').first();
    const title = normalizeText(link.text());
    const tid = item.attr("data-tid") || extractThreadId(link.attr("href"));
    if (!title || !tid) return;
    const timeText = normalizeText(item.find(".date.text-grey").text());
    const qualityText = item.find("a.badge.badge-pill.badge-dark").map((__, badge) => normalizeText($(badge).text())).get().filter(Boolean).join(" / ");
    list.push({
      vod_id: tid,
      vod_name: title,
      vod_remarks: [qualityText, timeText].filter(Boolean).join(" · "),
      topRightRemarks: qualityText
    });
  });
  return { $, list };
}
function inferPageCount($, page, kind, idOrKeyword) {
  const escaped = String(idOrKeyword || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = kind === "search" ? new RegExp(`search-${escaped}-(\\d+)\\.htm`) : new RegExp(`forum-${escaped}-(\\d+)\\.htm`);
  let maxPage = Number.parseInt(page, 10) || 1;
  $("a[href]").each((_, a) => {
    const href = String($(a).attr("href") || "");
    const pageNo = Number.parseInt(href.match(pattern)?.[1] || "", 10);
    if (Number.isFinite(pageNo)) {
      maxPage = Math.max(maxPage, pageNo);
    }
  });
  return maxPage;
}
function getRandomReplyMessage() {
  return replyMessages[Math.floor(Math.random() * replyMessages.length)];
}
async function autoReplyThread(tid, inReq, setting) {
  if (!setting.cookie) return;
  try {
    const data = new URLSearchParams({
      doctype: "1",
      return_html: "1",
      quotepid: "0",
      message: getRandomReplyMessage()
    }).toString();
    await requestHtml(`/?post-create-${tid}-1.htm`, inReq, setting, { method: "POST", ajax: true, data });
    await new Promise((resolve) => setTimeout(resolve, 500));
  } catch (error) {
    console.warn("[123ypzysq] 自动回复失败:", error?.message || error);
  }
}
function extractCode(text) {
  return normalizeText(text).match(/(?:提取码|访问码|密码|code)[：:\s]*([A-Za-z0-9]{4})/i)?.[1] || "";
}
function cleanPanUrl(value) {
  return String(value || "").replace(/&amp;/g, "&").replace(/[)\]）】,，。；;\s]+$/g, "").trim();
}
function appendPwdQuery(url, code) {
  try {
    const parsed = new URL(url);
    if (!parsed.searchParams.has("pwd")) {
      parsed.searchParams.set("pwd", code);
    }
    return parsed.toString();
  } catch (_error) {
    const separator = url.includes("?") ? "&" : "?";
    return `${url}${separator}pwd=${encodeURIComponent(code)}`;
  }
}
function buildPanUrl(url, code) {
  const cleanUrl = cleanPanUrl(url);
  if (!PAN_DOMAIN_RE.test(cleanUrl)) return "";
  return code ? appendPwdQuery(cleanUrl, code) : cleanUrl;
}
function collectPanUrls($) {
  const scopes = $(".alert.alert-success").length ? $(".alert.alert-success") : $(".post, .message, body");
  const urls = new Set();
  scopes.each((_, scope) => {
    const scopeNode = $(scope);
    const scopeText = scopeNode.text();
    const scopeCode = extractCode(scopeText);
    scopeNode.find("a[href]").each((__, a) => {
      const href = $(a).attr("href");
      const code = extractCode($(a).parent().text()) || scopeCode;
      const url = buildPanUrl(href, code);
      if (url) urls.add(url);
    });
    for (const match of scopeNode.html()?.match(PAN_URL_RE) || []) {
      const url = buildPanUrl(match, scopeCode);
      if (url) urls.add(url);
    }
  });
  return [...urls];
}
function parseDetailFields($, tid, baseUrl) {
  const vod = {
    vod_id: tid,
    vod_name: normalizeText($(".movie-title").first().text()) || normalizeText($("h1, h2, .title").first().text()) || "123云盘资源",
    vod_pic: resolveUrl($(".movie-poster img").first().attr("src") || "", baseUrl),
    vod_content: normalizeText($(".plot-content").first().text())
  };
  $(".detail-label").each((_, elem) => {
    const label = normalizeText($(elem).text());
    const value = normalizeText($(elem).next().text());
    if (!value) return;
    if (label.includes("年份")) vod.vod_year = value;
    if (label.includes("类型")) vod.vod_type = value;
    if (label.includes("导演")) vod.vod_director = value;
    if (label.includes("主演")) vod.vod_actor = value;
  });
  return vod;
}
async function init(inReq, outResp) {
  await _init(inReq, outResp);
  return {};
}
async function home(_inReq, _outResp) {
  return { class: classes };
}
async function category(inReq, _outResp) {
  const id = String(inReq.body.id || classes[0].type_id);
  const page = Number.parseInt(inReq.body.page, 10) || 1;
  const setting = await getSiteSetting(inReq);
  const html = await requestHtml(`/?forum-${id}-${page}.htm`, inReq, setting);
  const { $, list } = parseThreadList(html);
  return {
    page,
    pagecount: inferPageCount($, page, "forum", id),
    limit: list.length,
    total: list.length,
    list
  };
}
async function detail(inReq, _outResp) {
  const ids = Array.isArray(inReq.body.id) ? inReq.body.id : [inReq.body.id];
  const videos = [];
  const setting = await getSiteSetting(inReq);
  for (const rawId of ids) {
    const tid = extractThreadId(rawId);
    if (!tid) continue;
    let html = await requestHtml(`/?thread-${tid}.htm`, inReq, setting);
    let $ = load(html);
    if ($(".alert.alert-warning").text().includes("请回复后再查看")) {
      await autoReplyThread(tid, inReq, setting);
      html = await requestHtml(`/?thread-${tid}.htm`, inReq, setting);
      $ = load(html);
    }
    const vod = parseDetailFields($, tid, setting.baseUrl);
    const panUrls = collectPanUrls($);
    const vodFromUrl = panUrls.length > 0 ? await _detail(panUrls, inReq) : null;
    if (vodFromUrl?.froms && vodFromUrl?.urls) {
      vod.vod_play_from = vodFromUrl.froms;
      vod.vod_play_url = vodFromUrl.urls;
      vod.vod_links = vodFromUrl.links;
    }
    if (!vod.vod_content && panUrls.length > 0) {
      vod.vod_content = `共发现${panUrls.length}个123网盘链接`;
    }
    videos.push(vod);
  }
  return { list: videos };
}
async function search(inReq, _outResp) {
  const wd = String(inReq.body.wd || "").trim();
  const page = Number.parseInt(inReq.body.page, 10) || 1;
  if (!wd) {
    return { page, pagecount: 1, list: [] };
  }
  const keyword = encodeURIComponent(wd);
  const setting = await getSiteSetting(inReq);
  const html = await requestHtml(`/?search-${keyword}-${page}.htm`, inReq, setting);
  const { $, list } = parseThreadList(html);
  return {
    page,
    pagecount: inferPageCount($, page, "search", keyword),
    limit: list.length,
    total: list.length,
    list
  };
}
async function test(inReq, outResp) {
  try {
    const prefix = inReq.server.prefix;
    const result = {};
    let resp = await inReq.server.inject().post(`${prefix}/home`);
    result.home = resp.json();
    if (result.home?.class?.length) {
      resp = await inReq.server.inject().post(`${prefix}/category`).payload({
        id: result.home.class[0].type_id,
        page: 1,
        filter: true,
        filters: {}
      });
      result.category = resp.json();
      const first = result.category?.list?.[0];
      if (first?.vod_id) {
        resp = await inReq.server.inject().post(`${prefix}/detail`).payload({ id: first.vod_id });
        result.detail = resp.json();
      }
    }
    resp = await inReq.server.inject().post(`${prefix}/search`).payload({ wd: "仙逆", page: 1 });
    result.search = resp.json();
    return result;
  } catch (error) {
    console.error(error);
    outResp.code(500);
    return { err: error.message, tip: "check debug console output" };
  }
}
var ypzysq_default = {
  meta: {
    key: "123ypzysq",
    name: "123社区",
    type: 3
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
    fastify.get("/proxy/:site/:what/:flag/:shareId/:fileId/:end", proxy);
    fastify.get("/test", test);
  }
};
module.exports = ypzysq_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
