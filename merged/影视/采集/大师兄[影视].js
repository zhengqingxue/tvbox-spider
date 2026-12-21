// @name 大师兄
// @author
// @description OmniBox 影视源（key: dashixiong）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/大师兄[影视].js

/**
 * 「直」大师兄（key: dashixiong）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/大师兄.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：DASHIXIONG_URLS=地址1,地址2（覆盖站点默认地址）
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
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var require_utils = __commonJS({
  "node_modules/hls-parser/utils.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.getOptions = exports.setOptions = exports.hasOwnProp = exports.formatDate = exports.camelify = exports.splitByCommaWithPreservingQuotes = exports.trim = exports.splitAt = exports.tryCatch = exports.byteSequenceToHex = exports.hexToByteSequence = exports.toNumber = exports.INVALIDPLAYLIST = exports.CONDITIONALPARAMCHECK = exports.PARAMCHECK = exports.CONDITIONALASSERT = exports.ASSERT = exports.THROW = void 0;
    var options = {};
    function THROW(err) {
      if (!options.strictMode) {
        if (!options.silent) {
          console.error(err.message);
        }
        return;
      }
      throw err;
    }
    exports.THROW = THROW;
    function ASSERT(msg, ...options2) {
      for (const [index, param] of options2.entries()) {
        if (!param) {
          THROW(new Error(`${msg} : Failed at [${index}]`));
        }
      }
    }
    exports.ASSERT = ASSERT;
    function CONDITIONALASSERT(...options2) {
      for (const [index, [cond, param]] of options2.entries()) {
        if (!cond) {
          continue;
        }
        if (!param) {
          THROW(new Error(`Conditional Assert : Failed at [${index}]`));
        }
      }
    }
    exports.CONDITIONALASSERT = CONDITIONALASSERT;
    function PARAMCHECK(...options2) {
      for (const [index, param] of options2.entries()) {
        if (param === void 0) {
          THROW(new Error(`Param Check : Failed at [${index}]`));
        }
      }
    }
    exports.PARAMCHECK = PARAMCHECK;
    function CONDITIONALPARAMCHECK(...options2) {
      for (const [index, [cond, param]] of options2.entries()) {
        if (!cond) {
          continue;
        }
        if (param === void 0) {
          THROW(new Error(`Conditional Param Check : Failed at [${index}]`));
        }
      }
    }
    exports.CONDITIONALPARAMCHECK = CONDITIONALPARAMCHECK;
    function INVALIDPLAYLIST(msg) {
      THROW(new Error(`Invalid Playlist : ${msg}`));
    }
    exports.INVALIDPLAYLIST = INVALIDPLAYLIST;
    function toNumber(str, radix = 10) {
      if (typeof str === "number") {
        return str;
      }
      const num = radix === 10 ? Number.parseFloat(str) : Number.parseInt(str, radix);
      if (Number.isNaN(num)) {
        return 0;
      }
      return num;
    }
    exports.toNumber = toNumber;
    function hexToByteSequence(str) {
      if (str.startsWith("0x") || str.startsWith("0X")) {
        str = str.slice(2);
      }
      const numArray = [];
      for (let i = 0; i < str.length; i += 2) {
        numArray.push(toNumber(str.slice(i, i + 2), 16));
      }
      return Buffer.from(numArray);
    }
    exports.hexToByteSequence = hexToByteSequence;
    function byteSequenceToHex(sequence, start = 0, end = sequence.length) {
      if (end <= start) {
        THROW(new Error(`end must be larger than start : start=${start}, end=${end}`));
      }
      const array = [];
      for (let i = start; i < end; i++) {
        array.push(`0${(sequence[i] & 255).toString(16).toUpperCase()}`.slice(-2));
      }
      return `0x${array.join("")}`;
    }
    exports.byteSequenceToHex = byteSequenceToHex;
    function tryCatch(body, errorHandler) {
      try {
        return body();
      } catch (err) {
        return errorHandler(err);
      }
    }
    exports.tryCatch = tryCatch;
    function splitAt(str, delimiter, index = 0) {
      let lastDelimiterPos = -1;
      for (let i = 0, j = 0; i < str.length; i++) {
        if (str[i] === delimiter) {
          if (j++ === index) {
            return [str.slice(0, i), str.slice(i + 1)];
          }
          lastDelimiterPos = i;
        }
      }
      if (lastDelimiterPos !== -1) {
        return [str.slice(0, lastDelimiterPos), str.slice(lastDelimiterPos + 1)];
      }
      return [str];
    }
    exports.splitAt = splitAt;
    function trim(str, char = " ") {
      if (!str) {
        return str;
      }
      str = str.trim();
      if (char === " ") {
        return str;
      }
      if (str.startsWith(char)) {
        str = str.slice(1);
      }
      if (str.endsWith(char)) {
        str = str.slice(0, -1);
      }
      return str;
    }
    exports.trim = trim;
    function splitByCommaWithPreservingQuotes(str) {
      const list = [];
      let doParse = true;
      let start = 0;
      const prevQuotes = [];
      for (let i = 0; i < str.length; i++) {
        const curr = str[i];
        if (doParse && curr === ",") {
          list.push(str.slice(start, i).trim());
          start = i + 1;
          continue;
        }
        if (curr === '"' || curr === "'") {
          if (doParse) {
            prevQuotes.push(curr);
            doParse = false;
          } else if (curr === prevQuotes.at(-1)) {
            prevQuotes.pop();
            doParse = true;
          } else {
            prevQuotes.push(curr);
          }
        }
      }
      list.push(str.slice(start).trim());
      return list;
    }
    exports.splitByCommaWithPreservingQuotes = splitByCommaWithPreservingQuotes;
    function camelify(str) {
      const array = [];
      let nextUpper = false;
      for (const ch of str) {
        if (ch === "-" || ch === "_") {
          nextUpper = true;
          continue;
        }
        if (nextUpper) {
          array.push(ch.toUpperCase());
          nextUpper = false;
          continue;
        }
        array.push(ch.toLowerCase());
      }
      return array.join("");
    }
    exports.camelify = camelify;
    function formatDate(date) {
      const YYYY = date.getUTCFullYear();
      const MM = ("0" + (date.getUTCMonth() + 1)).slice(-2);
      const DD = ("0" + date.getUTCDate()).slice(-2);
      const hh = ("0" + date.getUTCHours()).slice(-2);
      const mm = ("0" + date.getUTCMinutes()).slice(-2);
      const ss = ("0" + date.getUTCSeconds()).slice(-2);
      const msc = ("00" + date.getUTCMilliseconds()).slice(-3);
      return `${YYYY}-${MM}-${DD}T${hh}:${mm}:${ss}.${msc}Z`;
    }
    exports.formatDate = formatDate;
    function hasOwnProp(obj, propName) {
      return Object.hasOwnProperty.call(obj, propName);
    }
    exports.hasOwnProp = hasOwnProp;
    function setOptions2(newOptions = {}) {
      options = Object.assign(options, newOptions);
    }
    exports.setOptions = setOptions2;
    function getOptions2() {
      return Object.assign({}, options);
    }
    exports.getOptions = getOptions2;
  }
});
var require_types = __commonJS({
  "node_modules/hls-parser/types.js"(exports) {
    "use strict";
    var __createBinding = exports && exports.__createBinding || (Object.create ? (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      var desc = Object.getOwnPropertyDescriptor(m, k);
      if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
        desc = { enumerable: true, get: function() {
          return m[k];
        } };
      }
      Object.defineProperty(o, k2, desc);
    }) : (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      o[k2] = m[k];
    }));
    var __setModuleDefault = exports && exports.__setModuleDefault || (Object.create ? (function(o, v) {
      Object.defineProperty(o, "default", { enumerable: true, value: v });
    }) : function(o, v) {
      o["default"] = v;
    });
    var __importStar = exports && exports.__importStar || function(mod) {
      if (mod && mod.__esModule) return mod;
      var result = {};
      if (mod != null) {
        for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
      }
      __setModuleDefault(result, mod);
      return result;
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.RenditionReport = exports.PrefetchSegment = exports.PartialSegment = exports.Segment = exports.MediaPlaylist = exports.MasterPlaylist = exports.Playlist = exports.SpliceInfo = exports.DateRange = exports.MediaInitializationSection = exports.Key = exports.SessionData = exports.Variant = exports.Rendition = void 0;
    var utils = __importStar(require_utils());
    var Rendition = class {
      constructor({
        type,
        // required
        uri,
        // required if type='SUBTITLES'
        groupId,
        // required
        language,
        assocLanguage,
        name,
        // required
        isDefault,
        autoselect,
        forced,
        instreamId,
        // required if type=CLOSED-CAPTIONS
        characteristics,
        channels
      }) {
        utils.PARAMCHECK(type, groupId, name);
        utils.CONDITIONALASSERT([type === "SUBTITLES", uri], [type === "CLOSED-CAPTIONS", instreamId], [type === "CLOSED-CAPTIONS", !uri], [forced, type === "SUBTITLES"]);
        this.type = type;
        this.uri = uri;
        this.groupId = groupId;
        this.language = language;
        this.assocLanguage = assocLanguage;
        this.name = name;
        this.isDefault = isDefault;
        this.autoselect = autoselect;
        this.forced = forced;
        this.instreamId = instreamId;
        this.characteristics = characteristics;
        this.channels = channels;
      }
    };
    exports.Rendition = Rendition;
    var Variant = class {
      constructor({
        uri,
        // required
        isIFrameOnly = false,
        bandwidth,
        // required
        averageBandwidth,
        score,
        codecs,
        // required?
        resolution,
        frameRate,
        hdcpLevel,
        allowedCpc,
        videoRange,
        stableVariantId,
        programId,
        audio = [],
        video = [],
        subtitles = [],
        closedCaptions = [],
        currentRenditions = { audio: 0, video: 0, subtitles: 0, closedCaptions: 0 }
      }) {
        utils.PARAMCHECK(uri, bandwidth);
        this.uri = uri;
        this.isIFrameOnly = isIFrameOnly;
        this.bandwidth = bandwidth;
        this.averageBandwidth = averageBandwidth;
        this.score = score;
        this.codecs = codecs;
        this.resolution = resolution;
        this.frameRate = frameRate;
        this.hdcpLevel = hdcpLevel;
        this.allowedCpc = allowedCpc;
        this.videoRange = videoRange;
        this.stableVariantId = stableVariantId;
        this.programId = programId;
        this.audio = audio;
        this.video = video;
        this.subtitles = subtitles;
        this.closedCaptions = closedCaptions;
        this.currentRenditions = currentRenditions;
      }
    };
    exports.Variant = Variant;
    var SessionData = class {
      constructor({
        id,
        // required
        value,
        uri,
        language
      }) {
        utils.PARAMCHECK(id, value || uri);
        utils.ASSERT("SessionData cannot have both value and uri, shoud be either.", !(value && uri));
        this.id = id;
        this.value = value;
        this.uri = uri;
        this.language = language;
      }
    };
    exports.SessionData = SessionData;
    var Key = class {
      constructor({
        method,
        // required
        uri,
        // required unless method=NONE
        iv,
        format,
        formatVersion
      }) {
        utils.PARAMCHECK(method);
        utils.CONDITIONALPARAMCHECK([method !== "NONE", uri]);
        utils.CONDITIONALASSERT([method === "NONE", !(uri || iv || format || formatVersion)]);
        this.method = method;
        this.uri = uri;
        this.iv = iv;
        this.format = format;
        this.formatVersion = formatVersion;
      }
    };
    exports.Key = Key;
    var MediaInitializationSection = class {
      constructor({
        hint = false,
        uri,
        // required
        mimeType,
        byterange
      }) {
        utils.PARAMCHECK(uri);
        this.hint = hint;
        this.uri = uri;
        this.mimeType = mimeType;
        this.byterange = byterange;
      }
    };
    exports.MediaInitializationSection = MediaInitializationSection;
    var DateRange = class {
      constructor({
        id,
        // required
        classId,
        // required if endOnNext is true
        start,
        end,
        duration,
        plannedDuration,
        endOnNext,
        attributes = {}
      }) {
        utils.PARAMCHECK(id);
        utils.CONDITIONALPARAMCHECK([endOnNext === true, classId]);
        utils.CONDITIONALASSERT([end, start], [end, start <= end], [duration, duration >= 0], [plannedDuration, plannedDuration >= 0]);
        this.id = id;
        this.classId = classId;
        this.start = start;
        this.end = end;
        this.duration = duration;
        this.plannedDuration = plannedDuration;
        this.endOnNext = endOnNext;
        this.attributes = attributes;
      }
    };
    exports.DateRange = DateRange;
    var SpliceInfo = class {
      constructor({
        type,
        // required
        duration,
        // required if the type is 'OUT'
        tagName,
        // required if the type is 'RAW'
        value
      }) {
        utils.PARAMCHECK(type);
        utils.CONDITIONALPARAMCHECK([type === "OUT", duration]);
        utils.CONDITIONALPARAMCHECK([type === "RAW", tagName]);
        this.type = type;
        this.duration = duration;
        this.tagName = tagName;
        this.value = value;
      }
    };
    exports.SpliceInfo = SpliceInfo;
    var Data = class {
      constructor(type) {
        utils.PARAMCHECK(type);
        this.type = type;
      }
    };
    var Playlist = class extends Data {
      constructor({
        isMasterPlaylist,
        // required
        uri,
        version,
        independentSegments = false,
        start,
        source
      }) {
        super("playlist");
        utils.PARAMCHECK(isMasterPlaylist);
        this.isMasterPlaylist = isMasterPlaylist;
        this.uri = uri;
        this.version = version;
        this.independentSegments = independentSegments;
        this.start = start;
        this.source = source;
      }
    };
    exports.Playlist = Playlist;
    var MasterPlaylist = class extends Playlist {
      constructor(params = {}) {
        super({ ...params, isMasterPlaylist: true });
        const { variants = [], currentVariant, sessionDataList = [], sessionKeyList = [] } = params;
        this.variants = variants;
        this.currentVariant = currentVariant;
        this.sessionDataList = sessionDataList;
        this.sessionKeyList = sessionKeyList;
      }
    };
    exports.MasterPlaylist = MasterPlaylist;
    var MediaPlaylist = class extends Playlist {
      constructor(params = {}) {
        super({ ...params, isMasterPlaylist: false });
        const { targetDuration, mediaSequenceBase = 0, discontinuitySequenceBase = 0, endlist = false, playlistType, isIFrame, segments = [], prefetchSegments = [], lowLatencyCompatibility, partTargetDuration, renditionReports = [], skip = 0, hash } = params;
        this.targetDuration = targetDuration;
        this.mediaSequenceBase = mediaSequenceBase;
        this.discontinuitySequenceBase = discontinuitySequenceBase;
        this.endlist = endlist;
        this.playlistType = playlistType;
        this.isIFrame = isIFrame;
        this.segments = segments;
        this.prefetchSegments = prefetchSegments;
        this.lowLatencyCompatibility = lowLatencyCompatibility;
        this.partTargetDuration = partTargetDuration;
        this.renditionReports = renditionReports;
        this.skip = skip;
        this.hash = hash;
      }
    };
    exports.MediaPlaylist = MediaPlaylist;
    var Segment = class extends Data {
      constructor({ uri, mimeType, data, duration, title, byterange, discontinuity, mediaSequenceNumber = 0, discontinuitySequence = 0, key, map, programDateTime, dateRange, markers = [], parts = [] }) {
        super("segment");
        this.uri = uri;
        this.mimeType = mimeType;
        this.data = data;
        this.duration = duration;
        this.title = title;
        this.byterange = byterange;
        this.discontinuity = discontinuity;
        this.mediaSequenceNumber = mediaSequenceNumber;
        this.discontinuitySequence = discontinuitySequence;
        this.key = key;
        this.map = map;
        this.programDateTime = programDateTime;
        this.dateRange = dateRange;
        this.markers = markers;
        this.parts = parts;
      }
    };
    exports.Segment = Segment;
    var PartialSegment = class extends Data {
      constructor({
        hint = false,
        uri,
        // required
        duration,
        independent,
        byterange,
        gap
      }) {
        super("part");
        utils.PARAMCHECK(uri);
        this.hint = hint;
        this.uri = uri;
        this.duration = duration;
        this.independent = independent;
        this.duration = duration;
        this.byterange = byterange;
        this.gap = gap;
      }
    };
    exports.PartialSegment = PartialSegment;
    var PrefetchSegment = class extends Data {
      constructor({
        uri,
        // required
        discontinuity,
        mediaSequenceNumber = 0,
        discontinuitySequence = 0,
        key
      }) {
        super("prefetch");
        utils.PARAMCHECK(uri);
        this.uri = uri;
        this.discontinuity = discontinuity;
        this.mediaSequenceNumber = mediaSequenceNumber;
        this.discontinuitySequence = discontinuitySequence;
        this.key = key;
      }
    };
    exports.PrefetchSegment = PrefetchSegment;
    var RenditionReport = class {
      constructor({
        uri,
        // required
        lastMSN,
        lastPart
      }) {
        utils.PARAMCHECK(uri);
        this.uri = uri;
        this.lastMSN = lastMSN;
        this.lastPart = lastPart;
      }
    };
    exports.RenditionReport = RenditionReport;
  }
});
var require_parse = __commonJS({
  "node_modules/hls-parser/parse.js"(exports) {
    "use strict";
    var __createBinding = exports && exports.__createBinding || (Object.create ? (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      var desc = Object.getOwnPropertyDescriptor(m, k);
      if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
        desc = { enumerable: true, get: function() {
          return m[k];
        } };
      }
      Object.defineProperty(o, k2, desc);
    }) : (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      o[k2] = m[k];
    }));
    var __setModuleDefault = exports && exports.__setModuleDefault || (Object.create ? (function(o, v) {
      Object.defineProperty(o, "default", { enumerable: true, value: v });
    }) : function(o, v) {
      o["default"] = v;
    });
    var __importStar = exports && exports.__importStar || function(mod) {
      if (mod && mod.__esModule) return mod;
      var result = {};
      if (mod != null) {
        for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
      }
      __setModuleDefault(result, mod);
      return result;
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    var utils = __importStar(require_utils());
    var types_1 = require_types();
    function unquote(str) {
      return utils.trim(str, '"');
    }
    function getTagCategory(tagName) {
      switch (tagName) {
        case "EXTM3U":
        case "EXT-X-VERSION":
          return "Basic";
        case "EXTINF":
        case "EXT-X-BYTERANGE":
        case "EXT-X-DISCONTINUITY":
        case "EXT-X-PREFETCH-DISCONTINUITY":
        case "EXT-X-KEY":
        case "EXT-X-MAP":
        case "EXT-X-PROGRAM-DATE-TIME":
        case "EXT-X-DATERANGE":
        case "EXT-X-CUE-OUT":
        case "EXT-X-CUE-IN":
        case "EXT-X-CUE-OUT-CONT":
        case "EXT-X-CUE":
        case "EXT-OATCLS-SCTE35":
        case "EXT-X-ASSET":
        case "EXT-X-SCTE35":
        case "EXT-X-PART":
        case "EXT-X-PRELOAD-HINT":
          return "Segment";
        case "EXT-X-TARGETDURATION":
        case "EXT-X-MEDIA-SEQUENCE":
        case "EXT-X-DISCONTINUITY-SEQUENCE":
        case "EXT-X-ENDLIST":
        case "EXT-X-PLAYLIST-TYPE":
        case "EXT-X-I-FRAMES-ONLY":
        case "EXT-X-SERVER-CONTROL":
        case "EXT-X-PART-INF":
        case "EXT-X-PREFETCH":
        case "EXT-X-RENDITION-REPORT":
        case "EXT-X-SKIP":
          return "MediaPlaylist";
        case "EXT-X-MEDIA":
        case "EXT-X-STREAM-INF":
        case "EXT-X-I-FRAME-STREAM-INF":
        case "EXT-X-SESSION-DATA":
        case "EXT-X-SESSION-KEY":
          return "MasterPlaylist";
        case "EXT-X-INDEPENDENT-SEGMENTS":
        case "EXT-X-START":
          return "MediaorMasterPlaylist";
        default:
          return "Unknown";
      }
    }
    function parseEXTINF(param) {
      const pair = utils.splitAt(param, ",");
      return { duration: utils.toNumber(pair[0]), title: decodeURIComponent(escape(pair[1])) };
    }
    function parseBYTERANGE(param) {
      const pair = utils.splitAt(param, "@");
      return { length: utils.toNumber(pair[0]), offset: pair[1] ? utils.toNumber(pair[1]) : -1 };
    }
    function parseResolution(str) {
      const pair = utils.splitAt(str, "x");
      return { width: utils.toNumber(pair[0]), height: utils.toNumber(pair[1]) };
    }
    function parseAllowedCpc(str) {
      const message = "ALLOWED-CPC: Each entry must consit of KEYFORMAT and Content Protection Configuration";
      const list = str.split(",");
      if (list.length === 0) {
        utils.INVALIDPLAYLIST(message);
      }
      const allowedCpcList = [];
      for (const item of list) {
        const [format, cpcText] = utils.splitAt(item, ":");
        if (!format || !cpcText) {
          utils.INVALIDPLAYLIST(message);
          continue;
        }
        allowedCpcList.push({ format, cpcList: cpcText.split("/") });
      }
      return allowedCpcList;
    }
    function parseIV(str) {
      const iv = utils.hexToByteSequence(str);
      if (iv.length !== 16) {
        utils.INVALIDPLAYLIST("IV must be a 128-bit unsigned integer");
      }
      return iv;
    }
    function parseUserAttribute(str) {
      if (str.startsWith('"')) {
        return unquote(str);
      }
      if (str.startsWith("0x") || str.startsWith("0X")) {
        return utils.hexToByteSequence(str);
      }
      return utils.toNumber(str);
    }
    function setCompatibleVersionOfKey(params, attributes) {
      if (attributes["IV"] && params.compatibleVersion < 2) {
        params.compatibleVersion = 2;
      }
      if ((attributes["KEYFORMAT"] || attributes["KEYFORMATVERSIONS"]) && params.compatibleVersion < 5) {
        params.compatibleVersion = 5;
      }
    }
    function parseAttributeList(param) {
      const attributes = {};
      for (const item of utils.splitByCommaWithPreservingQuotes(param)) {
        const [key, value] = utils.splitAt(item, "=");
        const val = unquote(value);
        switch (key) {
          case "URI":
            attributes[key] = val;
            break;
          case "START-DATE":
          case "END-DATE":
            attributes[key] = new Date(val);
            break;
          case "IV":
            attributes[key] = parseIV(val);
            break;
          case "BYTERANGE":
            attributes[key] = parseBYTERANGE(val);
            break;
          case "RESOLUTION":
            attributes[key] = parseResolution(val);
            break;
          case "ALLOWED-CPC":
            attributes[key] = parseAllowedCpc(val);
            break;
          case "END-ON-NEXT":
          case "DEFAULT":
          case "AUTOSELECT":
          case "FORCED":
          case "PRECISE":
          case "CAN-BLOCK-RELOAD":
          case "INDEPENDENT":
          case "GAP":
            attributes[key] = val === "YES";
            break;
          case "DURATION":
          case "PLANNED-DURATION":
          case "BANDWIDTH":
          case "AVERAGE-BANDWIDTH":
          case "FRAME-RATE":
          case "TIME-OFFSET":
          case "CAN-SKIP-UNTIL":
          case "HOLD-BACK":
          case "PART-HOLD-BACK":
          case "PART-TARGET":
          case "BYTERANGE-START":
          case "BYTERANGE-LENGTH":
          case "LAST-MSN":
          case "LAST-PART":
          case "SKIPPED-SEGMENTS":
          case "SCORE":
          case "PROGRAM-ID":
            attributes[key] = utils.toNumber(val);
            break;
          default:
            if (key.startsWith("SCTE35-")) {
              attributes[key] = utils.hexToByteSequence(val);
            } else if (key.startsWith("X-")) {
              attributes[key] = parseUserAttribute(value);
            } else {
              if (key === "VIDEO-RANGE" && val !== "SDR" && val !== "HLG" && val !== "PQ") {
                utils.INVALIDPLAYLIST(`VIDEO-RANGE: unknown value "${val}"`);
              }
              attributes[key] = val;
            }
        }
      }
      return attributes;
    }
    function parseTagParam(name, param) {
      switch (name) {
        case "EXTM3U":
        case "EXT-X-DISCONTINUITY":
        case "EXT-X-ENDLIST":
        case "EXT-X-I-FRAMES-ONLY":
        case "EXT-X-INDEPENDENT-SEGMENTS":
        case "EXT-X-CUE-IN":
          return [null, null];
        case "EXT-X-VERSION":
        case "EXT-X-TARGETDURATION":
        case "EXT-X-MEDIA-SEQUENCE":
        case "EXT-X-DISCONTINUITY-SEQUENCE":
          return [utils.toNumber(param), null];
        case "EXT-X-CUE-OUT":
          if (!Number.isNaN(Number(param))) {
            return [utils.toNumber(param), null];
          }
          return [null, parseAttributeList(param)];
        case "EXT-X-KEY":
        case "EXT-X-MAP":
        case "EXT-X-DATERANGE":
        case "EXT-X-MEDIA":
        case "EXT-X-STREAM-INF":
        case "EXT-X-I-FRAME-STREAM-INF":
        case "EXT-X-SESSION-DATA":
        case "EXT-X-SESSION-KEY":
        case "EXT-X-START":
        case "EXT-X-SERVER-CONTROL":
        case "EXT-X-PART-INF":
        case "EXT-X-PART":
        case "EXT-X-PRELOAD-HINT":
        case "EXT-X-RENDITION-REPORT":
        case "EXT-X-SKIP":
          return [null, parseAttributeList(param)];
        case "EXTINF":
          return [parseEXTINF(param), null];
        case "EXT-X-BYTERANGE":
          return [parseBYTERANGE(param), null];
        case "EXT-X-PROGRAM-DATE-TIME":
          return [new Date(param), null];
        case "EXT-X-PLAYLIST-TYPE":
          return [param, null];
        // <EVENT|VOD>
        default:
          return [param, null];
      }
    }
    function MIXEDTAGS() {
      utils.INVALIDPLAYLIST(`The file contains both media and master playlist tags.`);
    }
    function splitTag(line) {
      const index = line.indexOf(":");
      if (index === -1) {
        return [line.slice(1).trim(), null];
      }
      return [line.slice(1, index).trim(), line.slice(index + 1).trim()];
    }
    function parseRendition({ attributes }) {
      const rendition = new types_1.Rendition({
        type: attributes["TYPE"],
        uri: attributes["URI"],
        groupId: attributes["GROUP-ID"],
        language: attributes["LANGUAGE"],
        assocLanguage: attributes["ASSOC-LANGUAGE"],
        name: attributes["NAME"],
        isDefault: attributes["DEFAULT"],
        autoselect: attributes["AUTOSELECT"],
        forced: attributes["FORCED"],
        instreamId: attributes["INSTREAM-ID"],
        characteristics: attributes["CHARACTERISTICS"],
        channels: attributes["CHANNELS"]
      });
      return rendition;
    }
    function checkRedundantRendition(renditions, rendition) {
      let defaultFound = false;
      for (const item of renditions) {
        if (item.name === rendition.name) {
          return "All EXT-X-MEDIA tags in the same Group MUST have different NAME attributes.";
        }
        if (item.isDefault) {
          defaultFound = true;
        }
      }
      if (defaultFound && rendition.isDefault) {
        return "EXT-X-MEDIA A Group MUST NOT have more than one member with a DEFAULT attribute of YES.";
      }
      return "";
    }
    function addRendition(variant, line, type) {
      const rendition = parseRendition(line);
      const renditions = variant[utils.camelify(type)];
      const errorMessage = checkRedundantRendition(renditions, rendition);
      if (errorMessage) {
        utils.INVALIDPLAYLIST(errorMessage);
      }
      renditions.push(rendition);
      if (rendition.isDefault) {
        variant.currentRenditions[utils.camelify(type)] = renditions.length - 1;
      }
    }
    function matchTypes(attrs, variant, params) {
      for (const type of ["AUDIO", "VIDEO", "SUBTITLES", "CLOSED-CAPTIONS"]) {
        if (type === "CLOSED-CAPTIONS" && attrs[type] === "NONE") {
          params.isClosedCaptionsNone = true;
          variant.closedCaptions = [];
        } else if (attrs[type] && !variant[utils.camelify(type)].some((item) => item.groupId === attrs[type])) {
          utils.INVALIDPLAYLIST(`${type} attribute MUST match the value of the GROUP-ID attribute of an EXT-X-MEDIA tag whose TYPE attribute is ${type}.`);
        }
      }
    }
    function parseVariant(lines, variantAttrs, uri, iFrameOnly, params) {
      const variant = new types_1.Variant({
        uri,
        bandwidth: variantAttrs["BANDWIDTH"],
        averageBandwidth: variantAttrs["AVERAGE-BANDWIDTH"],
        score: variantAttrs["SCORE"],
        codecs: variantAttrs["CODECS"],
        resolution: variantAttrs["RESOLUTION"],
        frameRate: variantAttrs["FRAME-RATE"],
        hdcpLevel: variantAttrs["HDCP-LEVEL"],
        allowedCpc: variantAttrs["ALLOWED-CPC"],
        videoRange: variantAttrs["VIDEO-RANGE"],
        stableVariantId: variantAttrs["STABLE-VARIANT-ID"],
        programId: variantAttrs["PROGRAM-ID"]
      });
      for (const line of lines) {
        if (line.name === "EXT-X-MEDIA") {
          const renditionAttrs = line.attributes;
          const renditionType = renditionAttrs["TYPE"];
          if (!renditionType || !renditionAttrs["GROUP-ID"]) {
            utils.INVALIDPLAYLIST("EXT-X-MEDIA TYPE attribute is REQUIRED.");
          }
          if (variantAttrs[renditionType] === renditionAttrs["GROUP-ID"]) {
            addRendition(variant, line, renditionType);
            if (renditionType === "CLOSED-CAPTIONS") {
              for (const { instreamId } of variant.closedCaptions) {
                if (instreamId && instreamId.startsWith("SERVICE") && params.compatibleVersion < 7) {
                  params.compatibleVersion = 7;
                  break;
                }
              }
            }
          }
        }
      }
      matchTypes(variantAttrs, variant, params);
      variant.isIFrameOnly = iFrameOnly;
      return variant;
    }
    function sameKey(key1, key2) {
      if (key1.method !== key2.method) {
        return false;
      }
      if (key1.uri !== key2.uri) {
        return false;
      }
      if (key1.iv) {
        if (!key2.iv) {
          return false;
        }
        if (key1.iv.length !== key2.iv.length) {
          return false;
        }
        for (let i = 0; i < key1.iv.length; i++) {
          if (key1.iv[i] !== key2.iv[i]) {
            return false;
          }
        }
      } else if (key2.iv) {
        return false;
      }
      if (key1.format !== key2.format) {
        return false;
      }
      if (key1.formatVersion !== key2.formatVersion) {
        return false;
      }
      return true;
    }
    function parseMasterPlaylist(lines, params) {
      const playlist = new types_1.MasterPlaylist();
      let variantIsScored = false;
      for (const [index, { name, value, attributes }] of lines.entries()) {
        if (name === "EXT-X-VERSION") {
          playlist.version = value;
        } else if (name === "EXT-X-STREAM-INF") {
          const uri = lines[index + 1];
          if (typeof uri !== "string" || uri.startsWith("#EXT")) {
            utils.INVALIDPLAYLIST("EXT-X-STREAM-INF must be followed by a URI line");
          }
          const variant = parseVariant(lines, attributes, uri, false, params);
          if (variant) {
            if (typeof variant.score === "number") {
              variantIsScored = true;
              if (variant.score < 0) {
                utils.INVALIDPLAYLIST("SCORE attribute on EXT-X-STREAM-INF must be positive decimal-floating-point number.");
              }
            }
            playlist.variants.push(variant);
          }
        } else if (name === "EXT-X-I-FRAME-STREAM-INF") {
          const variant = parseVariant(lines, attributes, attributes.URI, true, params);
          if (variant) {
            playlist.variants.push(variant);
          }
        } else if (name === "EXT-X-SESSION-DATA") {
          const sessionData = new types_1.SessionData({
            id: attributes["DATA-ID"],
            value: attributes["VALUE"],
            uri: attributes["URI"],
            language: attributes["LANGUAGE"]
          });
          if (playlist.sessionDataList.some((item) => item.id === sessionData.id && item.language === sessionData.language)) {
            utils.INVALIDPLAYLIST("A Playlist MUST NOT contain more than one EXT-X-SESSION-DATA tag with the same DATA-ID attribute and the same LANGUAGE attribute.");
          }
          playlist.sessionDataList.push(sessionData);
        } else if (name === "EXT-X-SESSION-KEY") {
          if (attributes["METHOD"] === "NONE") {
            utils.INVALIDPLAYLIST("EXT-X-SESSION-KEY: The value of the METHOD attribute MUST NOT be NONE");
          }
          const sessionKey = new types_1.Key({
            method: attributes["METHOD"],
            uri: attributes["URI"],
            iv: attributes["IV"],
            format: attributes["KEYFORMAT"],
            formatVersion: attributes["KEYFORMATVERSIONS"]
          });
          if (playlist.sessionKeyList.some((item) => sameKey(item, sessionKey))) {
            utils.INVALIDPLAYLIST("A Master Playlist MUST NOT contain more than one EXT-X-SESSION-KEY tag with the same METHOD, URI, IV, KEYFORMAT, and KEYFORMATVERSIONS attribute values.");
          }
          setCompatibleVersionOfKey(params, attributes);
          playlist.sessionKeyList.push(sessionKey);
        } else if (name === "EXT-X-INDEPENDENT-SEGMENTS") {
          if (playlist.independentSegments) {
            utils.INVALIDPLAYLIST("EXT-X-INDEPENDENT-SEGMENTS tag MUST NOT appear more than once in a Playlist");
          }
          playlist.independentSegments = true;
        } else if (name === "EXT-X-START") {
          if (playlist.start) {
            utils.INVALIDPLAYLIST("EXT-X-START tag MUST NOT appear more than once in a Playlist");
          }
          if (typeof attributes["TIME-OFFSET"] !== "number") {
            utils.INVALIDPLAYLIST("EXT-X-START: TIME-OFFSET attribute is REQUIRED");
          }
          playlist.start = { offset: attributes["TIME-OFFSET"], precise: attributes["PRECISE"] || false };
        }
      }
      if (variantIsScored) {
        for (const variant of playlist.variants) {
          if (typeof variant.score !== "number") {
            utils.INVALIDPLAYLIST("If any Variant Stream contains the SCORE attribute, then all Variant Streams in the Master Playlist SHOULD have a SCORE attribute");
          }
        }
      }
      if (params.isClosedCaptionsNone) {
        for (const variant of playlist.variants) {
          if (variant.closedCaptions.length > 0) {
            utils.INVALIDPLAYLIST("If there is a variant with CLOSED-CAPTIONS attribute of NONE, all EXT-X-STREAM-INF tags MUST have this attribute with a value of NONE");
          }
        }
      }
      return playlist;
    }
    function parseSegment(lines, uri, start, end, mediaSequenceNumber, discontinuitySequence, params) {
      const segment = new types_1.Segment({ uri, mediaSequenceNumber, discontinuitySequence });
      let mapHint = false;
      let partHint = false;
      for (let i = start; i <= end; i++) {
        const { name, value, attributes } = lines[i];
        if (name === "EXTINF") {
          if (!Number.isInteger(value.duration) && params.compatibleVersion < 3) {
            params.compatibleVersion = 3;
          }
          if (Math.round(value.duration) > params.targetDuration) {
            utils.INVALIDPLAYLIST("EXTINF duration, when rounded to the nearest integer, MUST be less than or equal to the target duration");
          }
          segment.duration = value.duration;
          segment.title = value.title;
        } else if (name === "EXT-X-BYTERANGE") {
          if (params.compatibleVersion < 4) {
            params.compatibleVersion = 4;
          }
          segment.byterange = value;
        } else if (name === "EXT-X-DISCONTINUITY") {
          if (segment.parts.length > 0) {
            utils.INVALIDPLAYLIST("EXT-X-DISCONTINUITY must appear before the first EXT-X-PART tag of the Parent Segment.");
          }
          segment.discontinuity = true;
        } else if (name === "EXT-X-KEY") {
          if (segment.parts.length > 0) {
            utils.INVALIDPLAYLIST("EXT-X-KEY must appear before the first EXT-X-PART tag of the Parent Segment.");
          }
          setCompatibleVersionOfKey(params, attributes);
          segment.key = new types_1.Key({
            method: attributes["METHOD"],
            uri: attributes["URI"],
            iv: attributes["IV"],
            format: attributes["KEYFORMAT"],
            formatVersion: attributes["KEYFORMATVERSIONS"]
          });
        } else if (name === "EXT-X-MAP") {
          if (segment.parts.length > 0) {
            utils.INVALIDPLAYLIST("EXT-X-MAP must appear before the first EXT-X-PART tag of the Parent Segment.");
          }
          if (params.compatibleVersion < 5) {
            params.compatibleVersion = 5;
          }
          params.hasMap = true;
          segment.map = new types_1.MediaInitializationSection({
            uri: attributes["URI"],
            byterange: attributes["BYTERANGE"]
          });
        } else if (name === "EXT-X-PROGRAM-DATE-TIME") {
          segment.programDateTime = value;
        } else if (name === "EXT-X-DATERANGE") {
          const attrs = {};
          for (const key of Object.keys(attributes)) {
            if (key.startsWith("SCTE35-") || key.startsWith("X-")) {
              attrs[key] = attributes[key];
            }
          }
          segment.dateRange = new types_1.DateRange({
            id: attributes["ID"],
            classId: attributes["CLASS"],
            start: attributes["START-DATE"],
            end: attributes["END-DATE"],
            duration: attributes["DURATION"],
            plannedDuration: attributes["PLANNED-DURATION"],
            endOnNext: attributes["END-ON-NEXT"],
            attributes: attrs
          });
        } else if (name === "EXT-X-CUE-OUT") {
          segment.markers.push(new types_1.SpliceInfo({
            type: "OUT",
            duration: attributes && attributes.DURATION || value
          }));
        } else if (name === "EXT-X-CUE-IN") {
          segment.markers.push(new types_1.SpliceInfo({
            type: "IN"
          }));
        } else if (name === "EXT-X-CUE-OUT-CONT" || name === "EXT-X-CUE" || name === "EXT-OATCLS-SCTE35" || name === "EXT-X-ASSET" || name === "EXT-X-SCTE35") {
          segment.markers.push(new types_1.SpliceInfo({
            type: "RAW",
            tagName: name,
            value
          }));
        } else if (name === "EXT-X-PRELOAD-HINT" && !attributes["TYPE"]) {
          utils.INVALIDPLAYLIST("EXT-X-PRELOAD-HINT: TYPE attribute is mandatory");
        } else if (name === "EXT-X-PRELOAD-HINT" && attributes["TYPE"] === "PART" && partHint) {
          utils.INVALIDPLAYLIST("Servers should not add more than one EXT-X-PRELOAD-HINT tag with the same TYPE attribute to a Playlist.");
        } else if ((name === "EXT-X-PART" || name === "EXT-X-PRELOAD-HINT") && !attributes["URI"]) {
          utils.INVALIDPLAYLIST("EXT-X-PART / EXT-X-PRELOAD-HINT: URI attribute is mandatory");
        } else if (name === "EXT-X-PRELOAD-HINT" && attributes["TYPE"] === "MAP") {
          if (mapHint) {
            utils.INVALIDPLAYLIST("Servers should not add more than one EXT-X-PRELOAD-HINT tag with the same TYPE attribute to a Playlist.");
          }
          mapHint = true;
          params.hasMap = true;
          segment.map = new types_1.MediaInitializationSection({
            hint: true,
            uri: attributes["URI"],
            byterange: { length: attributes["BYTERANGE-LENGTH"], offset: attributes["BYTERANGE-START"] || 0 }
          });
        } else if (name === "EXT-X-PART" || name === "EXT-X-PRELOAD-HINT" && attributes["TYPE"] === "PART") {
          if (name === "EXT-X-PART" && !attributes["DURATION"]) {
            utils.INVALIDPLAYLIST("EXT-X-PART: DURATION attribute is mandatory");
          }
          if (name === "EXT-X-PRELOAD-HINT") {
            partHint = true;
          }
          const partialSegment = new types_1.PartialSegment({
            hint: name === "EXT-X-PRELOAD-HINT",
            uri: attributes["URI"],
            byterange: name === "EXT-X-PART" ? attributes["BYTERANGE"] : { length: attributes["BYTERANGE-LENGTH"], offset: attributes["BYTERANGE-START"] || 0 },
            duration: attributes["DURATION"],
            independent: attributes["INDEPENDENT"],
            gap: attributes["GAP"]
          });
          segment.parts.push(partialSegment);
        }
      }
      return segment;
    }
    function parsePrefetchSegment(lines, uri, start, end, mediaSequenceNumber, discontinuitySequence, params) {
      const segment = new types_1.PrefetchSegment({ uri, mediaSequenceNumber, discontinuitySequence });
      for (let i = start; i <= end; i++) {
        const { name, attributes } = lines[i];
        if (name === "EXTINF") {
          utils.INVALIDPLAYLIST("A prefetch segment must not be advertised with an EXTINF tag.");
        } else if (name === "EXT-X-DISCONTINUITY") {
          utils.INVALIDPLAYLIST("A prefetch segment must not be advertised with an EXT-X-DISCONTINUITY tag.");
        } else if (name === "EXT-X-PREFETCH-DISCONTINUITY") {
          segment.discontinuity = true;
        } else if (name === "EXT-X-KEY") {
          setCompatibleVersionOfKey(params, attributes);
          segment.key = new types_1.Key({
            method: attributes["METHOD"],
            uri: attributes["URI"],
            iv: attributes["IV"],
            format: attributes["KEYFORMAT"],
            formatVersion: attributes["KEYFORMATVERSIONS"]
          });
        } else if (name === "EXT-X-MAP") {
          utils.INVALIDPLAYLIST("Prefetch segments must not be advertised with an EXT-X-MAP tag.");
        }
      }
      return segment;
    }
    function parseMediaPlaylist(lines, params) {
      const playlist = new types_1.MediaPlaylist();
      let segmentStart = -1;
      let mediaSequence = 0;
      let discontinuityFound = false;
      let prefetchFound = false;
      let discontinuitySequence = 0;
      let currentKey = null;
      let currentMap = null;
      let containsParts = false;
      for (const [index, line] of lines.entries()) {
        const { name, value, attributes, category: category2 } = line;
        if (category2 === "Segment") {
          if (segmentStart === -1) {
            segmentStart = index;
          }
          if (name === "EXT-X-DISCONTINUITY") {
            discontinuityFound = true;
          }
          continue;
        }
        if (name === "EXT-X-VERSION") {
          if (playlist.version === void 0) {
            playlist.version = value;
          } else {
            utils.INVALIDPLAYLIST("A Playlist file MUST NOT contain more than one EXT-X-VERSION tag.");
          }
        } else if (name === "EXT-X-TARGETDURATION") {
          playlist.targetDuration = params.targetDuration = value;
        } else if (name === "EXT-X-MEDIA-SEQUENCE") {
          if (playlist.segments.length > 0) {
            utils.INVALIDPLAYLIST("The EXT-X-MEDIA-SEQUENCE tag MUST appear before the first Media Segment in the Playlist.");
          }
          playlist.mediaSequenceBase = mediaSequence = value;
        } else if (name === "EXT-X-DISCONTINUITY-SEQUENCE") {
          if (playlist.segments.length > 0) {
            utils.INVALIDPLAYLIST("The EXT-X-DISCONTINUITY-SEQUENCE tag MUST appear before the first Media Segment in the Playlist.");
          }
          if (discontinuityFound) {
            utils.INVALIDPLAYLIST("The EXT-X-DISCONTINUITY-SEQUENCE tag MUST appear before any EXT-X-DISCONTINUITY tag.");
          }
          playlist.discontinuitySequenceBase = discontinuitySequence = value;
        } else if (name === "EXT-X-ENDLIST") {
          playlist.endlist = true;
        } else if (name === "EXT-X-PLAYLIST-TYPE") {
          playlist.playlistType = value;
        } else if (name === "EXT-X-I-FRAMES-ONLY") {
          if (params.compatibleVersion < 4) {
            params.compatibleVersion = 4;
          }
          playlist.isIFrame = true;
        } else if (name === "EXT-X-INDEPENDENT-SEGMENTS") {
          if (playlist.independentSegments) {
            utils.INVALIDPLAYLIST("EXT-X-INDEPENDENT-SEGMENTS tag MUST NOT appear more than once in a Playlist");
          }
          playlist.independentSegments = true;
        } else if (name === "EXT-X-START") {
          if (playlist.start) {
            utils.INVALIDPLAYLIST("EXT-X-START tag MUST NOT appear more than once in a Playlist");
          }
          if (typeof attributes["TIME-OFFSET"] !== "number") {
            utils.INVALIDPLAYLIST("EXT-X-START: TIME-OFFSET attribute is REQUIRED");
          }
          playlist.start = { offset: attributes["TIME-OFFSET"], precise: attributes["PRECISE"] || false };
        } else if (name === "EXT-X-SERVER-CONTROL") {
          if (!attributes["CAN-BLOCK-RELOAD"]) {
            utils.INVALIDPLAYLIST("EXT-X-SERVER-CONTROL: CAN-BLOCK-RELOAD=YES is mandatory for Low-Latency HLS");
          }
          playlist.lowLatencyCompatibility = {
            canBlockReload: attributes["CAN-BLOCK-RELOAD"],
            canSkipUntil: attributes["CAN-SKIP-UNTIL"],
            holdBack: attributes["HOLD-BACK"],
            partHoldBack: attributes["PART-HOLD-BACK"]
          };
        } else if (name === "EXT-X-PART-INF") {
          if (!attributes["PART-TARGET"]) {
            utils.INVALIDPLAYLIST("EXT-X-PART-INF: PART-TARGET attribute is mandatory");
          }
          playlist.partTargetDuration = attributes["PART-TARGET"];
        } else if (name === "EXT-X-RENDITION-REPORT") {
          if (!attributes["URI"]) {
            utils.INVALIDPLAYLIST("EXT-X-RENDITION-REPORT: URI attribute is mandatory");
          }
          if (attributes["URI"].search(/^[a-z]+:/) === 0) {
            utils.INVALIDPLAYLIST("EXT-X-RENDITION-REPORT: URI must be relative to the playlist uri");
          }
          playlist.renditionReports.push(new types_1.RenditionReport({
            uri: attributes["URI"],
            lastMSN: attributes["LAST-MSN"],
            lastPart: attributes["LAST-PART"]
          }));
        } else if (name === "EXT-X-SKIP") {
          if (!attributes["SKIPPED-SEGMENTS"]) {
            utils.INVALIDPLAYLIST("EXT-X-SKIP: SKIPPED-SEGMENTS attribute is mandatory");
          }
          if (params.compatibleVersion < 9) {
            params.compatibleVersion = 9;
          }
          playlist.skip = attributes["SKIPPED-SEGMENTS"];
          mediaSequence += playlist.skip;
        } else if (name === "EXT-X-PREFETCH") {
          const segment = parsePrefetchSegment(lines, value, segmentStart === -1 ? index : segmentStart, index - 1, mediaSequence++, discontinuitySequence, params);
          if (segment) {
            if (segment.discontinuity) {
              segment.discontinuitySequence++;
              discontinuitySequence = segment.discontinuitySequence;
            }
            if (segment.key) {
              currentKey = segment.key;
            } else {
              segment.key = currentKey;
            }
            playlist.prefetchSegments.push(segment);
          }
          prefetchFound = true;
          segmentStart = -1;
        } else if (typeof line === "string") {
          if (segmentStart === -1) {
            utils.INVALIDPLAYLIST("A URI line is not preceded by any segment tags");
          }
          if (!playlist.targetDuration) {
            utils.INVALIDPLAYLIST("The EXT-X-TARGETDURATION tag is REQUIRED");
          }
          if (prefetchFound) {
            utils.INVALIDPLAYLIST("These segments must appear after all complete segments.");
          }
          const segment = parseSegment(lines, line, segmentStart, index - 1, mediaSequence++, discontinuitySequence, params);
          if (segment) {
            [discontinuitySequence, currentKey, currentMap] = addSegment(playlist, segment, discontinuitySequence, currentKey, currentMap);
            if (!containsParts && segment.parts.length > 0) {
              containsParts = true;
            }
          }
          segmentStart = -1;
        }
      }
      if (segmentStart !== -1) {
        const segment = parseSegment(lines, "", segmentStart, lines.length - 1, mediaSequence++, discontinuitySequence, params);
        if (segment) {
          const { parts } = segment;
          if (parts.length > 0 && !playlist.endlist && !parts.at(-1)?.hint) {
            utils.INVALIDPLAYLIST("If the Playlist contains EXT-X-PART tags and does not contain an EXT-X-ENDLIST tag, the Playlist must contain an EXT-X-PRELOAD-HINT tag with a TYPE=PART attribute");
          }
          addSegment(playlist, segment, currentKey, currentMap);
          if (!containsParts && segment.parts.length > 0) {
            containsParts = true;
          }
        }
      }
      checkDateRange(playlist.segments);
      if (playlist.lowLatencyCompatibility) {
        checkLowLatencyCompatibility(playlist, containsParts);
      }
      return playlist;
    }
    function addSegment(playlist, segment, discontinuitySequence, currentKey, currentMap) {
      const { discontinuity, key, map, byterange, uri } = segment;
      if (discontinuity) {
        segment.discontinuitySequence = discontinuitySequence + 1;
      }
      if (!key) {
        segment.key = currentKey;
      }
      if (!map) {
        segment.map = currentMap;
      }
      if (byterange && byterange.offset === -1) {
        const { segments } = playlist;
        if (segments.length > 0) {
          const prevSegment = segments.at(-1);
          if (prevSegment.byterange && prevSegment.uri === uri) {
            byterange.offset = prevSegment.byterange.offset + prevSegment.byterange.length;
          } else {
            utils.INVALIDPLAYLIST("If offset of EXT-X-BYTERANGE is not present, a previous Media Segment MUST be a sub-range of the same media resource");
          }
        } else {
          utils.INVALIDPLAYLIST("If offset of EXT-X-BYTERANGE is not present, a previous Media Segment MUST appear in the Playlist file");
        }
      }
      playlist.segments.push(segment);
      return [segment.discontinuitySequence, segment.key, segment.map];
    }
    function checkDateRange(segments) {
      const earliestDates = new Map();
      const rangeList = new Map();
      let hasDateRange = false;
      let hasProgramDateTime = false;
      for (let i = segments.length - 1; i >= 0; i--) {
        const { programDateTime, dateRange } = segments[i];
        if (programDateTime) {
          hasProgramDateTime = true;
        }
        if (dateRange && dateRange.start) {
          hasDateRange = true;
          if (dateRange.endOnNext && (dateRange.end || dateRange.duration)) {
            utils.INVALIDPLAYLIST("An EXT-X-DATERANGE tag with an END-ON-NEXT=YES attribute MUST NOT contain DURATION or END-DATE attributes.");
          }
          const start = dateRange.start.getTime();
          const duration = dateRange.duration || 0;
          if (dateRange.end && dateRange.duration) {
            if (start + duration * 1e3 !== dateRange.end.getTime()) {
              utils.INVALIDPLAYLIST("END-DATE MUST be equal to the value of the START-DATE attribute plus the value of the DURATION");
            }
          }
          if (dateRange.endOnNext) {
            dateRange.end = earliestDates.get(dateRange.classId);
          }
          earliestDates.set(dateRange.classId, dateRange.start);
          const end = dateRange.end ? dateRange.end.getTime() : dateRange.start.getTime() + (dateRange.duration || 0) * 1e3;
          const range = rangeList.get(dateRange.classId);
          if (range) {
            for (const entry of range) {
              if (entry.start <= start && entry.end > start || entry.start >= start && entry.start < end) {
                utils.INVALIDPLAYLIST("DATERANGE tags with the same CLASS should not overlap");
              }
            }
            range.push({ start, end });
          } else if (dateRange.classId) {
            rangeList.set(dateRange.classId, [{ start, end }]);
          }
        }
      }
      if (hasDateRange && !hasProgramDateTime) {
        utils.INVALIDPLAYLIST("If a Playlist contains an EXT-X-DATERANGE tag, it MUST also contain at least one EXT-X-PROGRAM-DATE-TIME tag.");
      }
    }
    function checkLowLatencyCompatibility({ lowLatencyCompatibility, targetDuration, partTargetDuration, segments, renditionReports }, containsParts) {
      const { canSkipUntil, holdBack, partHoldBack } = lowLatencyCompatibility;
      if (canSkipUntil < targetDuration * 6) {
        utils.INVALIDPLAYLIST("The Skip Boundary must be at least six times the EXT-X-TARGETDURATION.");
      }
      if (holdBack < targetDuration * 3) {
        utils.INVALIDPLAYLIST("HOLD-BACK must be at least three times the EXT-X-TARGETDURATION.");
      }
      if (containsParts) {
        if (partTargetDuration === void 0) {
          utils.INVALIDPLAYLIST("EXT-X-PART-INF is required if a Playlist contains one or more EXT-X-PART tags");
        }
        if (partHoldBack === void 0) {
          utils.INVALIDPLAYLIST("EXT-X-PART: PART-HOLD-BACK attribute is mandatory");
        }
        if (partHoldBack < partTargetDuration) {
          utils.INVALIDPLAYLIST("PART-HOLD-BACK must be at least PART-TARGET");
        }
        for (const [segmentIndex, { parts }] of segments.entries()) {
          if (parts.length > 0 && segmentIndex < segments.length - 3) {
            utils.INVALIDPLAYLIST("Remove EXT-X-PART tags from the Playlist after they are greater than three target durations from the end of the Playlist.");
          }
          for (const [partIndex, { duration }] of parts.entries()) {
            if (duration === void 0) {
              continue;
            }
            if (duration > partTargetDuration) {
              utils.INVALIDPLAYLIST("PART-TARGET is the maximum duration of any Partial Segment");
            }
            if (partIndex < parts.length - 1 && duration < partTargetDuration * 0.85) {
              utils.INVALIDPLAYLIST("All Partial Segments except the last part of a segment must have a duration of at least 85% of PART-TARGET");
            }
          }
        }
      }
      for (const report of renditionReports) {
        const lastSegment = segments.at(-1);
        if (report.lastMSN === null || report.lastMSN === void 0) {
          report.lastMSN = lastSegment.mediaSequenceNumber;
        }
        if ((report.lastPart === null || report.lastPart === void 0) && lastSegment.parts.length > 0) {
          report.lastPart = lastSegment.parts.length - 1;
        }
      }
    }
    function CHECKTAGCATEGORY(category2, params) {
      if (category2 === "Segment" || category2 === "MediaPlaylist") {
        if (params.isMasterPlaylist === void 0) {
          params.isMasterPlaylist = false;
          return;
        }
        if (params.isMasterPlaylist) {
          MIXEDTAGS();
        }
        return;
      }
      if (category2 === "MasterPlaylist") {
        if (params.isMasterPlaylist === void 0) {
          params.isMasterPlaylist = true;
          return;
        }
        if (params.isMasterPlaylist === false) {
          MIXEDTAGS();
        }
      }
    }
    function parseTag(line, params) {
      const [name, param] = splitTag(line);
      const category2 = getTagCategory(name);
      CHECKTAGCATEGORY(category2, params);
      if (category2 === "Unknown") {
        return null;
      }
      if (category2 === "MediaPlaylist" && name !== "EXT-X-RENDITION-REPORT" && name !== "EXT-X-PREFETCH") {
        if (params.hash[name]) {
          utils.INVALIDPLAYLIST("There MUST NOT be more than one Media Playlist tag of each type in any Media Playlist");
        }
        params.hash[name] = true;
      }
      const [value, attributes] = parseTagParam(name, param);
      return { name, category: category2, value, attributes };
    }
    function lexicalParse(text2, params) {
      const lines = [];
      for (const l of text2.split("\n")) {
        const line = Buffer.from(l.trim()).toString();
        if (!line) {
          continue;
        }
        if (line.startsWith("#")) {
          if (line.startsWith("#EXT")) {
            const tag = parseTag(line, params);
            if (tag) {
              lines.push(tag);
            }
          }
          continue;
        }
        lines.push(line);
      }
      if (lines.length === 0 || lines[0].name !== "EXTM3U") {
        utils.INVALIDPLAYLIST("The EXTM3U tag MUST be the first line.");
      }
      return lines;
    }
    function semanticParse(lines, params) {
      let playlist;
      if (params.isMasterPlaylist) {
        playlist = parseMasterPlaylist(lines, params);
      } else {
        playlist = parseMediaPlaylist(lines, params);
        if (!playlist.isIFrame && params.hasMap && params.compatibleVersion < 6) {
          params.compatibleVersion = 6;
        }
      }
      if (params.compatibleVersion > 1) {
        if (!playlist.version || playlist.version < params.compatibleVersion) {
          utils.INVALIDPLAYLIST(`EXT-X-VERSION needs to be ${params.compatibleVersion} or higher.`);
        }
      }
      return playlist;
    }
    function parse2(text2) {
      const params = {
        version: void 0,
        isMasterPlaylist: void 0,
        hasMap: false,
        targetDuration: 0,
        compatibleVersion: 1,
        isClosedCaptionsNone: false,
        hash: {}
      };
      const lines = lexicalParse(text2, params);
      const playlist = semanticParse(lines, params);
      playlist.source = text2;
      return playlist;
    }
    exports.default = parse2;
  }
});
var require_stringify = __commonJS({
  "node_modules/hls-parser/stringify.js"(exports) {
    "use strict";
    var __createBinding = exports && exports.__createBinding || (Object.create ? (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      var desc = Object.getOwnPropertyDescriptor(m, k);
      if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
        desc = { enumerable: true, get: function() {
          return m[k];
        } };
      }
      Object.defineProperty(o, k2, desc);
    }) : (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      o[k2] = m[k];
    }));
    var __setModuleDefault = exports && exports.__setModuleDefault || (Object.create ? (function(o, v) {
      Object.defineProperty(o, "default", { enumerable: true, value: v });
    }) : function(o, v) {
      o["default"] = v;
    });
    var __importStar = exports && exports.__importStar || function(mod) {
      if (mod && mod.__esModule) return mod;
      var result = {};
      if (mod != null) {
        for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
      }
      __setModuleDefault(result, mod);
      return result;
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    var utils = __importStar(require_utils());
    var ALLOW_REDUNDANCY = [
      "#EXTINF",
      "#EXT-X-BYTERANGE",
      "#EXT-X-DISCONTINUITY",
      "#EXT-X-STREAM-INF",
      "#EXT-X-CUE-OUT",
      "#EXT-X-CUE-IN",
      "#EXT-X-KEY",
      "#EXT-X-MAP"
    ];
    var SKIP_IF_REDUNDANT = [
      "#EXT-X-MEDIA"
    ];
    var LineArray = class extends Array {
      constructor(baseUri) {
        super();
        this.baseUri = baseUri;
      }
      push(...elems) {
        for (const elem of elems) {
          if (!elem.startsWith("#")) {
            super.push(elem);
            continue;
          }
          if (ALLOW_REDUNDANCY.some((item) => elem.startsWith(item))) {
            super.push(elem);
            continue;
          }
          if (this.includes(elem)) {
            if (SKIP_IF_REDUNDANT.some((item) => elem.startsWith(item))) {
              continue;
            }
            utils.INVALIDPLAYLIST(`Redundant item (${elem})`);
          }
          super.push(elem);
        }
        return this.length;
      }
    };
    function buildDecimalFloatingNumber(num, fixed) {
      let roundFactor = 1e3;
      if (fixed) {
        roundFactor = 10 ** fixed;
      }
      const rounded = Math.round(num * roundFactor) / roundFactor;
      return fixed ? rounded.toFixed(fixed) : rounded;
    }
    function getNumberOfDecimalPlaces(num) {
      const str = num.toString(10);
      const index = str.indexOf(".");
      if (index === -1) {
        return 0;
      }
      return str.length - index - 1;
    }
    function buildMasterPlaylist(lines, playlist) {
      for (const sessionData of playlist.sessionDataList) {
        lines.push(buildSessionData(sessionData));
      }
      for (const sessionKey of playlist.sessionKeyList) {
        lines.push(buildKey(sessionKey, true));
      }
      for (const variant of playlist.variants) {
        buildVariant(lines, variant);
      }
    }
    function buildSessionData(sessionData) {
      const attrs = [`DATA-ID="${sessionData.id}"`];
      if (sessionData.language) {
        attrs.push(`LANGUAGE="${sessionData.language}"`);
      }
      if (sessionData.value) {
        attrs.push(`VALUE="${sessionData.value}"`);
      } else if (sessionData.uri) {
        attrs.push(`URI="${sessionData.uri}"`);
      }
      return `#EXT-X-SESSION-DATA:${attrs.join(",")}`;
    }
    function buildKey(key, isSessionKey) {
      const name = isSessionKey ? "#EXT-X-SESSION-KEY" : "#EXT-X-KEY";
      const attrs = [`METHOD=${key.method}`];
      if (key.uri) {
        attrs.push(`URI="${key.uri}"`);
      }
      if (key.iv) {
        if (key.iv.length !== 16) {
          utils.INVALIDPLAYLIST("IV must be a 128-bit unsigned integer");
        }
        attrs.push(`IV=${utils.byteSequenceToHex(key.iv)}`);
      }
      if (key.format) {
        attrs.push(`KEYFORMAT="${key.format}"`);
      }
      if (key.formatVersion) {
        attrs.push(`KEYFORMATVERSIONS="${key.formatVersion}"`);
      }
      return `${name}:${attrs.join(",")}`;
    }
    function buildVariant(lines, variant) {
      const name = variant.isIFrameOnly ? "#EXT-X-I-FRAME-STREAM-INF" : "#EXT-X-STREAM-INF";
      const attrs = [`BANDWIDTH=${variant.bandwidth}`];
      if (variant.averageBandwidth) {
        attrs.push(`AVERAGE-BANDWIDTH=${variant.averageBandwidth}`);
      }
      if (variant.isIFrameOnly) {
        attrs.push(`URI="${variant.uri}"`);
      }
      if (variant.codecs) {
        attrs.push(`CODECS="${variant.codecs}"`);
      }
      if (variant.resolution) {
        attrs.push(`RESOLUTION=${variant.resolution.width}x${variant.resolution.height}`);
      }
      if (variant.frameRate) {
        attrs.push(`FRAME-RATE=${buildDecimalFloatingNumber(variant.frameRate, 3)}`);
      }
      if (variant.hdcpLevel) {
        attrs.push(`HDCP-LEVEL=${variant.hdcpLevel}`);
      }
      if (variant.audio.length > 0) {
        attrs.push(`AUDIO="${variant.audio[0].groupId}"`);
        for (const rendition of variant.audio) {
          lines.push(buildRendition(rendition));
        }
      }
      if (variant.video.length > 0) {
        attrs.push(`VIDEO="${variant.video[0].groupId}"`);
        for (const rendition of variant.video) {
          lines.push(buildRendition(rendition));
        }
      }
      if (variant.subtitles.length > 0) {
        attrs.push(`SUBTITLES="${variant.subtitles[0].groupId}"`);
        for (const rendition of variant.subtitles) {
          lines.push(buildRendition(rendition));
        }
      }
      if (utils.getOptions().allowClosedCaptionsNone && variant.closedCaptions.length === 0) {
        attrs.push(`CLOSED-CAPTIONS=NONE`);
      } else if (variant.closedCaptions.length > 0) {
        attrs.push(`CLOSED-CAPTIONS="${variant.closedCaptions[0].groupId}"`);
        for (const rendition of variant.closedCaptions) {
          lines.push(buildRendition(rendition));
        }
      }
      if (variant.score) {
        attrs.push(`SCORE=${variant.score}`);
      }
      if (variant.allowedCpc) {
        const list = [];
        for (const { format, cpcList } of variant.allowedCpc) {
          list.push(`${format}:${cpcList.join("/")}`);
        }
        attrs.push(`ALLOWED-CPC="${list.join(",")}"`);
      }
      if (variant.videoRange) {
        attrs.push(`VIDEO-RANGE=${variant.videoRange}`);
      }
      if (variant.stableVariantId) {
        attrs.push(`STABLE-VARIANT-ID="${variant.stableVariantId}"`);
      }
      if (variant.programId) {
        attrs.push(`PROGRAM-ID=${variant.programId}`);
      }
      lines.push(`${name}:${attrs.join(",")}`);
      if (!variant.isIFrameOnly) {
        lines.push(`${variant.uri}`);
      }
    }
    function buildRendition(rendition) {
      const attrs = [
        `TYPE=${rendition.type}`,
        `GROUP-ID="${rendition.groupId}"`,
        `NAME="${rendition.name}"`
      ];
      if (rendition.isDefault !== void 0) {
        attrs.push(`DEFAULT=${rendition.isDefault ? "YES" : "NO"}`);
      }
      if (rendition.autoselect !== void 0) {
        attrs.push(`AUTOSELECT=${rendition.autoselect ? "YES" : "NO"}`);
      }
      if (rendition.forced !== void 0) {
        attrs.push(`FORCED=${rendition.forced ? "YES" : "NO"}`);
      }
      if (rendition.language) {
        attrs.push(`LANGUAGE="${rendition.language}"`);
      }
      if (rendition.assocLanguage) {
        attrs.push(`ASSOC-LANGUAGE="${rendition.assocLanguage}"`);
      }
      if (rendition.instreamId) {
        attrs.push(`INSTREAM-ID="${rendition.instreamId}"`);
      }
      if (rendition.characteristics) {
        attrs.push(`CHARACTERISTICS="${rendition.characteristics}"`);
      }
      if (rendition.channels) {
        attrs.push(`CHANNELS="${rendition.channels}"`);
      }
      if (rendition.uri) {
        attrs.push(`URI="${rendition.uri}"`);
      }
      return `#EXT-X-MEDIA:${attrs.join(",")}`;
    }
    function buildMediaPlaylist(lines, playlist) {
      let lastKey = "";
      let lastMap = "";
      let unclosedCueIn = false;
      if (playlist.targetDuration) {
        lines.push(`#EXT-X-TARGETDURATION:${playlist.targetDuration}`);
      }
      if (playlist.lowLatencyCompatibility) {
        const { canBlockReload, canSkipUntil, holdBack, partHoldBack } = playlist.lowLatencyCompatibility;
        const params = [];
        params.push(`CAN-BLOCK-RELOAD=${canBlockReload ? "YES" : "NO"}`);
        if (canSkipUntil !== void 0) {
          params.push(`CAN-SKIP-UNTIL=${canSkipUntil}`);
        }
        if (holdBack !== void 0) {
          params.push(`HOLD-BACK=${holdBack}`);
        }
        if (partHoldBack !== void 0) {
          params.push(`PART-HOLD-BACK=${partHoldBack}`);
        }
        lines.push(`#EXT-X-SERVER-CONTROL:${params.join(",")}`);
      }
      if (playlist.partTargetDuration) {
        lines.push(`#EXT-X-PART-INF:PART-TARGET=${playlist.partTargetDuration}`);
      }
      if (playlist.mediaSequenceBase) {
        lines.push(`#EXT-X-MEDIA-SEQUENCE:${playlist.mediaSequenceBase}`);
      }
      if (playlist.discontinuitySequenceBase) {
        lines.push(`#EXT-X-DISCONTINUITY-SEQUENCE:${playlist.discontinuitySequenceBase}`);
      }
      if (playlist.playlistType) {
        lines.push(`#EXT-X-PLAYLIST-TYPE:${playlist.playlistType}`);
      }
      if (playlist.isIFrame) {
        lines.push(`#EXT-X-I-FRAMES-ONLY`);
      }
      if (playlist.skip > 0) {
        lines.push(`#EXT-X-SKIP:SKIPPED-SEGMENTS=${playlist.skip}`);
      }
      for (const segment of playlist.segments) {
        let markerType = "";
        [lastKey, lastMap, markerType] = buildSegment(lines, segment, lastKey, lastMap, playlist.version);
        if (markerType === "OUT") {
          unclosedCueIn = true;
        } else if (markerType === "IN" && unclosedCueIn) {
          unclosedCueIn = false;
        }
      }
      if (playlist.playlistType === "VOD" && unclosedCueIn) {
        lines.push("#EXT-X-CUE-IN");
      }
      if (playlist.prefetchSegments.length > 2) {
        utils.INVALIDPLAYLIST("The server must deliver no more than two prefetch segments");
      }
      for (const segment of playlist.prefetchSegments) {
        if (segment.discontinuity) {
          lines.push(`#EXT-X-PREFETCH-DISCONTINUITY`);
        }
        lines.push(`#EXT-X-PREFETCH:${segment.uri}`);
      }
      if (playlist.endlist) {
        lines.push(`#EXT-X-ENDLIST`);
      }
      for (const report of playlist.renditionReports) {
        const params = [];
        params.push(`URI="${report.uri}"`, `LAST-MSN=${report.lastMSN}`);
        if (report.lastPart !== void 0) {
          params.push(`LAST-PART=${report.lastPart}`);
        }
        lines.push(`#EXT-X-RENDITION-REPORT:${params.join(",")}`);
      }
    }
    function buildSegment(lines, segment, lastKey, lastMap, version = 1) {
      let hint = false;
      let markerType = "";
      if (segment.discontinuity) {
        lines.push(`#EXT-X-DISCONTINUITY`);
      }
      if (segment.key) {
        const line = buildKey(segment.key);
        if (line !== lastKey) {
          lines.push(line);
          lastKey = line;
        }
      }
      if (segment.map) {
        const line = buildMap(segment.map);
        if (line !== lastMap) {
          lines.push(line);
          lastMap = line;
        }
      }
      if (segment.programDateTime) {
        lines.push(`#EXT-X-PROGRAM-DATE-TIME:${utils.formatDate(segment.programDateTime)}`);
      }
      if (segment.dateRange) {
        lines.push(buildDateRange(segment.dateRange));
      }
      if (segment.markers.length > 0) {
        markerType = buildMarkers(lines, segment.markers);
      }
      if (segment.parts.length > 0) {
        hint = buildParts(lines, segment.parts);
      }
      if (hint) {
        return [lastKey, lastMap];
      }
      const duration = version < 3 ? Math.round(segment.duration) : buildDecimalFloatingNumber(segment.duration, getNumberOfDecimalPlaces(segment.duration));
      lines.push(`#EXTINF:${duration},${unescape(encodeURIComponent(segment.title || ""))}`);
      if (segment.byterange) {
        lines.push(`#EXT-X-BYTERANGE:${buildByteRange(segment.byterange)}`);
      }
      Array.prototype.push.call(lines, `${segment.uri}`);
      return [lastKey, lastMap, markerType];
    }
    function buildMap(map) {
      const attrs = [`URI="${map.uri}"`];
      if (map.byterange) {
        attrs.push(`BYTERANGE="${buildByteRange(map.byterange)}"`);
      }
      return `#EXT-X-MAP:${attrs.join(",")}`;
    }
    function buildByteRange({ offset, length }) {
      return `${length}@${offset}`;
    }
    function buildDateRange(dateRange) {
      const attrs = [
        `ID="${dateRange.id}"`
      ];
      if (dateRange.start) {
        attrs.push(`START-DATE="${utils.formatDate(dateRange.start)}"`);
      }
      if (dateRange.end) {
        attrs.push(`END-DATE="${utils.formatDate(dateRange.end)}"`);
      }
      if (dateRange.duration) {
        attrs.push(`DURATION=${dateRange.duration}`);
      }
      if (dateRange.plannedDuration) {
        attrs.push(`PLANNED-DURATION=${dateRange.plannedDuration}`);
      }
      if (dateRange.classId) {
        attrs.push(`CLASS="${dateRange.classId}"`);
      }
      if (dateRange.endOnNext) {
        attrs.push(`END-ON-NEXT=YES`);
      }
      for (const key of Object.keys(dateRange.attributes)) {
        if (key.startsWith("X-")) {
          if (typeof dateRange.attributes[key] === "number") {
            attrs.push(`${key}=${dateRange.attributes[key]}`);
          } else {
            attrs.push(`${key}="${dateRange.attributes[key]}"`);
          }
        } else if (key.startsWith("SCTE35-")) {
          attrs.push(`${key}=${utils.byteSequenceToHex(dateRange.attributes[key])}`);
        }
      }
      return `#EXT-X-DATERANGE:${attrs.join(",")}`;
    }
    function buildMarkers(lines, markers) {
      let type = "";
      for (const marker of markers) {
        if (marker.type === "OUT") {
          type = "OUT";
          lines.push(`#EXT-X-CUE-OUT:DURATION=${marker.duration}`);
        } else if (marker.type === "IN") {
          type = "IN";
          lines.push("#EXT-X-CUE-IN");
        } else if (marker.type === "RAW") {
          const value = marker.value ? `:${marker.value}` : "";
          lines.push(`#${marker.tagName}${value}`);
        }
      }
      return type;
    }
    function buildParts(lines, parts) {
      let hint = false;
      for (const part of parts) {
        if (part.hint) {
          const params = [];
          params.push("TYPE=PART", `URI="${part.uri}"`);
          if (part.byterange) {
            const { offset, length } = part.byterange;
            params.push(`BYTERANGE-START=${offset}`);
            if (length) {
              params.push(`BYTERANGE-LENGTH=${length}`);
            }
          }
          lines.push(`#EXT-X-PRELOAD-HINT:${params.join(",")}`);
          hint = true;
        } else {
          const params = [];
          params.push(`DURATION=${part.duration}`, `URI="${part.uri}"`);
          if (part.byterange) {
            params.push(`BYTERANGE=${buildByteRange(part.byterange)}`);
          }
          if (part.independent) {
            params.push("INDEPENDENT=YES");
          }
          if (part.gap) {
            params.push("GAP=YES");
          }
          lines.push(`#EXT-X-PART:${params.join(",")}`);
        }
      }
      return hint;
    }
    function stringify(playlist) {
      utils.PARAMCHECK(playlist);
      utils.ASSERT("Not a playlist", playlist.type === "playlist");
      const lines = new LineArray(playlist.uri);
      lines.push("#EXTM3U");
      if (playlist.version) {
        lines.push(`#EXT-X-VERSION:${playlist.version}`);
      }
      if (playlist.independentSegments) {
        lines.push("#EXT-X-INDEPENDENT-SEGMENTS");
      }
      if (playlist.start) {
        lines.push(`#EXT-X-START:TIME-OFFSET=${buildDecimalFloatingNumber(playlist.start.offset)}${playlist.start.precise ? ",PRECISE=YES" : ""}`);
      }
      if (playlist.isMasterPlaylist) {
        buildMasterPlaylist(lines, playlist);
      } else {
        buildMediaPlaylist(lines, playlist);
      }
      return lines.join("\n");
    }
    exports.default = stringify;
  }
});
var require_hls_parser = __commonJS({
  "node_modules/hls-parser/index.js"(exports) {
    "use strict";
    var __createBinding = exports && exports.__createBinding || (Object.create ? (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      var desc = Object.getOwnPropertyDescriptor(m, k);
      if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
        desc = { enumerable: true, get: function() {
          return m[k];
        } };
      }
      Object.defineProperty(o, k2, desc);
    }) : (function(o, m, k, k2) {
      if (k2 === void 0) k2 = k;
      o[k2] = m[k];
    }));
    var __setModuleDefault = exports && exports.__setModuleDefault || (Object.create ? (function(o, v) {
      Object.defineProperty(o, "default", { enumerable: true, value: v });
    }) : function(o, v) {
      o["default"] = v;
    });
    var __importStar = exports && exports.__importStar || function(mod) {
      if (mod && mod.__esModule) return mod;
      var result = {};
      if (mod != null) {
        for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
      }
      __setModuleDefault(result, mod);
      return result;
    };
    var __importDefault = exports && exports.__importDefault || function(mod) {
      return mod && mod.__esModule ? mod : { "default": mod };
    };
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.setOptions = exports.getOptions = exports.types = exports.stringify = exports.parse = void 0;
    /*! Copyright Kuu Miyazaki. SPDX-License-Identifier: MIT */
    var utils_1 = require_utils();
    Object.defineProperty(exports, "getOptions", { enumerable: true, get: function() {
      return utils_1.getOptions;
    } });
    Object.defineProperty(exports, "setOptions", { enumerable: true, get: function() {
      return utils_1.setOptions;
    } });
    var parse_1 = __importDefault(require_parse());
    exports.parse = parse_1.default;
    var stringify_1 = __importDefault(require_stringify());
    exports.stringify = stringify_1.default;
    var types = __importStar(require_types());
    exports.types = types;
  }
});
var HLS = __toESM(require_hls_parser(), 1);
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
var RESPONSE_MAGIC = "eGRkYXBwc2VjcmV0a2V5";
var text = (value) => String(value ?? "").trim();
var label = (value) => text(value).replace(/[$#]/g, "_");
var pageNumber = (value) => {
  const page = Math.trunc(Number(value));
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
};
function httpURL(value) {
  try {
    const url = new URL(text(value));
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}
function headersOf(value) {
  const headers = {};
  const entries = value && typeof value === "object" ? Object.entries(value) : text(value).split(/\r?\n|\\n/).map((line) => {
    const colon = line.indexOf(":");
    return colon > 0 ? [line.slice(0, colon).trim(), line.slice(colon + 1).trim()] : [];
  });
  for (const [key, val] of entries) {
    if (!key || /^(host|content-length|connection|range|cookie|authorization)$/i.test(key)) continue;
    headers[key] = String(val);
  }
  return headers;
}
function mergeHeaders(...values) {
  const result = {};
  for (const value of values) {
    for (const [key, val] of Object.entries(headersOf(value))) {
      for (const old of Object.keys(result)) if (old.toLowerCase() === key.toLowerCase()) delete result[old];
      result[key] = val;
    }
  }
  return result;
}
function powMod(base, exponent, modulus) {
  let result = 1n;
  for (base %= modulus; exponent > 0n; exponent >>= 1n, base = base * base % modulus) {
    if (exponent & 1n) result = result * base % modulus;
  }
  return result;
}
function playData(value) {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = playData(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === "string") return httpURL(value) ? { url: httpURL(value), headers: {} } : null;
  if (!value || typeof value !== "object") return null;
  if (value.code != null && ![1, 200].includes(Number(value.code))) return null;
  if (httpURL(value.url)) return { url: httpURL(value.url), headers: mergeHeaders(text(value.ua) ? { "User-Agent": text(value.ua) } : {}, value.headers || value.header) };
  return value.data ? playData(value.data) : null;
}
function itemOf(item) {
  return {
    vod_id: text(item.vod_id),
    vod_name: text(item.vod_name),
    vod_pic: text(item.vod_pic),
    vod_remarks: text(item.vod_remarks || item.vod_state)
  };
}
function pageResult(data, page) {
  const list = (Array.isArray(data.data) ? data.data : []).filter((item) => item?.vod_id && item.vod_name).map(itemOf);
  const limit = Math.max(1, Number(data.limit) || 21);
  return {
    page: pageNumber(data.page || page),
    pagecount: Math.max(1, Number(data.pagecount) || Math.ceil((Number(data.total) || list.length) / limit)),
    limit,
    total: Math.max(0, Number(data.total) || list.length),
    list
  };
}
async function category(request, api) {
  const body = request.body || {}, filter = body.filters || {}, page = pageNumber(body.page);
  const data = await api("video_list", {
    tid: text(filter.cateId ?? body.id),
    pg: page,
    class: text(filter.class),
    area: text(filter.area),
    year: text(filter.year),
    lang: text(filter.lang),
    order: "time"
  });
  return pageResult(data, page);
}
async function search(request, api) {
  const body = request.body || {}, page = pageNumber(body.page), keyword = text(body.wd);
  if (!keyword) return pageResult({ data: [] }, page);
  return pageResult(await api("search", { text: keyword, pg: page }), page);
}
function looksMedia(bytes) {
  const prefix = bytes.subarray(0, 64).toString("latin1");
  if (bytes.length >= 32 && /^(ftyp|styp|moof|moov|mdat)$/.test(prefix.slice(4, 8))) return true;
  if (bytes.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]))) return true;
  if (bytes.subarray(0, 4).equals(Buffer.from([0, 0, 1, 186]))) return true;
  if (bytes[0] === 255 && (bytes[1] & 246) === 240) return true;
  if (prefix.startsWith("ID3")) return true;
  for (let i = 0; i < Math.min(512, bytes.length - 376); i++) {
    if (bytes[i] === 71 && bytes[i + 188] === 71 && bytes[i + 376] === 71) return true;
  }
  return false;
}
function mediaURL(uri, base) {
  const url = uri && httpURL(new URL(uri, base).href);
  if (!url) throw new Error("HLS 媒体地址无效");
  return url;
}
function createV7AppSpider({
  key,
  name,
  bootstrapUrls,
  apiPath,
  build,
  packageName,
  version,
  versionNumber,
  userAgent,
  apkInfo,
  responseRSA,
  idPrefix = key + ":",
  excludedTypes = []
}) {
  const BOOTSTRAP_URLS = [...new Set(bootstrapUrls)], API_PATH = apiPath, UA = userAgent;
  const APK_INFO = apkInfo, EXCLUDED_TYPES = new Set(excludedTypes.map(text));
  const HEADERS = {
    "User-Agent": UA,
    "Content-Type": "text/plain",
    version,
    "version-number": versionNumber,
    "pk-id": packageName,
    "build-time": build,
    platform: "android",
    "platform-version": "Android 14"
  };
  const REQUEST_KEY = crypto.createHash("md5").update(build + "^~!@#[-" + packageName).digest();
  const RESPONSE_RSA = Object.fromEntries(Object.entries(responseRSA).map(([field, value]) => [field, BigInt("0x" + value)]));
  function upstreamOptions(deadline, headers = HEADERS) {
    const timeout = Math.min(6e3, deadline - Date.now());
    if (timeout <= 0) throw new Error(name + "接口请求失败 (timeout)");
    return { headers, responseType: "text", timeout, signal: AbortSignal.timeout(timeout), maxContentLength: 4 * 1024 * 1024 };
  }
  function responseJson(value) {
    if (value && typeof value === "object") return value;
    const raw = text(value);
    if (/^[\[{]/.test(raw)) return JSON.parse(raw);
    const at = raw.lastIndexOf(RESPONSE_MAGIC);
    if (at < 0) throw new Error("响应标记无效");
    const prefix = raw.slice(0, at);
    const size = Number(Buffer.from(raw.slice(at + RESPONSE_MAGIC.length), "base64").toString());
    if (!Number.isSafeInteger(size) || size <= 0 || size > prefix.length || size > 65536) throw new Error("响应前缀无效");
    const hidden = Buffer.from(prefix.slice(0, size), "base64").toString();
    if (!/^(?:0x\d+)+$/.test(hidden)) throw new Error("响应前缀无效");
    const values = [...hidden.matchAll(/0x(\d+?)(?=0x|$)/g)].map((match) => Number(match[1])).reverse();
    if (values.some((value2) => !Number.isSafeInteger(value2) || value2 > 266)) throw new Error("响应前缀无效");
    const head = Buffer.from(values.map((value2, i) => value2 - (i % 2 === 0 ? 11 : i % 3 === 0 ? 4 : i % 5 === 0 ? 2 : 3) & 255));
    const bytes = Buffer.concat([head, Buffer.from(prefix.slice(size), "base64")]);
    if (bytes.length < 32 || bytes.length % 16) throw new Error("响应分块无效");
    const decoder = crypto.createDecipheriv("aes-128-cbc", REQUEST_KEY, bytes.subarray(0, 16));
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat([decoder.update(bytes.subarray(16)), decoder.final()])));
  }
  function createClient() {
    let endpoints = [], expiresAt = 0, pending;
    async function load(deadline, refresh = false) {
      if (refresh) expiresAt = 0;
      if (endpoints.length && expiresAt > Date.now()) return endpoints;
      if (!pending) pending = (async () => {
        const now = Date.now();
        const discoveryDeadline = endpoints.length ? now + Math.min(6e3, Math.floor((deadline - now) / 2)) : deadline;
        for (const url of BOOTSTRAP_URLS) {
          try {
            const response = await req_default.get(url, upstreamOptions(discoveryDeadline, { "User-Agent": UA }));
            const hosts = parseReply(response.data);
            const urls = Array.isArray(hosts) ? hosts.map(httpURL).filter(Boolean).map((host) => new URL(API_PATH, host).href) : [];
            if (!urls.length) continue;
            endpoints = [...new Set(urls)].slice(0, 3);
            expiresAt = Date.now() + 60 * 60 * 1e3;
            return endpoints;
          } catch {
          }
        }
        if (endpoints.length) return endpoints;
        throw new Error(name + "入口获取失败");
      })();
      const loading = pending;
      try {
        return await loading;
      } finally {
        if (pending === loading) pending = void 0;
      }
    }
    async function api(method, data = {}, deadline = Date.now() + 18e3) {
      let lastError;
      const attempted = new Set();
      for (let attempt = 0; attempt < 2; attempt++) {
        let urls;
        try {
          urls = await load(deadline, attempt > 0);
        } catch (error) {
          throw lastError || error;
        }
        for (const url of urls) {
          if (attempted.has(url)) continue;
          attempted.add(url);
          let response;
          try {
            const iv = crypto.randomBytes(16), cipher = crypto.createCipheriv("aes-128-cbc", REQUEST_KEY, iv);
            const plain = JSON.stringify({ method, data: { ...data, token: "" }, csrf: Date.now() });
            const body = Buffer.concat([iv, cipher.update(plain), cipher.final()]).toString("base64url");
            response = await req_default.post(url, body, upstreamOptions(deadline));
          } catch (error) {
            lastError = new Error(name + "接口请求失败 (" + (error.response?.status || "network") + ")");
            continue;
          }
          let result;
          try {
            result = responseJson(response.data);
          } catch {
            lastError = new Error(name + "接口响应格式无效");
            continue;
          }
          if (!result || Number(result.code) !== 1) {
            lastError = new Error(name + "接口未返回有效数据");
            continue;
          }
          endpoints = [url, ...endpoints.filter((value) => value !== url)];
          return result;
        }
      }
      throw lastError || new Error(name + "接口请求失败 (network)");
    }
    return { load, api };
  }
  function parseReply(value) {
    if (value && typeof value === "object") return value;
    const raw = text(value);
    if (/^[\[{]/.test(raw)) return JSON.parse(raw);
    if (httpURL(raw)) return { url: raw };
    if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(raw) || raw.length % 4 === 1) throw new Error("解析响应编码无效");
    const bytes = Buffer.from(raw, "base64");
    if (!bytes.length || bytes.length % 128 || bytes.length > 16384) throw new Error("解析响应分块无效");
    const { p, q, dp, dq, qi } = RESPONSE_RSA;
    const parts = [];
    for (let offset = 0; offset < bytes.length; offset += 128) {
      const encrypted = BigInt("0x" + bytes.subarray(offset, offset + 128).toString("hex"));
      if (encrypted >= p * q) throw new Error("解析响应分块无效");
      const a = powMod(encrypted, dp, p), b = powMod(encrypted, dq, q);
      const h = ((a - b) % p + p) % p;
      const block = Buffer.from((b + q * (qi * h % p)).toString(16).padStart(256, "0"), "hex");
      const end = block.indexOf(0, 2);
      if (block[0] !== 0 || ![1, 2].includes(block[1]) || end < 10 || block[1] === 1 && !block.subarray(2, end).every((byte) => byte === 255)) {
        throw new Error("解析响应填充无效");
      }
      parts.push(block.subarray(end + 1));
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(parts)));
  }
  async function home(api) {
    const data = await api("nav");
    const classes = [], filters = {};
    for (const item of Array.isArray(data.data) ? data.data : []) {
      const id = text(item?.type_id), name2 = text(item?.type_name);
      if (!id || !name2 || EXCLUDED_TYPES.has(id)) continue;
      classes.push({ type_id: id, type_name: name2 });
      filters[id] = [];
      for (const key2 of ["class", "area", "lang", "year"]) {
        const options = text(item.type_extend?.[key2]).split(",").map(text).filter((value) => value && !/^全部/.test(value));
        if (options.length) filters[id].push({
          key: key2,
          name: "",
          init: "",
          value: [{ n: "全部", v: "" }, ...[...new Set(options)].map((value) => ({ n: value, v: value }))]
        });
      }
    }
    return { class: classes, filters };
  }
  async function detail(request, api) {
    const raw = request.body?.id, id = text(Array.isArray(raw) ? raw[0] : raw);
    if (!/^\d+$/.test(id)) return { list: [] };
    const data = await api("video_detail", { id: Number(id), ...APK_INFO });
    const info = data.data?.vod_info;
    if (!info || text(info.vod_id) !== id) return { list: [] };
    const vod = { ...itemOf(info) };
    for (const key2 of ["vod_year", "vod_area", "vod_lang", "vod_content", "vod_actor", "vod_director", "type_name"]) vod[key2] = text(info[key2]);
    const names = [], groups = [], usedNames = new Map();
    for (const line of Array.isArray(info.vod_url_with_player) ? info.vod_url_with_player : []) {
      const metadata = {
        code: text(line.code),
        parseApi: text(line.parse_api),
        extraParseApi: text(line.extra_parse_api),
        secret: !!line.parse_secret && !["0", "false"].includes(text(line.parse_secret).toLowerCase()),
        headers: headersOf(line.headers)
      };
      const episodes = [];
      for (const part of text(line.url).split("#")) {
        const split = part.indexOf("$"), url = part.slice(split + 1).trim();
        if (split < 1 || !url) continue;
        const playId = idPrefix + Buffer.from(JSON.stringify({ ...metadata, url })).toString("base64url");
        episodes.push(label(part.slice(0, split)) + "$" + playId);
      }
      if (!episodes.length) continue;
      const name2 = label(line.name || line.code || "线路"), count = (usedNames.get(name2) || 0) + 1;
      usedNames.set(name2, count);
      names.push(name2 + (count > 1 ? "(" + count + ")" : ""));
      groups.push(episodes.join("#"));
    }
    vod.vod_play_from = names.join("$$$");
    vod.vod_play_url = groups.join("$$$");
    return { list: [vod] };
  }
  function remaining(deadline) {
    const timeout = Math.min(6e3, deadline - Date.now());
    if (timeout <= 0) throw new Error(name + "解析超时");
    return timeout;
  }
  async function readMedia(url, headers, deadline, limit = 4096, range = { offset: 0, length: 4096 }) {
    const timeout = remaining(deadline);
    const response = await req_default.get(url, {
      headers: range ? { ...headers, Range: "bytes=" + range.offset + "-" + (range.offset + range.length - 1) } : headers,
      timeout,
      signal: AbortSignal.timeout(timeout),
      responseType: "stream",
      maxRedirects: 4
    });
    const chunks = [];
    let size = 0;
    try {
      if (range?.offset > 0 && response.status !== 206) throw new Error("媒体服务器未返回指定字节范围");
      for await (const chunk of response.data) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        chunks.push(bytes.subarray(0, limit - size));
        size += chunks.at(-1).length;
        if (size >= limit) break;
      }
    } finally {
      response.data.destroy();
    }
    return { bytes: Buffer.concat(chunks), url: response.request?.res?.responseUrl || url };
  }
  async function probeMedia(url, headers, deadline, depth = 0, hlsOnly = false) {
    if (depth > 3) throw new Error("HLS 子列表层级过深");
    const maxPlaylistBytes = 1024 * 1024;
    const playlistRequest = hlsOnly || /\.m3u8(?:[?#]|$)/i.test(url);
    let media = await readMedia(
      url,
      headers,
      deadline,
      playlistRequest ? maxPlaylistBytes + 1 : 4096,
      playlistRequest ? null : { offset: 0, length: 4096 }
    );
    const isHLS = (bytes) => /^\s*#EXTM3U(?:\s|$)/.test(bytes.toString("utf8").replace(/^\uFEFF/, ""));
    if (!isHLS(media.bytes)) {
      if (hlsOnly || !looksMedia(media.bytes)) throw new Error("未识别到有效媒体");
      return media.url;
    }
    if (!playlistRequest) media = await readMedia(media.url, headers, deadline, maxPlaylistBytes + 1, null);
    if (media.bytes.length > maxPlaylistBytes || !isHLS(media.bytes)) throw new Error("HLS 播放列表无效");
    let playlist;
    const options = HLS.getOptions();
    try {
      HLS.setOptions({ silent: true });
      playlist = HLS.parse(media.bytes.toString("utf8").trim());
    } finally {
      HLS.setOptions(options);
    }
    if (playlist.isMasterPlaylist) {
      for (const variant of playlist.variants.filter((item) => !item.isIFrameOnly).slice(0, 3)) {
        try {
          const child = await probeMedia(mediaURL(variant.uri, media.url), headers, deadline, depth + 1, true);
          const audio = variant.audio.find((item) => item.isDefault) || variant.audio[0];
          if (audio?.uri) {
            await probeMedia(mediaURL(audio.uri, media.url), headers, deadline, depth + 1, true);
            return media.url;
          }
          return child;
        } catch {
        }
      }
      throw new Error("HLS 子列表不可播放");
    }
    const segment = playlist.segments[0];
    if (!segment?.uri) throw new Error("HLS 没有媒体分片");
    const key2 = segment.key?.method === "NONE" ? null : segment.key;
    let keyBytes;
    if (key2) {
      if (key2.method !== "AES-128" || key2.format && key2.format !== "identity") throw new Error("不支持的 HLS 加密方式");
      keyBytes = (await readMedia(mediaURL(key2.uri, media.url), headers, deadline, 17, null)).bytes;
      if (keyBytes.length !== 16) throw new Error("HLS 密钥长度无效");
    }
    for (const part of [segment.map, segment].filter(Boolean)) {
      const range = { offset: part.byterange?.offset || 0, length: Math.min(part.byterange?.length || 4096, 4096) };
      let { bytes } = await readMedia(mediaURL(part.uri, media.url), headers, deadline, range.length, range);
      if (keyBytes) {
        if (part === segment.map && !key2.iv) throw new Error("加密初始化段缺少 IV");
        const iv = key2.iv ? Buffer.from(key2.iv) : Buffer.alloc(16);
        if (!key2.iv) iv.writeBigUInt64BE(BigInt(segment.mediaSequenceNumber), 8);
        const decipher = crypto.createDecipheriv("aes-128-cbc", keyBytes, iv);
        decipher.setAutoPadding(false);
        bytes = Buffer.concat([decipher.update(bytes.subarray(0, bytes.length - bytes.length % 16)), decipher.final()]);
      }
      if (!looksMedia(bytes)) throw new Error("HLS 分片或初始化段无效");
    }
    return media.url;
  }
  async function playable(result, headers, deadline) {
    if (!result) return null;
    const merged = mergeHeaders(headers, result.headers);
    const url = await probeMedia(result.url, merged, deadline);
    return { parse: 0, url, header: merged };
  }
  async function play(request, api) {
    const empty = { parse: 0, url: "", header: {} };
    const id = text(request.body?.id), deadline = Date.now() + 18e3;
    let entry;
    try {
      if (id.startsWith(idPrefix) && id.length <= 65536) entry = JSON.parse(Buffer.from(id.slice(idPrefix.length), "base64url"));
      else if (httpURL(id) && /\.(m3u8|mp4|mkv|mov)(?:[?#]|$)/i.test(id)) entry = { url: id };
      if (!entry || typeof entry.url !== "string" || !entry.url) return empty;
    } catch {
      return empty;
    }
    const headers = headersOf(entry.headers);
    let parseInput = entry.url;
    if (entry.secret) {
      try {
        const result = await api("secret_parse_api_url", { url: entry.url, player_code: text(entry.code) }, deadline);
        const direct = playData(result.data);
        if (direct) return await playable(direct, headers, deadline) || empty;
        if (typeof result.data !== "string" || !result.data.trim()) return empty;
        parseInput = result.data;
      } catch {
        return empty;
      }
    }
    const parsers = [...new Set([entry.parseApi, ...text(entry.extraParseApi).split(/\r?\n/)].map(text).filter(httpURL))].slice(0, 3);
    for (const parser of parsers) {
      try {
        const encoded = encodeURIComponent(parseInput);
        const target = parser.includes("{url}") ? parser.replaceAll("{url}", encoded) : parser + encoded;
        const timeout = remaining(deadline);
        const response = await req_default.get(target, {
          headers: { "User-Agent": UA },
          responseType: "text",
          timeout,
          signal: AbortSignal.timeout(timeout),
          maxContentLength: 256 * 1024
        });
        const result = await playable(playData(parseReply(response.data)), headers, deadline);
        if (result) return result;
      } catch {
      }
    }
    if (httpURL(entry.url) && /\.(m3u8|mp4|mkv|mov)(?:[?#]|$)/i.test(entry.url)) {
      try {
        return await playable({ url: entry.url, headers: {} }, headers, deadline) || empty;
      } catch {
      }
    }
    return empty;
  }
  return {
    meta: { key, name: "「直」" + name, type: 3 },
    api: async (fastify) => {
      const { load, api } = createClient();
      fastify.post("/init", async () => {
        await load(Date.now() + 18e3);
        return {};
      });
      fastify.post("/home", () => home(api));
      fastify.post("/category", (request) => category(request, api));
      fastify.post("/search", (request) => search(request, api));
      fastify.post("/detail", (request) => detail(request, api));
      fastify.post("/play", (request) => play(request, api));
    }
  };
}
var KEY = "dashixiong";
var NAME = "大师兄";
var spider = createV7AppSpider({
  key: KEY,
  name: NAME,
  bootstrapUrls: [
    "https://umeng.cdn.bcebos.com/Ao",
    "http://log.arkplansuk.com/Ao",
    "https://log-alibaba-taobao-douyin.cdn.bcebos.com/Ao"
  ],
  apiPath: "/ndsx.php/v7/logs",
  build: "1796658348939",
  packageName: "com.ld.mcy.dk1",
  version: "4.5.1",
  versionNumber: "4501",
  userAgent: "Dart/3.14 (dart:io)",
  // APK 证书公开摘要和包大小，用于上游详情校验。
  apkInfo: {
    "sign_md5": "086f563e458bf69cd0eda19ec2b5bff7",
    "apk_path": "/data/app/com.ld.mcy.dk1/base.apk",
    "apk_length": 47925277
  },
  // 当前客户端独立的解析响应解码参数。
  responseRSA: {
    "p": "fbc7ab9d75533e39971e41b554990a57149ea3d115298d9d17630138a40f315339b7a69c6254dde2ffed520f5ad8c48fd2ef18ffd6c97ea0ca8d7329cf0146d5",
    "q": "f36bda059d298c1cf92fae597fcccc5ccb715e3935b485cb4185d20c6c19a3249ca195f4e604ebf1c26f08f75174e72764499d722ee2e10232f16e3aacd9f0fb",
    "dp": "7f28e1d0bd6f944eabb6d942c67e208dc85932ad273dfc4aa984141ad228e6257d51f670a6ecebbf78b81828af1e296fe5fd61a7dc87994f85dd189bb5f3941d",
    "dq": "6d86a9a2bd0464b6e4a83f9aa596509db02c6268fb712e8236093069c67a029e069bee0d333223b7b3f4a1e42612a3af65c079c756b15eecce5f3369d33c7ce1",
    "qi": "88911352f605c0254a3464d8333520eefdd06e5a985c1f88873714dfbb0764e9fa6b8e95e5e24369d6af22fb849a8c491d64f26e2fb566437b2de514838ca50b"
  },
  idPrefix: "dsx:",
  excludedTypes: [
    "58"
  ]
});
var dashixiong_default = {
  meta: { key: KEY, name: NAME, type: 3 },
  api: spider.api
};
module.exports = dashixiong_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
