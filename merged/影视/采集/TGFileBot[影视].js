// @name TGFileBot
// @author
// @description OmniBox 影视源（key: tgfilebot）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/TGFileBot[影视].js

/**
 * TGFileBot（key: tgfilebot）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/TGFileBot.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：TGFILEBOT_URLS=地址1,地址2（覆盖站点默认地址）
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
const axios = (() => { const m = __requireShim("axios"); return m && m.default ? m.default : m; })();
var hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
var DEFAULT_URL = "http://127.0.0.1:8080";
var getCache = async (server, key, defaultValue) => {
  const obj = await server.db.getObjectDefault(`/tgfilebot`, {});
  if (hasOwn(obj, key)) {
    return obj[key];
  }
  const config = server.config?.tgfilebot || {};
  if (hasOwn(config, key)) {
    return config[key];
  }
  return defaultValue;
};
var getUrlCache = (server) => getCache(server, "url", DEFAULT_URL);
var getPasswordCache = (server) => getCache(server, "password", "");
var DEFAULT_BASE_URL = "http://127.0.0.1:8080";
var DEFAULT_PIC = "";
var PAGE_LIMIT = 20;
var REPLY_LIMIT = 30;
async function init(_inReq, _outResp) {
  return {};
}
function trimTrailingSlash(value) {
  value = String(value || "").trim();
  while (value.endsWith("/")) value = value.slice(0, -1);
  return value;
}
function cleanName(name) {
  return String(name || "").replace(/\s+/g, " ").trim();
}
function cleanEpisodeName(name) {
  return cleanName(name).replace(/[$#]/g, " ");
}
function cleanMarkdownTitle(line) {
  return cleanName(line).replace(/^>+\s*/, "").replace(/^\*\*(.*?)\*\*$/, "$1").replace(/^__(.*?)__$/, "$1").replace(/^`(.*?)`$/, "$1").replace(/^\[(.*?)\]\([^)]*\)$/, "$1").replace(/^[-•]\s*/, "").replace(/^\*\s+/, "").trim();
}
function firstContentLine(text) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  for (const rawLine of lines) {
    const line = cleanName(rawLine);
    if (!line) continue;
    if (/^(主演|类型|制片国家|语言|上映日期|片长|又名|导演|编剧)\s*[:：]/.test(cleanMarkdownTitle(line))) continue;
    return line;
  }
  return "";
}
function normalizeDigits(value) {
  return String(value || "").replace(/[０-９]/g, (char) => String(char.charCodeAt(0) - 65296));
}
function chineseNumberToInt(value) {
  const text = String(value || "").replace(/两/g, "二");
  if (!text) return 0;
  if (/^\d+$/.test(text)) return Number(text);
  const digits = { 零: 0, "〇": 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const units = { 十: 10, 百: 100, 千: 1e3, 万: 1e4 };
  let total = 0;
  let section = 0;
  let number = 0;
  for (const char of text) {
    if (digits[char] !== void 0) {
      number = digits[char];
      continue;
    }
    const unit = units[char];
    if (!unit) return 0;
    if (unit === 1e4) {
      section = (section + number) * unit;
      total += section;
      section = 0;
    } else {
      section += (number || 1) * unit;
    }
    number = 0;
  }
  return total + section + number;
}
function parseEpisodeRemarkFromName(name) {
  const source = cleanName(name).replace(/\.[a-z0-9]{2,5}$/i, "");
  let match = source.match(/(?:^|[^0-9０-９])(?:第\s*)?([0-9０-９]{1,4})\s*(?:集|話|话|回|期)(?:\D|$)/);
  if (match) return "第" + normalizeDigits(match[1]).replace(/^0+/, "") + "集";
  match = source.match(/^0*([1-9][0-9]{0,3})(?=[\s._\-【\[（(]|$)/);
  if (match) return "第" + match[1] + "集";
  return "";
}
function episodeNumberFromText(value) {
  const source = normalizeDigits(cleanName(value));
  let match = source.match(/第\s*([0-9]{1,4}|[零〇一二三四五六七八九十百千万两]{1,8})\s*(?:集|話|话|回|期)/);
  if (match) return chineseNumberToInt(match[1].replace(/^0+/, ""));
  match = source.match(/^0*([1-9][0-9]{0,3})(?=[\s._\-【\[（(]|$)/);
  if (match) return Number(match[1]);
  return 0;
}
function parseTaggedTitle(text, fileName) {
  const firstLine = cleanMarkdownTitle(firstContentLine(text));
  if (!firstLine) return { name: "", remark: "" };
  const bracket = firstLine.match(/^[【\[]\s*([^】\]]+?)\s*[】\]]/);
  if (bracket) {
    return {
      name: cleanName(bracket[1]),
      remark: parseEpisodeRemarkFromName(fileName)
    };
  }
  const content = firstLine.startsWith("#") ? firstLine.replace(/^#+\s*/, "").trim() : firstLine;
  if (!content) return { name: "", remark: "" };
  if (!firstLine.startsWith("#")) return { name: cleanName(content), remark: parseEpisodeRemarkFromName(fileName) };
  const match = content.match(/^(.*?)\s*(第\s*[0-9０-９零〇一二三四五六七八九十百千万两]+\s*(?:集|話|话|回|期))(?:\s|$)/);
  if (!match) return { name: cleanName(content), remark: parseEpisodeRemarkFromName(fileName) };
  return {
    name: cleanName(match[1]),
    remark: cleanName(match[2]).replace(/\s+/g, "")
  };
}
function toList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value[Symbol.iterator] === "function" && typeof value !== "string") {
    return [...value].filter((item) => item !== void 0 && item !== null);
  }
  if (typeof value.length === "number" && typeof value !== "string") {
    const list = [];
    for (let i = 0; i < value.length; i++) {
      if (value[i] !== void 0 && value[i] !== null) list.push(value[i]);
    }
    return list;
  }
  if (typeof value === "object") {
    return Object.keys(value).filter((key) => /^\d+$/.test(key)).sort((a, b) => Number(a) - Number(b)).map((key) => value[key]).filter((item) => item !== void 0 && item !== null);
  }
  return [];
}
function encodeToken(payload) {
  return encodeURIComponent(JSON.stringify(payload || {}));
}
function decodeToken(token) {
  if (!token) return {};
  return JSON.parse(decodeURIComponent(String(token)));
}
function formatFileSize(size) {
  size = Number(size || 0);
  if (!size || size < 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = size;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  const digits = index === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[index]}`;
}
function formatDate(timestamp) {
  timestamp = Number(timestamp || 0);
  if (!timestamp) return "";
  const date = new Date(timestamp * 1e3);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${month}-${day} ${hour}:${minute}`;
}
function countKeywordHits(text, words) {
  let hits = 0;
  for (const word of words) {
    if (text.indexOf(word) >= 0) hits++;
  }
  return hits;
}
function isAdItem(item) {
  const text = String(item && item.text || "");
  const name = String(item && item.name || "");
  const source = (text + "\n" + name).toLowerCase();
  if (!source.trim()) return false;
  const strongWords = [
    "@duguan",
    "赌馆",
    "活动频道",
    "首存",
    "流水",
    "注册送",
    "新用户注册",
    "关闭vpn",
    "娱乐城",
    "娱乐平台",
    "赌场",
    "博彩",
    "百家乐",
    "六合彩",
    "送彩金",
    "彩金",
    "投注",
    "充值",
    "提款",
    "提现",
    "上分",
    "下分",
    "返水",
    "佣金",
    "盘口",
    "验资",
    "官方客服",
    "福利频道",
    "注册网址",
    "担保域名"
  ];
  const hits = countKeywordHits(source, strongWords);
  const actionHits = countKeywordHits(source, ["注册", "首存", "首充", "充值", "存款", "流水", "返水", "下注", "投注", "上分", "下分", "彩金", "送彩金", "佣金", "救援金", "提款", "提现", "出款", "领取"]);
  const sceneHits = countKeywordHits(source, ["活动频道", "平台", "信誉平台", "娱乐城", "娱乐平台", "赌场", "博彩", "百家乐", "六合彩", "视讯", "真人", "盘口", "狗庄", "pg集团", "pg娱乐城", "pg直营", "汇旺", "豪博娱乐", "验资", "vpn", "浏览器用4g网络"]);
  const contactHits = countKeywordHits(source, ["官方客服", "福利频道", "注册网址", "担保域名", "总群", "客服", "频道", "bot", "http://", "https://"]);
  const mentionCount = (source.match(/@[a-z0-9_]{4,}/g) || []).length;
  const domainCount = (source.match(/[a-z0-9][a-z0-9-]+\.(?:com|net|cc|top|vip|app)\b/g) || []).length;
  const hasManyRegisterLines = (source.match(/注册/g) || []).length >= 3;
  return hits >= 2 || actionHits > 0 && sceneHits > 0 || actionHits >= 2 && (contactHits > 0 || mentionCount >= 2 || domainCount > 0) || sceneHits >= 2 && (contactHits > 0 || mentionCount >= 2 || domainCount > 0) || hasManyRegisterLines;
}
async function getConfig(server) {
  const url = process.env.TGFILEBOT_URL || await getUrlCache(server);
  const password = process.env.TGFILEBOT_PASSWORD || process.env.TGFILEBOT_KEY || await getPasswordCache(server);
  return {
    url: trimTrailingSlash(url) || DEFAULT_BASE_URL,
    password: String(password || "").trim()
  };
}
async function buildApiUrl(server, pathname, params = {}) {
  const config = await getConfig(server);
  const url = new URL(pathname, config.url + "/");
  const query = { ...params };
  if (config.password) query.key = config.password;
  for (const [key, value] of Object.entries(query)) {
    if (value === void 0 || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}
async function apiGet(server, pathname, params = {}, timeout = 3e4) {
  const url = await buildApiUrl(server, pathname, params);
  const response = await axios.get(url, {
    timeout,
    validateStatus: () => true
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`TGFileBot ${pathname} HTTP ${response.status}`);
  }
  if (typeof response.data === "string") return JSON.parse(response.data);
  return response.data || {};
}
function searchKeywordVariants(keywords) {
  const normalized = cleanName(keywords);
  if (!normalized) return [];
  if (normalized.startsWith("#")) return [normalized];
  return [normalized, "#" + normalized];
}
function normalizeSearchText(value) {
  return cleanMarkdownTitle(value).replace(/^#+\s*/, "").replace(/[\s._\-:：,，.。!！?？、/\\|()[\]【】（）《》<>〈〉"'“”‘’·]/g, "").toLowerCase();
}
function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function hasExactHashtag(text, keywords) {
  const word = cleanName(keywords).replace(/^#+\s*/, "");
  if (!word) return false;
  return new RegExp("(^|\\s)#" + escapeRegExp(word) + "(?=\\s|$|#)").test(String(text || ""));
}
function vodPayload(video) {
  try {
    return decodeToken(video && video.vod_id);
  } catch (_) {
    return {};
  }
}
function searchScore(video, keywords) {
  const payload = vodPayload(video);
  const query = normalizeSearchText(cleanName(keywords).replace(/^#+\s*/, ""));
  if (!query) return 0;
  const title = normalizeSearchText(payload.name || video && video.vod_name || "");
  const firstLine = normalizeSearchText(firstContentLine(payload.text || ""));
  const text = normalizeSearchText(payload.text || "");
  if (title === query) return 100;
  if (firstLine === query) return 98;
  if (hasExactHashtag(payload.text || "", keywords)) return 95;
  if (title.startsWith(query)) return 80;
  if (firstLine.startsWith(query)) return 75;
  if (title.indexOf(query) >= 0) return 60;
  if (firstLine.indexOf(query) >= 0) return 50;
  if (text.indexOf(query) >= 0) return 10;
  return 0;
}
function sortSearchResults(list, keywords) {
  return list.map((video, index) => {
    const payload = vodPayload(video);
    return {
      video,
      index,
      score: searchScore(video, keywords),
      date: Number(payload.date || 0)
    };
  }).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.date !== a.date) return b.date - a.date;
    return a.index - b.index;
  }).map((item) => item.video);
}
function mergeVodList(target, source) {
  const seen = new Set(target.map((video) => {
    const payload = vodPayload(video);
    return `${payload.cid || ""}:${payload.mid || ""}`;
  }));
  for (const video of source) {
    const payload = vodPayload(video);
    const key = `${payload.cid || ""}:${payload.mid || ""}`;
    if (key !== ":" && seen.has(key)) continue;
    if (key !== ":") seen.add(key);
    target.push(video);
  }
  return target;
}
function buildVodFromItem(item, channelName = "") {
  const tagged = parseTaggedTitle(item?.text || item?.name, item?.name);
  const name = tagged.name || cleanName(item?.name) || `Telegram ${item?.mid || ""}`.trim();
  const remark = tagged.remark || cleanName(item?.remark);
  const payload = {
    cid: item?.cid,
    mid: item?.mid,
    reply_mid: item?.reply_mid || 0,
    name,
    remark,
    text: item?.text || "",
    size: item?.size || 0,
    date: item?.date || 0,
    channel: channelName || ""
  };
  return {
    vod_id: encodeToken(payload),
    vod_name: name,
    type_name: channelName || "",
    vod_pic: item?.pic || item?.cover || item?.thumb || DEFAULT_PIC,
    vod_remarks: payload.remark || "",
    topRightRemarks: formatFileSize(item?.size) || ""
  };
}
function appendItemsFromGroups(groups) {
  const list = [];
  for (const group of toList(groups)) {
    const channelName = group && group.channel ? group.channel : "";
    const items = toList(group && group.item);
    for (const item of items) {
      if (!item || isAdItem(item)) continue;
      list.push(buildVodFromItem(item, channelName));
    }
  }
  list.sort((a, b) => {
    try {
      return Number(decodeToken(b.vod_id).date || 0) - Number(decodeToken(a.vod_id).date || 0);
    } catch (_) {
      return 0;
    }
  });
  return list;
}
function shouldFetchReplies(payload) {
  if (!payload || !payload.cid) return false;
  if (payload.reply_mid) return true;
  const text = String(payload.text || "");
  if (!text.trim()) return false;
  return /(剧集选择|评论区|评论|留言|回复|comment=|t\.me\/[a-z0-9_]+\/\d+\?comment=|t\.me\/c\/\d+\/\d+\?comment=)/i.test(text);
}
function buildPlayItem(title, payload) {
  return `${cleanEpisodeName(title)}$${encodeToken(playPayload(payload))}`;
}
function playPayload(payload) {
  return {
    cid: payload?.cid,
    mid: payload?.mid,
    reply_mid: payload?.reply_mid || 0,
    name: payload?.name || "",
    remark: payload?.remark || "",
    size: payload?.size || 0,
    date: payload?.date || 0,
    channel: payload?.channel || ""
  };
}
function splitPlayItem(item) {
  const text = String(item || "");
  const index = text.indexOf("$");
  if (index < 0) return { title: text, token: "" };
  return {
    title: text.slice(0, index),
    token: text.slice(index + 1)
  };
}
function playItemEpisodeNumber(item) {
  const parts = splitPlayItem(item);
  try {
    const payload = decodeToken(parts.token);
    const remarkEpisode = episodeNumberFromText(payload.remark || "");
    if (remarkEpisode > 0) return remarkEpisode;
  } catch (_) {
  }
  return episodeNumberFromText(parts.title);
}
function sortPlayItemsByEpisode(playItems) {
  return playItems.map((item, index) => ({
    item,
    index,
    episode: playItemEpisodeNumber(item)
  })).sort((a, b) => {
    const aHasEpisode = a.episode > 0;
    const bHasEpisode = b.episode > 0;
    if (aHasEpisode && bHasEpisode && a.episode !== b.episode) return a.episode - b.episode;
    if (aHasEpisode !== bHasEpisode) return aHasEpisode ? -1 : 1;
    return a.index - b.index;
  }).map((entry) => entry.item);
}
function playTitleWithSize(title, size) {
  const base = cleanEpisodeName(title);
  const labelSize = formatFileSize(size);
  if (!labelSize || base.indexOf(labelSize) >= 0) return base;
  return `${base} ${labelSize}`;
}
function normalizeReplyGroups(json) {
  if (json && json.items) return toList(json.items);
  if (json && json.item) return [json];
  return toList(json);
}
function mergeReplyPlayItems(playItems, payload, replyGroups) {
  const seen = new Set();
  for (const playItem of playItems) {
    const token = String(playItem).split("$").slice(1).join("$");
    try {
      const item = decodeToken(token);
      seen.add(`${item.cid || ""}:${item.mid || ""}`);
    } catch (_) {
    }
  }
  for (const group of toList(replyGroups)) {
    const items = toList(group && group.item);
    for (const item of items) {
      if (!item || !item.cid || !item.mid || isAdItem(item)) continue;
      const key = `${item.cid}:${item.mid}`;
      if (seen.has(key)) continue;
      const tagged = parseTaggedTitle(item.text || payload.text || item.name, item.name);
      const replyName = tagged.name || payload.name;
      const replyRemark = tagged.remark || parseEpisodeRemarkFromName(item.name) || "";
      const replyPayload = {
        ...payload,
        cid: item.cid,
        mid: item.mid,
        reply_mid: item.reply_mid || 0,
        name: replyName,
        remark: replyRemark,
        size: item.size || 0,
        date: item.date || payload.date || 0,
        text: item.text || payload.text || ""
      };
      const labelBase = replyRemark || cleanName(item.name) || payload.remark || payload.name;
      seen.add(key);
      playItems.push(buildPlayItem(playTitleWithSize(labelBase, item.size), replyPayload));
    }
  }
  return playItems;
}
async function home(inReq, _outResp) {
  try {
    const json = await apiGet(inReq.server, "/channels", {}, 12e3);
    const classes = toList(json.channels).map((channel) => {
      const id = cleanName(channel && channel.id);
      if (!id) return null;
      return {
        type_id: id,
        type_name: cleanName(channel.name) || id
      };
    }).filter(Boolean);
    return { class: classes };
  } catch (error) {
    console.error("[tgfilebot] channels failed", error?.message || error);
    return { class: [] };
  }
}
async function category(inReq, _outResp) {
  const page = Math.max(Number.parseInt(inReq.body?.page || "1", 10) || 1, 1);
  const channel = cleanName(inReq.body?.id || "all") || "all";
  const json = await apiGet(inReq.server, "/latest", {
    channel,
    page,
    limit: PAGE_LIMIT
  });
  const list = appendItemsFromGroups(json.items);
  return {
    page,
    pagecount: json.more ? page + 1 : page,
    limit: PAGE_LIMIT,
    total: json.total || list.length,
    list
  };
}
async function detail(inReq, _outResp) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const videos = [];
  for (const id of ids.filter(Boolean)) {
    const payload = decodeToken(id);
    const token = encodeToken(payload);
    const name = cleanName(payload.name) || `Telegram ${payload.mid || ""}`.trim();
    const playItems = [buildPlayItem(playTitleWithSize(payload.remark || name, payload.size), payload)];
    try {
      const replyMid = payload.reply_mid || payload.mid;
      if (payload.cid && replyMid && shouldFetchReplies(payload)) {
        const json = await apiGet(inReq.server, "/replies", {
          cid: payload.cid,
          mid: replyMid,
          limit: REPLY_LIMIT
        }, 2e4);
        mergeReplyPlayItems(playItems, payload, normalizeReplyGroups(json));
      }
    } catch (error) {
      console.error("[tgfilebot] replies skipped", error?.message || error);
    }
    const content = [
      payload.remark ? `Remark: ${payload.remark}` : "",
      payload.channel ? `Channel: ${payload.channel}` : "",
      payload.cid ? `CID: ${payload.cid}` : "",
      payload.mid ? `MID: ${payload.mid}` : "",
      payload.size ? `Size: ${formatFileSize(payload.size)}` : "",
      payload.date ? `Date: ${formatDate(payload.date)}` : "",
      cleanName(payload.text || "")
    ].filter(Boolean).join("\n");
    videos.push({
      vod_id: token,
      vod_name: name,
      type_name: payload.channel || "",
      vod_pic: payload.pic || DEFAULT_PIC,
      vod_remarks: payload.remark || "",
      topRightRemarks: formatFileSize(payload.size) || "",
      vod_content: content,
      vod_play_from: "TGFileBot",
      vod_play_url: sortPlayItemsByEpisode(playItems).join("#")
    });
  }
  return { list: videos };
}
async function play(inReq, _outResp) {
  const payload = decodeToken(inReq.body?.id);
  if (!payload.cid || !payload.mid) {
    return { parse: 0, url: "" };
  }
  return {
    parse: 0,
    url: await buildApiUrl(inReq.server, "/stream", {
      cid: payload.cid,
      mid: payload.mid,
      cate: "user"
    })
  };
}
async function search(inReq, _outResp) {
  const keywords = cleanName(inReq.body?.wd || "");
  const page = Math.max(Number.parseInt(inReq.body?.page || "1", 10) || 1, 1);
  if (!keywords) {
    return { page, pagecount: page, list: [] };
  }
  let list = [];
  for (const keyword of searchKeywordVariants(keywords)) {
    try {
      const json = await apiGet(inReq.server, "/search", {
        keywords: keyword,
        page,
        limit: PAGE_LIMIT
      }, 2e4);
      list = mergeVodList(list, appendItemsFromGroups(json.items));
    } catch (error) {
      console.error("[tgfilebot] search variant failed", keyword, error?.message || error);
    }
  }
  list = sortSearchResults(list, keywords);
  return {
    page,
    pagecount: list.length >= PAGE_LIMIT ? page + 1 : page,
    limit: PAGE_LIMIT,
    total: list.length,
    list
  };
}
var tgfilebot_default = {
  meta: {
    key: "tgfilebot",
    name: "TGFileBot",
    type: 3
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
  }
};
module.exports = tgfilebot_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
