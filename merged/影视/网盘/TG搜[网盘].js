// @name TG搜
// @author
// @description OmniBox 影视源（key: tgchannel）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/TG搜[网盘].js

/**
 * TG搜（key: tgchannel）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/TG搜.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：TGCHANNEL_URLS=地址1,地址2（覆盖站点默认地址）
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
const { init: _init, detail: _detail, proxy, play, getPanInfos } = __requireShim("@catpaw/pan");
const axios = (() => { const m = __requireShim("axios"); return m && m.default ? m.default : m; })();
const cheerio = __requireShim("cheerio");
var hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
var DEFAULT_CHANNEL_USERNAME = "douerpan,zyfb123";
var DEFAULT_CHANNEL_NAME_MAP = {
  douerpan: "豆儿盘",
  zyfb123: "豆儿123"
};
var getCache = async (server, key, defaultValue) => {
  const obj = await server.db.getObjectDefault(`/tgchannel`, {});
  if (hasOwn(obj, key)) {
    return obj[key];
  }
  const config = server.config?.tgchannel || {};
  if (hasOwn(config, key)) {
    return config[key];
  }
  return defaultValue;
};
var normalizeChannelNameMap = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const normalized = {};
  for (const [key, name] of Object.entries(value)) {
    if (typeof name === "string" && name.trim() !== "") {
      normalized[key] = name;
    }
  }
  return normalized;
};
var getUrlCache = (server) => {
  return getCache(server, "url", "https://t.me");
};
var getCountCache = async (server) => {
  const obj = await server.db.getObjectDefault(`/tgchannel`, {});
  if (Object.prototype.hasOwnProperty.call(obj, "count")) {
    return obj.count;
  }
  const config = server.config?.tgchannel || {};
  if (Object.prototype.hasOwnProperty.call(config, "count")) {
    return config.count;
  }
  return "";
};
var getChannelUsernameCache = (server) => {
  return getCache(server, "channelUsername", DEFAULT_CHANNEL_USERNAME);
};
var getHomeChannelUsernameCache = (server) => {
  return getCache(server, "homeChannelUsername", DEFAULT_CHANNEL_USERNAME);
};
var getPicCache = async (server) => {
  const obj = await server.db.getObjectDefault(`/tgchannel`, {});
  if (Object.prototype.hasOwnProperty.call(obj, "pic")) {
    return obj.pic;
  }
  const config = server.config?.tgchannel || {};
  if (Object.prototype.hasOwnProperty.call(config, "pic")) {
    return config.pic;
  }
  return true;
};
var getChannelNameMapCache = async (server) => {
  const obj = await server.db.getObjectDefault(`/tgchannel`, {});
  if (hasOwn(obj, "channelNameMap")) {
    return normalizeChannelNameMap(obj.channelNameMap);
  }
  const config = server.config?.tgchannel || {};
  if (hasOwn(config, "channelNameMap")) {
    return normalizeChannelNameMap(config.channelNameMap);
  }
  return DEFAULT_CHANNEL_NAME_MAP;
};
function findImg(node) {
  const style = node.attr("style");
  const backgroundUrlMatch = /background-image:url\('([^']+)'\)/.exec(style);
  if (backgroundUrlMatch && backgroundUrlMatch.length > 1) {
    return backgroundUrlMatch[1];
  }
}
function replaceTitle(text) {
  text = text.replace(/https?:\/\/[^\s]+/gi, "");
  text = text.split(/名称[：|:]/)?.[1] || text;
  text = text.split("\n")?.[0] || text;
  text = text.trim();
  text = text.replace(/^[^\u4e00-\u9fa5A-Za-z0-9\(\[\{（【《「『〔〖〈﹝［]+/, "").trim();
  text = text.replace(/^(电视剧|动漫|电影|综艺|纪录片|动画)[\s|｜]+/, "").trim();
  const startsWithBracket = /^[\(\[\{（【《「『〔〖〈﹝［]/.test(text);
  if (startsWithBracket) {
    text = text.replace(/^[\(\[\{（【《「『〔〖〈﹝［][^\)\]\}）】》」』〕〗〉﹞］]*[\)\]\}）】》」』〕〗〉﹞］]/, "").trim();
    text = text.replace(/[\(\[\{（【《「『〔〖〈﹝［].*$/, "").trim();
  } else {
    text = text.replace(/[\(\[\{（【《「『〔〖〈﹝［].*$/, "").trim();
  }
  text = text.replace(/((?:更新至|全|第|共)\s*(?:第)?\s*\d+\s*集)|((?:更新至|全|第|共)\s*(?:第)?\s*[一二三四五六七八九十百千万亿]+\s*集)|(\d+\s*集\s*全)|([一二三四五六七八九十百千万亿]+\s*集\s*全)|((?:更至|更)\s*(?:EP)?\s*\d+)|((?:更新\s*)?EP\d+集)|(更新\d+集)|(S\d+\s*E\d+(?:已更新)?)/g, "").trim();
  text = text.replace(/\s*\d+\s*\+\s*\d+\s*帧\s*/g, "").replace(/\s*4[Kk]\s*(DV|HDR10|SDR10|臻彩|杜比)?\s*(高码率|50帧|10bit)?\s*/g, "").replace(/\s*\d+[pP]\s*/g, "").replace(/\s*(杜比视界|杜比音效|WEB-60fpsMAX|WEB-|DV|HDR10|HDR|SDR|臻彩|杜比|高码率|中码率|50帧|25帧|60帧|10bit|10BIT|纯净版|完结|全景声|超高码率|EDR|标码|Vivid|三维菁彩声|txb|源码|剧版|无台标|ATVP|IQ|Friday|多国字幕|双语|简中|日语|无损|特别版|软字幕|补链接|MAX|中码|音效|高码|台配|国语|环绕声|蓝光原盘|臻享超高清|首播|点映|Viu|10B|硬字幕)\s*/g, "").replace(/\s*内封[^\s]*\s*/g, "").replace(/\s*——\s*/g, " ").replace(/\s*\d{4}年?\s*/g, "").replace(/\s*大小\s*\d+\.?\d*\s*[KMGT]B\s*/g, "").replace(/\d+\.?\d*\s*[KMGT]B/g, "").replace(/\s*已?更新\s*/g, "").replace(/\s*\+\s*/g, " ").replace(/\s+/g, " ").trim();
  text = text.split(/，|,/)?.[0];
  return text?.trim();
}
var REQUEST_HEADERS = {
  "User-Agent": "MoZhao"
};
var DEFAULT_IMG = "https://telegram.org/img/apple-touch-icon.png";
function isPanLink(link) {
  return getPanInfos().some((pan) => pan.validator(link));
}
function findLinksFromNodes(nodes, matcher = () => true) {
  const rs = [];
  for (let node of nodes) {
    const link = node.attribs?.href;
    if (link && matcher(link)) {
      rs.push(link);
    }
  }
  return rs;
}
function findPanLinksFromNodes(nodes) {
  return findLinksFromNodes(nodes, isPanLink);
}
function findTelegraLinksFromNodes(nodes) {
  return findLinksFromNodes(nodes, isTelegraLink);
}
function uniqueLinks(links) {
  return [...new Set((links || []).filter(Boolean))];
}
function cleanExtractedLink(link) {
  return String(link || "").trim().replace(/&amp;/g, "&").replace(/[\)\]\}>）】》」』〕〗〉﹞］、。，,;；!?！？]+$/g, "");
}
function findLinkCandidatesFromText(text) {
  const content = String(text || "");
  const patterns = [
    /https?:\/\/[^\s"'<>]+/gi,
    /magnet:\?[^\s"'<>]+/gi,
    /ed2k:\/\/\|file\|.+?\|\d+\|[a-f0-9]{32}\|\//gi,
    /ed2k:\/\/[^\s"'<>]+/gi
  ];
  return uniqueLinks(patterns.flatMap((pattern) => content.match(pattern) || []).map(cleanExtractedLink));
}
function findMessagePermalink($, block) {
  const dateLink = $(block).find(".tgme_widget_message_date").attr("href");
  if (isTgLink(dateLink)) {
    return dateLink;
  }
  const postId = block.attribs?.["data-post"];
  if (postId) {
    return `https://t.me/${postId}`;
  }
  return "";
}
function findPanLinksFromText(text) {
  const rs = [];
  const links = findLinkCandidatesFromText(text);
  for (let link of links) {
    if (isPanLink(link)) {
      rs.push(link);
    }
  }
  return rs;
}
function findTelegraLinksFromText(text) {
  const rs = [];
  const links = text.match(/https?:\/\/[^\s]+/gi);
  if (links) {
    for (let link of links) {
      if (isTelegraLink(link)) {
        rs.push(link);
      }
    }
  }
  return rs;
}
var isTgLink = (shareUrl) => /t.me\/.*\/.*/.test(shareUrl);
var isTelegraLink = (shareUrl) => /https?:\/\/(?:telegra\.ph|graph\.org)\//i.test(String(shareUrl || ""));
var getPanInfo = (link) => {
  return getPanInfos().find((pan) => pan.validator(link));
};
var isTelegraItem = (item) => !item.panLinks?.length && String(item.id || "").split("|").some(isTelegraLink);
var getResourceDisplay = (item) => {
  let defaultImg = "";
  const remarks = [];
  for (const link of item.panLinks || []) {
    const panInfo = getPanInfo(link);
    if (!panInfo) continue;
    remarks.push(panInfo.name);
    if (!defaultImg) {
      defaultImg = panInfo.pic;
    }
  }
  return {
    defaultImg: defaultImg || DEFAULT_IMG,
    remark: remarks.join("|")
  };
};
var buildVodItem = (item, pic) => {
  const { defaultImg, remark } = getResourceDisplay(item);
  return {
    vod_name: item.title,
    vod_id: item.id,
    vod_pic: pic ? item.cover || defaultImg : defaultImg,
    vod_remarks: remark
  };
};
var getDisplayName = (channelUsername, nameMap) => {
  if (!nameMap || typeof nameMap !== "object") {
    return channelUsername;
  }
  return nameMap[channelUsername] || channelUsername;
};
var splitChannels = (value) => String(value || "").split(",").map((channel) => channel.trim()).filter(Boolean);
async function fetchHtml(url) {
  const response = await axios.get(url, {
    timeout: 5e3,
    headers: REQUEST_HEADERS
  });
  return cheerio.load(response.data);
}
async function parseTelegraHtml(telegraLink) {
  const $ = await fetchHtml(telegraLink);
  const text = $(".tl_article").text() || $("body").text() || "";
  const links = uniqueLinks([
    ...findPanLinksFromText(text),
    ...findPanLinksFromNodes($("a"))
  ]);
  return {
    links
  };
}
async function extractPanLinksFromTelegraLinks(links) {
  const telegraLinks = uniqueLinks((links || []).filter(isTelegraLink));
  if (!telegraLinks.length) {
    return [];
  }
  const results = await Promise.all(telegraLinks.map(async (link) => {
    try {
      const data = await parseTelegraHtml(link);
      return data.links;
    } catch (e) {
      console.error("[tgchannel] parse telegra failed", link, e?.message || e);
      return [];
    }
  }));
  return uniqueLinks(results.flat());
}
async function parseChannelHtml(channelLink) {
  const $ = await fetchHtml(channelLink);
  const blocks = $(".tgme_widget_message");
  const rs = [];
  for (let block of blocks) {
    const messageId = block.attribs["data-post"];
    const cover = findImg($(block).find(".tgme_widget_message_photo_wrap"));
    $("br").replaceWith("\n");
    const text = $(block).find(".tgme_widget_message_text").text();
    const title = replaceTitle(text);
    const description = text;
    const directLinks = uniqueLinks([
      ...findPanLinksFromText(text),
      ...findPanLinksFromNodes($(block).find(".tgme_widget_message_text a")),
      ...findPanLinksFromNodes($(block).find(".tgme_widget_message_inline_button"))
    ]);
    const telegraLinks = uniqueLinks([
      ...findTelegraLinksFromNodes($(block).find(".tgme_widget_message_text a")),
      ...findTelegraLinksFromNodes($(block).find(".tgme_widget_message_inline_button")),
      ...findTelegraLinksFromText(text)
    ]);
    const panLinks = [...directLinks];
    const links = panLinks.length ? [...panLinks] : telegraLinks.length ? [...telegraLinks] : [];
    if (!links.length) {
      const tgMsgLink = findMessagePermalink($, block);
      if (tgMsgLink) {
        links.push(tgMsgLink);
      }
    }
    if (links.length) {
      rs.push({
        id: links.join("|"),
        title,
        description,
        cover,
        messageId: Number(messageId.split("/")[1]),
        panLinks
      });
    }
  }
  return rs;
}
async function parseMessageHtml(msgLink) {
  const $ = await fetchHtml(msgLink);
  const description = $('meta[property="og:description"]').attr("content");
  const cover = $('meta[property="og:image"]').attr("content");
  const title = replaceTitle(description);
  const directLinks = uniqueLinks([
    ...findPanLinksFromText(description || ""),
    ...findPanLinksFromNodes($(".tgme_widget_message_text a")),
    ...findPanLinksFromNodes($(".tgme_widget_message_inline_button"))
  ]);
  const telegraLinks = uniqueLinks([
    ...findTelegraLinksFromText(description || ""),
    ...findTelegraLinksFromNodes($(".tgme_widget_message_text a")),
    ...findTelegraLinksFromNodes($(".tgme_widget_message_inline_button"))
  ]);
  const telegraPanLinks = directLinks.length ? [] : await extractPanLinksFromTelegraLinks(telegraLinks);
  const links = uniqueLinks([...directLinks, ...telegraPanLinks]);
  return {
    title,
    description,
    cover,
    links
  };
}
async function init(inReq, _outResp) {
  await _init(inReq, _outResp);
  return {};
}
async function home(inReq) {
  const homeChannelUsername = await getHomeChannelUsernameCache(inReq.server);
  const channelNameMap = await getChannelNameMapCache(inReq.server);
  return {
    class: splitChannels(homeChannelUsername).map((id) => {
      return {
        type_id: id,
        type_name: getDisplayName(id, channelNameMap)
      };
    })
  };
}
var channelEndIdMap = {};
var channelCurrentIdMap = {};
var vodNameCache = {};
async function category(inReq) {
  const url = await getUrlCache(inReq.server);
  const pic = await getPicCache(inReq.server);
  const id = inReq.body.id;
  let page = inReq.body.page;
  if (!page) page = 1;
  try {
    const data = await parseChannelHtml(`${url}/s/${id}${page > 1 ? `?before=${channelCurrentIdMap[id]}` : ""}`);
    channelCurrentIdMap[id] = data[0].messageId;
    if (page === 1) {
      channelEndIdMap[id] = data[data.length - 1].messageId;
    }
    data.reverse();
    const videos = data.map((item) => ({
      ...buildVodItem(item, pic),
      rawData: item
    }));
    videos.forEach((v) => {
      if (v.vod_name && v.vod_id) {
        vodNameCache[v.vod_id] = v.vod_name;
      }
    });
    return {
      page,
      pagecount: Math.ceil(channelEndIdMap[id] / videos.length),
      list: videos
    };
  } catch (e) {
    console.error(e);
    return {
      page,
      pagecount: 1,
      list: []
    };
  }
}
async function detail(inReq, _outResp) {
  const url = await getUrlCache(inReq.server);
  const ids = !Array.isArray(inReq.body.id) ? [inReq.body.id] : inReq.body.id;
  const videos = [];
  for (const id of ids) {
    let links = id.split("|");
    let title = vodNameCache[id] || "";
    if (links.length === 1 && isTgLink(links[0])) {
      const data = await parseMessageHtml(id.replace("https://t.me", url));
      if (!title && data.title) {
        title = data.title;
      }
      links = data.links;
    } else if (!links.some(isPanLink) && links.some(isTelegraLink)) {
      links = await extractPanLinksFromTelegraLinks(links);
    }
    const vodFromUrl = await _detail(links, inReq);
    const vod = {
      vod_id: id,
      vod_name: title
    };
    if (vodFromUrl) {
      vod.vod_play_from = vodFromUrl.froms;
      vod.vod_play_url = vodFromUrl.urls;
      vod.vod_links = vodFromUrl.links;
    }
    videos.push(vod);
  }
  return {
    list: videos
  };
}
async function search(inReq, _outResp) {
  const url = await getUrlCache(inReq.server);
  const count = await getCountCache(inReq.server);
  const channelUsername = await getChannelUsernameCache(inReq.server);
  const pic = await getPicCache(inReq.server);
  const channelNameMap = await getChannelNameMapCache(inReq.server);
  const wd = inReq.body.wd;
  const limit = Number(count);
  const limitNum = Number.isFinite(limit) ? Math.floor(limit) : 0;
  const useLimit = limitNum > 0;
  const channels = splitChannels(channelUsername);
  if (!channels.length) {
    return {
      page: 1,
      pagecount: 1,
      list: []
    };
  }
  const data = await Promise.all(channels.map(async (channel) => {
    try {
      const items = await parseChannelHtml(`${url}/s/${channel}?q=${encodeURIComponent(wd || "")}`);
      return items.reverse();
    } catch (e) {
      console.error("[tgchannel] search channel failed", channel, e?.message || e);
      return [];
    }
  }));
  const rs = [];
  data.forEach((channelItems, index) => {
    const items = channelItems.filter((item) => item.panLinks.length || isTelegraItem(item));
    const limitedItems = useLimit ? items.slice(0, limitNum) : items;
    limitedItems.forEach((item) => {
      const vod = buildVodItem(item, pic);
      const channelName = getDisplayName(channels[index], channelNameMap);
      vod.vod_remarks = [vod.vod_remarks, channelName].filter(Boolean).join(":");
      rs.push(vod);
      if (vod.vod_name && vod.vod_id) {
        vodNameCache[vod.vod_id] = vod.vod_name;
      }
    });
  });
  return {
    page: 1,
    pagecount: 1,
    list: rs
  };
}
var tgchannel_default = {
  meta: {
    key: "tgchannel",
    name: "TG搜",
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
  }
};
module.exports = tgchannel_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
