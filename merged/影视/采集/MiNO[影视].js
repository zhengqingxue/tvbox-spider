// @name MiNO
// @author
// @description OmniBox 影视源（key: mino）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/MiNO[影视].js

/**
 * MiNO（key: mino）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/MiNO.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：MINO_URLS=地址1,地址2（覆盖站点默认地址）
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
var ORIGIN = "http://43.248.128.122:578";
var KEY = "mino";
var NAME = "MiNO";
var APP_KEY = "ak_c5b2dd1ce3b6764fb62af893120c7b43";
var PACKAGE = "com.yize.yzqns.cn";
var VERSION = "1.0.23";
var CERT_SHA256 = "9d3f7bad0e160dd63437a1d3267ae87c426700e376d505809e1055bba42c15e9";
var ROOT_PUBLIC_KEY = "fuo4aVfuy0aFpRTFiLPjzIMS3BM11t2IZ/JTitEkwk4=";
var UA = "okhttp/4.12.0";
var PAGE_SIZE = 20;
var AUTH_CODES = new Set([4600, 4601, 4602, 4603, 4604, 4605, 4606, 4609]);
var HEADERS = {
  "User-Agent": UA,
  "X-Version-Code": "23",
  "app-os": "android",
  "app-api-verify-sign": CERT_SHA256.toUpperCase(),
  "X-Device-Risk": "0",
  "Content-Type": "application/json; charset=utf-8"
};
var FILTERS = [
  ["class", "classes", "类型"],
  ["area", "areas", "地区"],
  ["lang", "langs", "语言"],
  ["year", "years", "年份"],
  ["sort", "sorts", "排序"]
];
var text = (value) => String(value ?? "").trim();
var positiveId = (value) => /^[1-9]\d*$/.test(text(value)) ? text(value) : "";
var pageNumber = (body) => Math.max(1, Number.parseInt(body.page ?? body.pg, 10) || 1);
var label = (value) => text(value).replace(/\$/g, "＄").replace(/#/g, "＃");
function failure(message, retryable = false) {
  return Object.assign(new Error("MiNO：" + message), { retryable });
}
function publicKey(raw) {
  const bytes = Buffer.from(raw, "base64");
  if (bytes.length !== 32) throw failure("验证公钥格式无效");
  return crypto.createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), bytes]), format: "der", type: "spki" });
}
function verifySigned(raw, keys, type) {
  const parts = text(raw).split(".");
  if (parts.length !== 2) throw failure("签名数据格式无效");
  const payload = Buffer.from(parts[0], "base64"), signature = Buffer.from(parts[1], "base64");
  if (signature.length !== 64 || !keys.some((key) => crypto.verify(null, payload, key, signature))) throw failure("签名校验失败");
  let value;
  try {
    value = JSON.parse(payload.toString("utf8"));
  } catch {
    throw failure("签名数据不是有效 JSON");
  }
  if (value.v !== 1 || value.typ !== type || value.app_key !== APP_KEY) throw failure("签名数据的应用绑定不符");
  return value;
}
function httpUrl(raw, base) {
  try {
    const url = new URL(raw, base);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}
function canonicalQuery(url) {
  const pairs = url.search.slice(1).split("&").map((part) => {
    const split = part.indexOf("=");
    return split < 0 ? [part, ""] : [part.slice(0, split), part.slice(split + 1)];
  });
  const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  return pairs.sort((a, b) => compare(a[0], b[0]) || compare(a[1], b[1])).map(([key, value]) => key ? key + "=" + value : "").join("&");
}
function mediaHeaders(...sources) {
  const result = { "User-Agent": UA };
  for (let source of sources) {
    if (typeof source === "string") {
      try {
        source = JSON.parse(source);
      } catch {
        continue;
      }
    }
    if (!source || typeof source !== "object" || Array.isArray(source)) continue;
    for (const [key, value] of Object.entries(source)) {
      if (!/^[!#$%&'*+.^_`|~0-9a-z-]+$/i.test(key) || typeof value !== "string" || /[\r\n]/.test(value)) continue;
      const old = Object.keys(result).find((name) => name.toLowerCase() === key.toLowerCase());
      if (old) delete result[old];
      result[key] = value;
    }
  }
  return result;
}
function playResult(url, header, parse) {
  if (new URL(url).hostname === "pcvideohwyun.titan.mgtv.com") {
    for (const key of Object.keys(header)) if (["referer", "user-agent"].includes(key.toLowerCase())) delete header[key];
    header["User-Agent"] = UA;
  }
  return { parse, url, header };
}
function buildFilters(data) {
  return FILTERS.flatMap(([key, property, name]) => {
    const values = (Array.isArray(data?.[property]) ? data[property] : []).map((value) => key === "sort" ? { n: text(value.label), v: text(value.value) } : { n: text(value), v: value === "全部" ? "" : text(value) });
    const unique = [...new Map(values.filter((value) => value.n).map((value) => [value.v, value])).values()];
    return unique.length ? [{ key, name, init: key === "sort" ? unique[0].v : "", value: unique }] : [];
  });
}
function video(item) {
  return Object.fromEntries([
    "vod_id",
    "vod_name",
    "vod_pic",
    "vod_remarks",
    "vod_content",
    "vod_year",
    "vod_area",
    "vod_lang",
    "vod_actor",
    "vod_director",
    "vod_class",
    "type_name"
  ].map((key) => [key, text(item?.[key])]));
}
function pageResult(data, page) {
  const pagination = data?.pagination || data || {};
  const list = (data?.videos || data?.hits || []).map(video).filter((item) => item.vod_id && item.vod_name);
  return {
    page: Number(pagination.page) || page,
    pagecount: Math.max(1, Number(pagination.total_pages) || 1),
    limit: Number(pagination.page_size || pagination.limit) || PAGE_SIZE,
    total: Number(pagination.total) || 0,
    list
  };
}
function episodes(line) {
  return text(line?.url).split("#").map((part, index) => {
    const split = part.indexOf("$");
    return { index, name: split >= 0 ? part.slice(0, split) : String(index + 1), token: split >= 0 ? part.slice(split + 1) : part };
  }).filter((item) => item.token);
}
function detailResult(info) {
  const groups = (Array.isArray(info?.vod_url_with_player) ? info.vod_url_with_player : []).flatMap((line) => {
    if (!text(line.code)) return [];
    const urls = episodes(line).map((episode) => {
      const id = Buffer.from(JSON.stringify({ v: 1, id: String(info.vod_id), line: text(line.code), ep: episode.index, name: episode.name })).toString("base64url");
      return label(episode.name) + "$mino:" + id;
    });
    return urls.length ? [{ name: label(line.name || line.code), urls }] : [];
  });
  return {
    ...video(info),
    vod_play_from: groups.map((group) => group.name).join("$$$"),
    vod_play_url: groups.map((group) => group.urls.join("#")).join("$$$")
  };
}
function playId(raw) {
  try {
    if (typeof raw !== "string" || !raw.startsWith("mino:") || raw.length > 16384) throw new Error();
    const value = JSON.parse(Buffer.from(raw.slice(5), "base64url").toString("utf8"));
    if (value.v !== 1 || !positiveId(value.id) || typeof value.line !== "string" || !value.line || !Number.isSafeInteger(value.ep) || value.ep < 0 || typeof value.name !== "string") throw new Error();
    return value;
  } catch {
    throw failure("播放 ID 无效，请重新打开详情");
  }
}
function createClient(http2, rootKey, now) {
  const root = publicKey(rootKey), deviceId = crypto.randomUUID();
  let session = null, pending = null;
  async function json(url, options = {}) {
    let response;
    try {
      response = await http2.request({
        url,
        timeout: 15e3,
        maxContentLength: 8 * 1024 * 1024,
        maxRedirects: 0,
        validateStatus: () => true,
        ...options
      });
    } catch {
      throw failure("网络请求失败");
    }
    if (response.status < 200 || response.status >= 300) throw failure("请求失败（HTTP " + response.status + "）", [401, 403].includes(response.status));
    let data = response.data;
    if (typeof data === "string") {
      try {
        data = JSON.parse(data);
      } catch {
      }
    }
    return data;
  }
  async function handshake() {
    const ecdh = crypto.createECDH("prime256v1");
    ecdh.generateKeys();
    const envelope = await json(ORIGIN + "/api/v1/security/init", { method: "POST", headers: HEADERS, data: JSON.stringify({
      platform: "android",
      version: VERSION,
      device_id: deviceId,
      client_pub: ecdh.getPublicKey().toString("base64"),
      so_version: 23
    }) });
    if (Number(envelope?.code) !== 1) throw failure("匿名会话初始化失败");
    const data = envelope.data, received = now(), serverTime = Number(data?.server_time);
    if (!data?.session_id || !Number.isFinite(serverTime) || !(Number(data.expires_in) > 0)) throw failure("会话响应无效");
    const cert = verifySigned(data.license_cert, [root], "backend_cert");
    const serverExpires = cert.not_after + 86400, wallExpires = cert.not_after + 345600;
    if (!Number.isSafeInteger(cert.not_after) || serverTime > serverExpires || Math.floor(received / 1e3) > wallExpires) throw failure("服务证书已超过有效宽限期或时间无效");
    if (!cert.domains?.includes(new URL(ORIGIN).hostname) || !cert.android?.some((app) => app.package === PACKAGE && text(app.cert_sha256).toLowerCase() === CERT_SHA256)) throw failure("服务证书的域名或应用绑定不符");
    if (!Array.isArray(cert.backend_pubkeys) || !cert.backend_pubkeys.length) throw failure("服务证书缺少票据验证公钥");
    let secret;
    try {
      secret = ecdh.computeSecret(Buffer.from(data.server_pub, "base64"));
    } catch {
      throw failure("会话公钥无效");
    }
    return {
      id: data.session_id,
      deviceId,
      offset: serverTime * 1e3 - received,
      expires: Math.min(
        received + Number(data.expires_in) * 1e3,
        received + (serverExpires - serverTime) * 1e3,
        wallExpires * 1e3
      ),
      signKey: Buffer.from(crypto.hkdfSync("sha256", secret, data.session_id, "bwv/apisec/ecdh-signkey/v1", 32)),
      bodyKey: Buffer.from(crypto.hkdfSync("sha256", secret, data.session_id, "bwv/apisec/ecdh-bodykey/v1", 32)),
      backendKeys: cert.backend_pubkeys.map(publicKey)
    };
  }
  async function ensureSession() {
    if (session && session.expires > now() + 3e4) return session;
    if (!pending) pending = handshake().then((value) => session = value).finally(() => {
      pending = null;
    });
    return pending;
  }
  async function call(path, params) {
    const url = new URL(path, ORIGIN);
    if (url.origin !== ORIGIN || !url.pathname.startsWith("/api/v1/")) throw failure("拒绝向外部地址发送会话签名");
    for (let attempt = 0; attempt < 2; attempt++) {
      const current = await ensureSession();
      try {
        const method = params ? "POST" : "GET", timestamp = String(Math.floor((now() + current.offset) / 1e3));
        const body = params ? JSON.stringify({ ...params, ver: VERSION, osType: 2, sysVer: "13", version_code: 23, device_id: deviceId, time: timestamp }) : "";
        const hash = crypto.createHash("sha256").update(body).digest("hex"), nonce = crypto.randomBytes(16).toString("hex");
        const canonical = [method, url.pathname, canonicalQuery(url), hash, timestamp, nonce, deviceId, current.id, VERSION].join("\n");
        const envelope = await json(url.href, { method, ...body ? { data: body } : {}, headers: {
          ...HEADERS,
          "X-Session-Id": current.id,
          "X-Timestamp": timestamp,
          "X-Nonce": nonce,
          "X-Sign": crypto.createHmac("sha256", current.signKey).update(canonical).digest("hex"),
          "X-Body-Sha256": hash,
          "X-App-Version": VERSION,
          "X-Device-Id": deviceId
        } });
        const code = Number(envelope?.code);
        if (code !== 1 && code !== 200) throw failure("接口返回错误（" + (Number.isFinite(code) ? code : "无效响应") + "）", AUTH_CODES.has(code));
        let data = code === 200 ? envelope : envelope.data;
        if (data?.enc) {
          try {
            const bytes = Buffer.from(data.payload, "base64");
            const decipher = crypto.createDecipheriv("aes-256-gcm", current.bodyKey, bytes.subarray(0, 12));
            decipher.setAuthTag(bytes.subarray(-16));
            data = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString("utf8"));
          } catch {
            throw failure("响应解密校验失败");
          }
        }
        return { data, session: current };
      } catch (error) {
        if (!error.retryable || attempt) throw error;
        if (session === current) session = null;
      }
    }
  }
  return { init: ensureSession, call, json, now };
}
async function resolvePlay(client, rawId) {
  const id = playId(rawId);
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: detail } = await client.call("/api/v1/video/detail?id=" + id.id);
    const line = detail?.vod_info?.vod_url_with_player?.find((item) => text(item.code) === id.line);
    if (!line) throw failure("该线路已失效，请刷新详情");
    const items = episodes(line);
    let episode = items.find((item) => item.index === id.ep && item.name === id.name);
    if (!episode) {
      const matches = items.filter((item) => item.name === id.name);
      if (matches.length === 1) episode = matches[0];
    }
    if (!episode) throw failure("该剧集已变更，请刷新详情");
    let data = { ...line, url: episode.token };
    if (episode.token.startsWith("tk:")) {
      const result = await client.call("/api/v1/vod/ticket", { token: episode.token });
      const ticket = verifySigned(result.data?.ticket, result.session.backendKeys, "play_ticket");
      if (ticket.token !== episode.token || ticket.device_id !== result.session.deviceId || String(ticket.vod_id) !== id.id || ticket.ep !== episode.index || String(ticket.data?.vod_id) !== id.id || ticket.data?.ep_index !== episode.index) throw failure("播放票据的影片、剧集或设备绑定不符");
      const time = (client.now() + result.session.offset) / 1e3;
      if (!Number.isFinite(ticket.iat) || !Number.isFinite(ticket.exp) || ticket.iat > time + 60) throw failure("播放票据时间无效");
      if (ticket.exp <= time) {
        if (!attempt) continue;
        throw failure("播放票据已过期，请重试");
      }
      data = { ...line, ...ticket.data };
    }
    if (Number(data.parse_secret) === 1) throw failure("该线路需要尚未支持的加密解析");
    let url = httpUrl(data.url), header = mediaHeaders(data.header, data.headers);
    if (data.parse_api) {
      const parser = httpUrl(text(data.parse_api) + encodeURIComponent(data.url), ORIGIN);
      if (!parser) throw failure("解析入口无效");
      const internal = new URL(parser).origin === ORIGIN;
      const result = internal ? (await client.call(parser)).data : await client.json(parser, { headers: { "User-Agent": UA }, maxRedirects: 3 });
      if (typeof result === "string" && /<html|<!doctype/i.test(result)) return { parse: 1, url: parser, header: { "User-Agent": UA } };
      if (Number(result?.code) !== 200 || Number(result?.encryption) === 1 || !httpUrl(result?.url)) throw failure("该线路解析失败");
      url = httpUrl(result.url);
      header = mediaHeaders(header, result.header, result.headers);
      return playResult(url, header, 0);
    }
    if (!url) throw failure("该线路没有可用媒体地址");
    return playResult(url, header, /\.(?:m3u8|mp4|mkv|flv|mpd|ts)(?:[?#]|$)/i.test(url) ? 0 : 1);
  }
}
function createMinoSpider({ http: http2 = req_default, rootKey = ROOT_PUBLIC_KEY, now = () => Date.now() } = {}) {
  return {
    meta: { key: KEY, name: NAME, type: 3 },
    api: async (fastify) => {
      const client = createClient(http2, rootKey, now), filters = new Map();
      let metadata = null, metadataExpires = 0;
      async function getClasses() {
        if (metadata && metadataExpires > now()) return metadata;
        const { data } = await client.call("/api/v1/search/types");
        if (!Array.isArray(data)) throw failure("分类响应无效");
        metadata = data.filter((item) => positiveId(item.type_id) && text(item.type_name)).map((item) => ({ type_id: String(item.type_id), type_name: text(item.type_name) }));
        metadataExpires = now() + 3e5;
        return metadata;
      }
      async function getFilters(id) {
        const cached = filters.get(id);
        if (cached && cached.expires > now()) return cached.value;
        const value = buildFilters((await client.call("/api/v1/category/filters?type_id=" + id)).data);
        filters.set(id, { value, expires: now() + 3e5 });
        return value;
      }
      fastify.post("/init", async () => {
        await client.init();
        return {};
      });
      fastify.post("/home", async (request) => {
        const classes = await getClasses(), output = {}, pending = [];
        await Promise.all(classes.map(async (item) => {
          if (request.body?.deferFilters === true && !(filters.get(item.type_id)?.expires > now())) {
            output[item.type_id] = [{ key: "class", name: "类型", init: "", value: [{ n: "全部", v: "" }] }];
            pending.push(item.type_id);
          } else {
            try {
              output[item.type_id] = await getFilters(item.type_id);
            } catch {
            }
          }
        }));
        return { class: classes, filters: output, ...pending.length ? { filters_pending: pending } : {} };
      });
      fastify.post("/filters", async (request) => {
        const id = positiveId(request.body?.id ?? request.body?.tid);
        return { filters: id && (await getClasses()).some((item) => item.type_id === id) ? await getFilters(id) : [] };
      });
      fastify.post("/category", async (request) => {
        const body = request.body || {}, id = positiveId(body.id ?? body.tid), page = pageNumber(body);
        if (!id) return pageResult({}, page);
        const filter = body.filters || body.extend || {}, params = new URLSearchParams({ type_id: id, page: String(page), page_size: String(PAGE_SIZE) });
        for (const [key] of FILTERS) if (filter[key]) params.set(key, text(filter[key]));
        return pageResult((await client.call("/api/v1/category/videos?" + params)).data, page);
      });
      fastify.post("/search", async (request) => {
        const body = request.body || {}, page = pageNumber(body), keyword = text(body.wd ?? body.keyword);
        if (!keyword) return pageResult({}, page);
        const params = new URLSearchParams({ wd: keyword, page: String(page), page_size: String(PAGE_SIZE) });
        return pageResult((await client.call("/api/v1/search?" + params)).data, page);
      });
      fastify.post("/detail", async (request) => {
        const ids = [...new Set((Array.isArray(request.body?.id) ? request.body.id : [request.body?.id]).map(positiveId).filter(Boolean))];
        const list = await Promise.all(ids.map(async (id) => detailResult((await client.call("/api/v1/video/detail?id=" + id)).data?.vod_info)));
        return { list: list.filter((item) => item.vod_id && item.vod_name) };
      });
      fastify.post("/play", (request) => resolvePlay(client, request.body?.id));
    }
  };
}
var spider = createMinoSpider();
var mino_default = {
  meta: { key: KEY, name: NAME, type: 3 },
  api: spider.api
};
module.exports = mino_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
