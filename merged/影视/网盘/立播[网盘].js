// @name 立播
// @author
// @description OmniBox 影视源（key: libvio）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/立播[网盘].js

/**
 * 立播（key: libvio）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/立播.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：LIBVIO_URLS=地址1,地址2（覆盖站点默认地址）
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
const { createHash } = __requireShim("node:crypto");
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
const { detail: panDetail, init: panInit, play: panPlay, proxy: panProxy } = __requireShim("@catpaw/pan");
var DEFAULT_URLS = [
  "https://libvio.host",
  "https://libviobd.com",
  "https://www.libvio.to"
];
function normalizeUrl(value) {
  let text = String(value || "").trim();
  if (!text) return "";
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    url.hash = "";
    url.search = "";
    return url.toString().replace(/\/+$/, "");
  } catch (_) {
    return "";
  }
}
function normalizeUrls(value) {
  const urls = (Array.isArray(value) ? value : [value]).map(normalizeUrl).filter(Boolean);
  return urls.length ? [...new Set(urls)] : [...DEFAULT_URLS];
}
var getCache = async (server) => {
  const obj = await server?.db?.getObjectDefault?.("/libvio", {}) || {};
  return normalizeUrls(obj.urls);
};
var DEFAULT_HOST = DEFAULT_URLS[0];
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";
var PAGE_LIMIT = 12;
var VERIFY_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
var CLASSES = [
  { type_id: "1", type_name: "电影" },
  { type_id: "2", type_name: "剧集" },
  { type_id: "3", type_name: "综艺" },
  { type_id: "4", type_name: "番剧" },
  { type_id: "15", type_name: "日韩" },
  { type_id: "16", type_name: "欧美" }
];
var FILTER_KEYS = {
  剧情: "class",
  地区: "area",
  年份: "year",
  语言: "lang",
  排序: "by"
};
var FILTER_SEGMENTS = {
  area: 1,
  by: 2,
  class: 3,
  lang: 4,
  letter: 5,
  page: 8,
  year: 11
};
var serverStates = new WeakMap();
var defaultServer = {};
function normalizeText(value) {
  return String(value || "").replace(/&nbsp;/gi, " ").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
function safeName(value, fallback = "") {
  return normalizeText(value).replace(/[$#]/g, " ").trim() || fallback;
}
function normalizePage(value) {
  const page = Number.parseInt(value, 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}
function normalizeHost(value) {
  return String(value || "").trim().replace(/\/+$/, "") || DEFAULT_HOST;
}
async function getSite(server) {
  const urls = await getCache(server);
  const key = urls.join("\n");
  const owner = server || defaultServer;
  let state = serverStates.get(owner);
  if (!state || state.key !== key) {
    state = { key, site: null, promise: null };
    serverStates.set(owner, state);
  }
  if (state.site && !state.site.unavailable) return state.site;
  if (!state.promise) {
    state.promise = (async () => {
      const sites = urls.map((host) => ({
        host: normalizeHost(host),
        cookie: "",
        version: 0,
        verification: null,
        filters: new Map(),
        unavailable: false
      }));
      if (sites.length === 1) return sites[0];
      try {
        return await Promise.any(sites.map(async (site) => {
          const html = await fetchText(site, buildShowPath(CLASSES[0].type_id));
          if (!parseCards(html, site.host).length) throw new Error("域名未返回影片列表");
          return site;
        }));
      } catch (_) {
        throw new Error("立播暂无可用域名，请检查域名配置");
      }
    })().then((site) => {
      state.site = site;
      return site;
    }).finally(() => {
      state.promise = null;
    });
  }
  return state.promise;
}
async function getHost(server) {
  return (await getSite(server)).host;
}
function absUrl(value, base = DEFAULT_HOST) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (text.startsWith("//")) return `https:${text}`;
  return new URL(text, base).toString();
}
function normalizePanResourceUrl(value) {
  return String(value || "").trim().replace(/\|\|\d+$/, "");
}
function requestHeaders(referer = `${DEFAULT_HOST}/`) {
  return {
    "User-Agent": UA,
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    Referer: referer
  };
}
function mergeCookies(current, headers = []) {
  const cookies = new Map();
  const values = [...String(current || "").split(";"), ...Array.isArray(headers) ? headers : [headers]];
  for (const value of values) {
    const line = String(value || "");
    const pair = line.split(";")[0].trim();
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const name = pair.slice(0, eq);
    const content = pair.slice(eq + 1);
    if (!content || /;\s*max-age=0(?:;|$)/i.test(line)) cookies.delete(name);
    else cookies.set(name, content);
  }
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}
function isVerificationPage(data) {
  const text = String(data || "");
  return /browser verification required/i.test(text) || text.includes("正在验证您的浏览器") && text.includes("__cdn_pow");
}
async function solveProof(html) {
  const fields = {};
  for (const match of String(html).matchAll(/\b(TS|SIG|DIFF|MODE|POW)\s*=\s*(["'])([^"'\r\n]+)\2/g)) {
    fields[match[1]] = match[3];
  }
  if (!/^\d{10,13}$/.test(fields.TS || "") || !/^[a-f0-9]{64}$/i.test(fields.SIG || "") || !/^0{1,4}$/.test(fields.DIFF || "") || fields.MODE !== "auto" || !/^__cdn_pow(?:_[a-z0-9]{1,16})?$/.test(fields.POW || "")) {
    throw new Error("立播浏览器验证参数不受支持");
  }
  const deadline = Date.now() + 5e3;
  const attempts = 16 ** fields.DIFF.length * 32;
  for (let nonce = 0; nonce < attempts; nonce++) {
    if (createHash("sha256").update(fields.SIG + nonce).digest("hex").startsWith(fields.DIFF)) {
      return `${fields.POW}=${fields.TS}_${fields.MODE}_${nonce}_${fields.SIG}`;
    }
    if ((nonce & 4095) === 4095) {
      if (Date.now() > deadline) break;
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  throw new Error("立播浏览器验证计算超时");
}
function requestPage(site, url, referer, cookie = site.cookie, verification = false) {
  return req_default.get(url, {
    headers: {
      ...requestHeaders(referer),
      ...cookie ? { Cookie: cookie } : {},
      ...verification ? { Accept: VERIFY_ACCEPT } : {}
    },
    timeout: 2e4,
    maxContentLength: 4 * 1024 * 1024,
    responseType: "text",
    transformResponse: [(data) => data],
    validateStatus: (status) => status >= 200 && status < 500,
    ...verification ? { maxRedirects: 0 } : {}
  });
}
async function verifySite(site, url, referer, version) {
  if (site.version !== version) return;
  if (!site.verification) {
    site.verification = (async () => {
      let cookie = site.cookie.split(";").map((part) => part.trim()).filter((part) => part && !/^__cdn_(pow|verified)(?:_|=)/.test(part)).join("; ");
      const challenge = await requestPage(site, url, referer, cookie, true);
      cookie = mergeCookies(cookie, challenge.headers?.["set-cookie"]);
      cookie = mergeCookies(cookie, [await solveProof(challenge.data)]);
      const verified = await requestPage(site, url, referer, cookie, true);
      cookie = mergeCookies(cookie, verified.headers?.["set-cookie"]);
      if (verified.status >= 400 || !/(?:^|;\s*)__cdn_verified(?:_[a-z0-9]+)?=[^;]+/.test(cookie)) {
        throw new Error("立播浏览器验证失败");
      }
      site.cookie = cookie;
      site.version++;
    })().finally(() => {
      site.verification = null;
    });
  }
  await site.verification;
}
async function fetchText(site, pathOrUrl, referer = `${site.host}/`) {
  const url = absUrl(pathOrUrl, site.host);
  try {
    if (site.verification) await site.verification;
    let version = site.version;
    let resp = await requestPage(site, url, referer);
    if (isVerificationPage(resp.data)) {
      await verifySite(site, url, referer, version);
      version = site.version;
      resp = await requestPage(site, url, referer);
    }
    if (isVerificationPage(resp.data)) throw new Error("立播浏览器验证仍未通过");
    if (resp.status >= 300) throw new Error(`立播请求失败（HTTP ${resp.status}）`);
    if (version === site.version) site.cookie = mergeCookies(site.cookie, resp.headers?.["set-cookie"]);
    return String(resp.data || "");
  } catch (error) {
    site.unavailable = true;
    throw error;
  }
}
function decodeSegment(value) {
  try {
    return decodeURIComponent(String(value || ""));
  } catch (_) {
    return String(value || "");
  }
}
function showRouteSegments(href) {
  const match = String(href || "").match(/\/show\/([^?#]+)\.html/i);
  return match ? match[1].split("-").map(decodeSegment) : [];
}
function buildShowPath(typeId, page = 1, filters = {}) {
  const segments = Array(12).fill("");
  segments[0] = String(typeId || CLASSES[0].type_id);
  segments[FILTER_SEGMENTS.area] = String(filters.area || "");
  segments[FILTER_SEGMENTS.by] = String(filters.by || "");
  segments[FILTER_SEGMENTS.class] = String(filters.class || "");
  segments[FILTER_SEGMENTS.lang] = String(filters.lang || "");
  segments[FILTER_SEGMENTS.letter] = String(filters.letter || "");
  segments[FILTER_SEGMENTS.page] = String(normalizePage(page));
  segments[FILTER_SEGMENTS.year] = String(filters.year || "");
  return `/show/${segments.map((item) => encodeURIComponent(item)).join("-")}.html`;
}
function parseFilters(html) {
  const $ = load(html || "");
  const result = [];
  const seenKeys = new Set();
  $("ul").each((_, element) => {
    const row = $(element);
    const labelText = normalizeText(row.children("li").first().text());
    const label = labelText.replace(/^按/, "").replace(/[：:]$/, "");
    const key = FILTER_KEYS[label];
    if (!key || seenKeys.has(key)) return;
    const values = [{ n: "全部", v: "" }];
    row.find('a[href*="/show/"]').each((__, anchor) => {
      const name = normalizeText($(anchor).text());
      const segments = showRouteSegments($(anchor).attr("href"));
      const value = String(segments[FILTER_SEGMENTS[key]] || "");
      if (!name || name !== "全部" && !value) return;
      if (values.some((item) => item.v === value)) return;
      values.push({ n: name, v: value });
    });
    if (values.length > 1) {
      seenKeys.add(key);
      result.push({ key, name: "", init: "", value: values });
    }
  });
  return result;
}
function vodIdFromHref(href) {
  return (String(href || "").match(/\/detail\/(\d+)\.html/i) || [])[1] || "";
}
function parseCards(html, base = DEFAULT_HOST) {
  const $ = load(html || "");
  const list = [];
  const seen = new Set();
  $(".stui-vodlist__box").each((_, element) => {
    const box = $(element);
    const thumb = box.find('a.stui-vodlist__thumb[href*="/detail/"]').first();
    const titleLink = box.find('h4 a[href*="/detail/"], .title a[href*="/detail/"]').first();
    const href = thumb.attr("href") || titleLink.attr("href") || "";
    const id = vodIdFromHref(href);
    if (!id || seen.has(id)) return;
    const name = normalizeText(thumb.attr("title") || titleLink.attr("title") || titleLink.text());
    if (!name) return;
    seen.add(id);
    list.push({
      vod_id: id,
      vod_name: name,
      vod_pic: absUrl(thumb.attr("data-original") || thumb.attr("data-src") || "", base),
      vod_remarks: normalizeText(thumb.find(".pic-text").first().text())
    });
  });
  return list;
}
function parsePageFromHref(href) {
  const segments = showRouteSegments(href);
  const routePage = Number.parseInt(segments[FILTER_SEGMENTS.page], 10);
  if (Number.isFinite(routePage) && routePage > 0) return routePage;
  try {
    const url = new URL(absUrl(href));
    const queryPage = Number.parseInt(url.searchParams.get("page"), 10);
    return Number.isFinite(queryPage) && queryPage > 0 ? queryPage : 0;
  } catch (_) {
    return 0;
  }
}
function parsePageCount(html, currentPage, listLength) {
  const $ = load(html || "");
  let pagecount = currentPage;
  $("a[href]").each((_, anchor) => {
    const href = $(anchor).attr("href") || "";
    const text = normalizeText($(anchor).text());
    if (!/\/show\/|[?&]page=/.test(href) || !/^\d+$/.test(text) && text !== "尾页") return;
    pagecount = Math.max(pagecount, parsePageFromHref(href));
  });
  if (pagecount === currentPage && listLength >= PAGE_LIMIT) pagecount += 1;
  return pagecount;
}
function panResourcesFromPage($, base = DEFAULT_HOST) {
  const resources = [];
  const seen = new Set();
  $(".netdisk-panel a.netdisk-item[href]").each((_, anchor) => {
    const url = absUrl(normalizePanResourceUrl($(anchor).attr("href") || ""), base);
    if (!/^https?:\/\//i.test(url) || seen.has(url)) return;
    seen.add(url);
    resources.push(url);
  });
  return resources;
}
function parseDetailPage(html, fallbackId = "", base = DEFAULT_HOST) {
  const $ = load(html || "");
  const meta = $(".vod-info .vod-meta .meta-item").map((_, element) => normalizeText($(element).text())).get();
  const firstMeta = $(".vod-info .vod-meta").first().find(".meta-item").map((_, element) => normalizeText($(element).text())).get();
  const actorText = meta.find((item) => /^主演[：:]/.test(item)) || "";
  const directorText = meta.find((item) => /^导演[：:]/.test(item)) || "";
  const panResources = panResourcesFromPage($, base);
  return {
    vod: {
      vod_id: String(fallbackId || ""),
      vod_name: normalizeText($(".vod-info h1.title, h1.title, h1").first().text()),
      vod_pic: absUrl($("#js-poster-img").attr("data-original") || $("#js-poster-img").attr("src") || $("#js-backdrop").attr("data-src") || "", base),
      vod_remarks: meta.find((item) => /^更新\s*/.test(item)) || "",
      type_name: firstMeta[0] || "",
      vod_area: firstMeta[1] || "",
      vod_year: firstMeta[2] || "",
      vod_actor: actorText.replace(/^主演[：:]\s*/, ""),
      vod_director: directorText.replace(/^导演[：:]\s*/, ""),
      vod_content: normalizeText($(".detail-content").first().text() || $(".detail-sketch").first().text())
    },
    panResources
  };
}
function addSource(groups, name, urls) {
  const sourceName = safeName(name, `线路${groups.length + 1}`);
  const sourceUrls = String(urls || "").trim();
  if (!sourceUrls) return;
  groups.push({ name: sourceName, urls: sourceUrls });
}
async function mergePlaySources(parsed, inReq, resolvePanDetail = panDetail) {
  const groups = [];
  let panData = null;
  if (parsed.panResources.length) {
    panData = await resolvePanDetail(parsed.panResources, inReq).catch((error) => {
      console.warn("[libvio][pan]", error.message);
      return null;
    });
  }
  const panFroms = String(panData?.froms || "").split("$$$");
  const panUrls = String(panData?.urls || "").split("$$$");
  panFroms.forEach((from, index) => addSource(groups, from, panUrls[index]));
  return {
    vod_play_from: groups.map((item) => item.name).join("$$$"),
    vod_play_url: groups.map((item) => item.urls).join("$$$"),
    vod_links: Array.isArray(panData?.links) ? panData.links : []
  };
}
async function init(inReq, outResp) {
  await panInit(inReq, outResp);
  return {};
}
async function filtersFor(typeId, site) {
  const tid = String(typeId || CLASSES[0].type_id);
  if (site.filters.has(tid)) return site.filters.get(tid);
  const path = tid === "3" ? "/show/3-----------.html" : `/type/${tid}.html`;
  const html = await fetchText(site, path);
  const filters = parseFilters(html);
  site.filters.set(tid, filters);
  return filters;
}
async function home(inReq) {
  const site = await getSite(inReq?.server);
  const filters = {};
  await Promise.all(CLASSES.map(async (item) => {
    filters[item.type_id] = await filtersFor(item.type_id, site).catch((error) => {
      console.warn(`[libvio][filters:${item.type_id}]`, error.message);
      return [];
    });
  }));
  return { class: CLASSES, filters };
}
async function homeVod(inReq) {
  try {
    const site = await getSite(inReq?.server);
    return { list: parseCards(await fetchText(site, "/"), site.host).slice(0, PAGE_LIMIT * 2) };
  } catch (error) {
    console.error("[libvio][homeVod]", error.message);
    return { list: [] };
  }
}
async function category(inReq) {
  const body = inReq.body || {};
  const tid = String(body.id || CLASSES[0].type_id);
  const page = normalizePage(body.page);
  const filters = body.filters || body.extend || body.ext || {};
  try {
    const site = await getSite(inReq.server);
    const path = buildShowPath(tid, page, filters);
    const html = await fetchText(site, path, `${site.host}/type/${tid}.html`);
    const list = parseCards(html, site.host);
    const pagecount = parsePageCount(html, page, list.length);
    return {
      page,
      pagecount,
      limit: PAGE_LIMIT,
      total: pagecount * PAGE_LIMIT,
      list
    };
  } catch (error) {
    console.error("[libvio][category]", error.message);
    return { page, pagecount: page, limit: PAGE_LIMIT, total: 0, list: [] };
  }
}
async function detail(inReq) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const list = [];
  let site;
  try {
    site = await getSite(inReq.server);
  } catch (error) {
    console.error("[libvio][detail]", error.message);
    return { list };
  }
  for (const rawId of ids.filter(Boolean)) {
    const id = vodIdFromHref(rawId) || String(rawId).match(/^\d+$/)?.[0] || "";
    if (!id) continue;
    try {
      const html = await fetchText(site, `/detail/${id}.html`);
      const parsed = parseDetailPage(html, id, site.host);
      const play2 = await mergePlaySources(parsed, inReq);
      list.push({ ...parsed.vod, ...play2 });
    } catch (error) {
      console.error(`[libvio][detail:${id}]`, error.message);
    }
  }
  return { list };
}
async function search(inReq) {
  const wd = String(inReq.body?.wd || "").trim();
  const page = normalizePage(inReq.body?.page);
  if (!wd) return { page, pagecount: page, limit: PAGE_LIMIT, total: 0, list: [] };
  try {
    const site = await getSite(inReq.server);
    const suffix = page > 1 ? `&page=${page}` : "";
    const path = `/search/-------------.html?wd=${encodeURIComponent(wd)}${suffix}`;
    const html = await fetchText(site, path);
    const list = parseCards(html, site.host);
    const pagecount = parsePageCount(html, page, list.length);
    return { page, pagecount, limit: PAGE_LIMIT, total: pagecount * PAGE_LIMIT, list };
  } catch (error) {
    console.error("[libvio][search]", error.message);
    return { page, pagecount: page, limit: PAGE_LIMIT, total: 0, list: [] };
  }
}
async function play(inReq, outResp) {
  return panPlay(inReq, outResp);
}
var libvio_default = {
  meta: {
    key: "libvio",
    name: "立播",
    type: 3
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/homeVod", homeVod);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/search", search);
    fastify.post("/play", play);
    fastify.get("/proxy/:site/:what/:flag/:shareId/:fileId/:end", panProxy);
  },
  check: getCache
};
module.exports = libvio_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
