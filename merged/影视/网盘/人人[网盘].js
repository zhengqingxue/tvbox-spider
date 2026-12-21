// @name 人人
// @author
// @description OmniBox 影视源（key: rrdyw）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/人人[网盘].js

/**
 * 人人（key: rrdyw）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/人人.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：RRDYW_URLS=地址1,地址2（覆盖站点默认地址）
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
const { load: load2 } = __requireShim("cheerio");
const { ua, init: panInit, detail: panDetail, proxy, play: panPlay } = __requireShim("@catpaw/pan");
const { load } = __requireShim("cheerio");
var DEFAULT_URL = "https://www.rrdynb.com";
var CAPTCHA_TTL_MS = 5 * 60 * 1e3;
function normalizeUrl(value) {
  let text = String(value || "").trim();
  if (!text) return DEFAULT_URL;
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    return ["http:", "https:"].includes(url.protocol) && url.hostname ? url.origin : DEFAULT_URL;
  } catch {
    return DEFAULT_URL;
  }
}
var readSettings = (server) => server.db.getObjectDefault("/rrdyw", {});
var siteConfig = (obj) => ({
  url: normalizeUrl(obj?.url || DEFAULT_URL),
  cookie: String(obj?.cookie || "").trim()
});
var getSiteCache = async (server) => siteConfig(await readSettings(server));
var getUrlCache = async (server) => (await getSiteCache(server)).url;
var PAGE_SIZE = 10;
var DETAIL_PATH_RE = /\/(?:movie|dianshiju|zongyi|dongman)\/\d{4}\/\d{4}\/\d+\.html$/i;
var PAN_URL_RE = /https?:\/\/(?:pan\.quark\.cn|drive\.uc\.cn|www\.uc\.cn|pan\.baidu\.com|pan\.xunlei\.com|www\.aliyundrive\.com|www\.alipan\.com|115\.com|anxia\.com|www\.123pan\.com|www\.123865\.com|www\.123684\.com)[^\s\"'<>，。；、)）\]}】]+/gi;
var classes = [
  { type_id: "2", type_name: "电影" },
  { type_id: "6", type_name: "电视剧" },
  { type_id: "10", type_name: "老电影" },
  { type_id: "13", type_name: "动漫" }
];
var classIds = new Set(classes.map((item) => item.type_id));
var categoryPaths = {
  "2": "movie",
  "6": "dianshiju",
  "10": "zongyi",
  "13": "dongman"
};
function trim(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}
function normalizeHtml(value) {
  let html = String(value || "");
  const normalized = html.trim();
  if (normalized.startsWith('"') && normalized.endsWith('"')) {
    try {
      const parsed = JSON.parse(normalized);
      if (typeof parsed === "string") html = parsed;
    } catch (_) {
    }
  }
  return html;
}
function absUrl(value, base) {
  const url = trim(value);
  if (!url) return "";
  try {
    const parsed = new URL(url, base);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : "";
  } catch (_) {
    return "";
  }
}
function parseVodTitle(value) {
  const raw = trim(value).replace(/\s*免费电影下载\s*$/i, "");
  return trim(raw.match(/^《([^》]+)》/)?.[1] || raw);
}
function isDetailUrl(url, host) {
  try {
    const parsed = new URL(url, host);
    if (parsed.origin !== new URL(host).origin) return false;
    const isLegacyView = parsed.pathname.toLowerCase() === "/plus/view.php" && /^\d+$/.test(parsed.searchParams.get("aid") || "");
    return DETAIL_PATH_RE.test(parsed.pathname) || isLegacyView;
  } catch (_) {
    return false;
  }
}
function parseList(html, host) {
  const $ = load2(normalizeHtml(html));
  const list = [];
  const seen = new Set();
  $("#movielist > li, .list li.pure-g.shadow").each((_, element) => {
    const item = $(element);
    const anchor = item.find("h2 a[href], a[title][href]").first();
    const vodId = absUrl(anchor.attr("href"), host);
    if (!vodId || !isDetailUrl(vodId, host) || seen.has(vodId)) return;
    const titleNode = anchor.clone();
    titleNode.children().remove();
    const title = parseVodTitle(anchor.attr("title") || titleNode.text());
    if (!title) return;
    const image = item.find("img").first();
    seen.add(vodId);
    list.push({
      vod_id: vodId,
      vod_name: title,
      vod_pic: absUrl(image.attr("data-original") || image.attr("data-src") || image.attr("src"), host)
    });
  });
  return { $, list };
}
function parsePageInfo($, currentPage) {
  let pagecount = currentPage;
  let total = 0;
  $("a[href]").each((_, element) => {
    const href = $(element).attr("href") || "";
    const page = Number.parseInt(
      href.match(/[?&]PageNo=(\d+)/i)?.[1] || href.match(/list_\d+_(\d+)\.html/i)?.[1] || "",
      10
    );
    const resultCount = Number.parseInt(href.match(/[?&]TotalResult=(\d+)/i)?.[1] || "", 10);
    if (Number.isFinite(page)) pagecount = Math.max(pagecount, page);
    if (Number.isFinite(resultCount)) total = Math.max(total, resultCount);
  });
  return { pagecount, total };
}
function collectPanUrls(content) {
  const urls = new Set();
  const html = String(content || "").replace(/&amp;/g, "&");
  for (const match of html.match(PAN_URL_RE) || []) {
    urls.add(match.replace(/[.,;]+$/, ""));
  }
  return [...urls];
}
function panLinkName(url, index) {
  const host = new URL(url).hostname.toLowerCase();
  if (host.includes("quark")) return "夸克网盘";
  if (host.includes("baidu")) return "百度网盘";
  if (host.includes("xunlei")) return "迅雷云盘";
  if (host.includes("aliyundrive") || host.includes("alipan")) return "阿里云盘";
  if (host.includes("uc.cn")) return "UC网盘";
  if (host.includes("115.com")) return "115网盘";
  if (/123(?:pan|865|684)/.test(host)) return "123网盘";
  return `网盘链接${index + 1}`;
}
function categoryUrl(typeId, page, host) {
  const selectedTypeId = classIds.has(typeId) ? typeId : classes[0].type_id;
  const path = categoryPaths[selectedTypeId];
  const pathname = page > 1 ? `/${path}/list_${selectedTypeId}_${page}.html` : `/${path}/`;
  return new URL(pathname, host).toString();
}
async function request(url, cookie = "") {
  const referer = `${new URL(url).origin}/`;
  const response = await req_default.get(url, {
    headers: {
      "User-Agent": ua,
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      Referer: referer,
      ...cookie ? { Cookie: cookie } : {}
    },
    maxRedirects: 5,
    validateStatus: () => true
  });
  const status = Number(response.status || 200);
  if (status >= 400) {
    throw new Error(`上游请求失败: HTTP ${status}`);
  }
  return { html: normalizeHtml(response.data) };
}
async function attachPanPlay(vod, panUrls, inReq) {
  if (!panUrls.length) return;
  vod.vod_links = panUrls.map((url, index) => ({ name: panLinkName(url, index), url }));
  if (!Array.isArray(globalThis.Pans) || globalThis.Pans.length === 0) return;
  try {
    const parsed = await panDetail(panUrls, inReq);
    if (!parsed?.froms || !parsed?.urls) return;
    vod.vod_play_from = parsed.froms;
    vod.vod_play_url = parsed.urls;
  } catch (error) {
    console.warn("[rrdyw][detail] 网盘解析失败:", error.message);
  }
}
async function init(inReq, outResp) {
  await panInit(inReq, outResp);
  return {};
}
async function home(_inReq, _outResp) {
  return { class: classes };
}
async function category(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const typeId = String(inReq.body.id || classes[0].type_id);
  const page = Math.max(Number.parseInt(inReq.body.page, 10) || 1, 1);
  try {
    const { html } = await request(categoryUrl(typeId, page, host));
    const { $, list } = parseList(html, host);
    const pageInfo = parsePageInfo($, page);
    return {
      page,
      pagecount: pageInfo.pagecount,
      limit: PAGE_SIZE,
      total: pageInfo.total || pageInfo.pagecount * PAGE_SIZE,
      list
    };
  } catch (error) {
    console.error("[rrdyw][category]", error.message);
    return { page, pagecount: 0, limit: PAGE_SIZE, total: 0, list: [] };
  }
}
async function detail(inReq, _outResp) {
  const { url: host, cookie } = await getSiteCache(inReq.server);
  const ids = Array.isArray(inReq.body.id) ? inReq.body.id : [inReq.body.id];
  const videos = [];
  for (const id of ids) {
    const detailUrl = absUrl(id, host);
    if (!detailUrl || !isDetailUrl(detailUrl, host)) continue;
    try {
      const { html } = await request(detailUrl, cookie);
      const $ = load2(html);
      const title = parseVodTitle($(".movie-des h1, h1").first().text() || $("title").text());
      const content = $(".movie-txt").first();
      const image = content.find("img[src], img[data-original]").first();
      const description = trim($('meta[name="description"]').attr("content"));
      const contentText = trim(content.text());
      const panUrls = collectPanUrls(content.html());
      const loginRequired = !panUrls.length && /这篇文档需要.*才能访问/.test(contentText);
      const vod = {
        vod_id: detailUrl,
        vod_name: title,
        vod_pic: absUrl(image.attr("data-original") || image.attr("src"), detailUrl),
        vod_content: loginRequired ? `${cookie ? "人人登录已失效或当前账号无权访问。" : "该影片需要登录人人电影网。"}请在 Web 管理的人人源设置中使用账号密码和验证码登录。` : description && !/\{dede:/i.test(description) ? description : contentText
      };
      await attachPanPlay(vod, panUrls, inReq);
      videos.push(vod);
    } catch (error) {
      console.error("[rrdyw][detail]", error.message);
    }
  }
  return { list: videos };
}
async function searchRecent(wd, page, host) {
  const urls = classes.map((category2) => categoryUrl(category2.type_id, page, host));
  const responses = await Promise.allSettled(urls.map((url) => request(url)));
  const keyword = wd.toLocaleLowerCase("zh-CN");
  const seen = new Set();
  const list = [];
  let hasMore = false;
  responses.forEach((result) => {
    if (result.status !== "fulfilled") return;
    const { $, list: currentList } = parseList(result.value.html, host);
    const pageInfo = parsePageInfo($, page);
    if (pageInfo.pagecount > page) hasMore = true;
    currentList.forEach((vod) => {
      if (seen.has(vod.vod_id)) return;
      if (!vod.vod_name.toLocaleLowerCase("zh-CN").includes(keyword)) return;
      seen.add(vod.vod_id);
      list.push(vod);
    });
  });
  return {
    page,
    pagecount: hasMore ? page + 1 : page,
    limit: PAGE_SIZE * classes.length,
    total: list.length,
    list
  };
}
async function search(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const wd = trim(inReq.body.wd);
  const page = Math.max(Number.parseInt(inReq.body.page, 10) || 1, 1);
  if (!wd) return { page, pagecount: 0, limit: PAGE_SIZE, total: 0, list: [] };
  return await searchRecent(wd, page, host);
}
async function play(inReq, outResp) {
  return await panPlay(inReq, outResp) || { parse: 0, url: "" };
}
var rrdyw_default = {
  meta: {
    key: "rrdyw",
    name: "人人",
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
  },
  check: getUrlCache
};
module.exports = rrdyw_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
