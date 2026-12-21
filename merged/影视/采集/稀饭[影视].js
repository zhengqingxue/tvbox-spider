// @name 稀饭
// @author
// @description OmniBox 影视源（key: xifannext）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/稀饭[影视].js

/**
 * 稀饭（key: xifannext）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/稀饭.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：XIFANNEXT_URLS=地址1,地址2（覆盖站点默认地址）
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
const { load: loadHtml } = __requireShim("cheerio");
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
var DEFAULT_URL = "https://next.xifanacg.com";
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
var getUrlCache = async (server) => {
  const obj = await server.db.getObjectDefault("/xifannext", {});
  return normalizeUrl(obj?.url || DEFAULT_URL);
};
var SITE = {
  name: "稀饭动漫 Next",
  ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
  timeout: 15e3
};
var PAGE_LIMIT = 24;
var API_CONFIG_TTL = 60 * 60 * 1e3;
var apiConfigCache = new Map();
var ALL = { n: "全部", v: "" };
var CLASSES = [
  { type_id: "all", type_name: "全部番剧" },
  { type_id: "recent", type_name: "最近更新" },
  { type_id: "ranking", type_name: "排行榜" },
  { type_id: "schedule", type_name: "周表" }
];
var FORMAT_FILTER = {
  key: "format",
  name: "",
  init: "",
  value: [
    ALL,
    { n: "TV 动画", v: "tv" },
    { n: "剧场版", v: "movie" },
    { n: "OVA", v: "ova" },
    { n: "OAD", v: "oad" },
    { n: "Web 动画", v: "web" },
    { n: "其他", v: "other" }
  ]
};
var FINISHED_FILTER = {
  key: "finished",
  name: "",
  init: "",
  value: [ALL, { n: "连载中", v: "0" }, { n: "完结", v: "1" }]
};
var YEAR_FILTER = {
  key: "year",
  name: "",
  init: "",
  value: (() => {
    const years = [ALL];
    for (let year = 2026; year >= 2007; year -= 1) {
      years.push({ n: String(year), v: String(year) });
    }
    years.push({ n: "更早", v: "older" });
    return years;
  })()
};
var TAG_FILTER = {
  key: "tag",
  name: "",
  init: "",
  value: [
    ALL,
    ...["漫画改", "小说改", "奇幻", "战斗", "原创", "恋爱", "校园", "日常", "百合", "后宫", "科幻", "游戏改", "悬疑", "冒险", "穿越", "音乐", "运动", "机战", "喜剧", "少年向", "推理", "少女向", "职场", "美食", "青年向"].map((tag) => ({ n: tag, v: tag }))
  ]
};
var SORT_FILTER = {
  key: "sort",
  name: "",
  init: "title",
  value: [
    { n: "标题", v: "title" },
    { n: "热度", v: "view_count" },
    { n: "评分", v: "bangumi_score" },
    { n: "最新", v: "release_date" }
  ]
};
var RECENT_DAYS_FILTER = {
  key: "days",
  name: "",
  init: "7",
  value: [
    { n: "7 天", v: "7" },
    { n: "14 天", v: "14" }
  ]
};
var RANKING_KIND_FILTER = {
  key: "kind",
  name: "",
  init: "trending_week",
  value: [
    { n: "热度", v: "trending_week" },
    { n: "评分", v: "rating" },
    { n: "飙升", v: "rising" },
    { n: "宝藏", v: "hidden_gem" },
    { n: "弹幕", v: "danmaku_heat" }
  ]
};
var RANKING_SECTION_FILTER = {
  key: "section",
  name: "",
  init: "all",
  value: [
    { n: "总榜", v: "all" },
    { n: "新番", v: "ongoing" },
    { n: "完结", v: "finished" },
    { n: "剧场版", v: "movie" },
    { n: "美漫", v: "western" }
  ]
};
var WEEKDAY_FILTER = {
  key: "weekday",
  name: "",
  init: "",
  value: [
    ALL,
    { n: "周一", v: "0" },
    { n: "周二", v: "1" },
    { n: "周三", v: "2" },
    { n: "周四", v: "3" },
    { n: "周五", v: "4" },
    { n: "周六", v: "5" },
    { n: "周日", v: "6" }
  ]
};
var FILTERS = {
  all: [FORMAT_FILTER, FINISHED_FILTER, YEAR_FILTER, TAG_FILTER, SORT_FILTER],
  recent: [RECENT_DAYS_FILTER],
  ranking: [RANKING_KIND_FILTER, RANKING_SECTION_FILTER],
  schedule: [WEEKDAY_FILTER]
};
function cleanText(text) {
  return String(text || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
}
function absolutize(url, host) {
  const value = String(url || "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  try {
    return new URL(value, `${host}/`).href;
  } catch (_) {
    return "";
  }
}
function unwrapNextImage(url, host) {
  const value = absolutize(url, host);
  if (!value) return "";
  try {
    const parsed = new URL(value);
    if (parsed.pathname === "/_next/image") {
      return decodeURIComponent(parsed.searchParams.get("url") || value);
    }
  } catch (_) {
  }
  return value;
}
function encodeMeta(obj) {
  try {
    return Buffer.from(JSON.stringify(obj || {}), "utf8").toString("base64");
  } catch (_) {
    return "";
  }
}
function decodeMeta(text) {
  try {
    return JSON.parse(Buffer.from(text || "", "base64").toString("utf8"));
  } catch (_) {
    return {};
  }
}
function safeEpisodeName(name) {
  return cleanText(name).replace(/[$#]/g, " ").trim();
}
function normalizeAnimeId(rawId) {
  const text = String(rawId || "").trim();
  if (!text) return "";
  const match = text.match(/(?:\/anime\/|^)(\d+)/);
  return match?.[1] || "";
}
function firstPresent(...values) {
  return values.find((value) => value !== void 0 && value !== null && value !== "");
}
function normalizeFilters(body = {}) {
  return {
    ...body.extend || {},
    ...body.filter || {},
    ...body.filters || {}
  };
}
function buildRemarks(item = {}) {
  const current = Number(firstPresent(item.current_episodes, item.currentEpisodes, 0));
  const total = Number(firstPresent(item.total_episodes, item.totalEpisodes, 0));
  if (total > 0 && current > 0 && current < total) return `更新至 ${current} / ${total}`;
  if (total > 0) return `全 ${total} 集`;
  const releaseYear = firstPresent(item.release_year, item.releaseYear, item.datePublished);
  if (releaseYear) return String(releaseYear);
  const score = firstPresent(item.bangumi_score, item.bangumiScore);
  if (score !== void 0) return String(score);
  return "";
}
function itemToVod(item = {}, host) {
  const id = normalizeAnimeId(firstPresent(item.id, item.url, item["@id"]));
  return {
    vod_id: id ? `/anime/${id}` : "",
    vod_name: cleanText(item.title || item.name || ""),
    vod_pic: unwrapNextImage(firstPresent(item.cover_url, item.coverUrl, item.image, item.pic, ""), host),
    vod_remarks: buildRemarks(item)
  };
}
function sortConfig(tid, by) {
  const sortBy = String(by || "").trim();
  if (sortBy) {
    return {
      sortBy,
      sortOrder: sortBy === "title" ? "asc" : "desc"
    };
  }
  if (tid === "recent") return { sortBy: "release_date", sortOrder: "desc" };
  if (tid === "ranking") return { sortBy: "bangumi_score", sortOrder: "desc" };
  return { sortBy: "title", sortOrder: "asc" };
}
function isOlderYear(extend = {}) {
  return String(extend.year || "").trim() === "older" || String(extend.older || "").trim() === "1";
}
function buildSearchBody({ tid = "all", page = 1, extend = {}, searchTerm = "" } = {}) {
  const { sortBy, sortOrder } = sortConfig(tid, firstPresent(extend.sort, extend.by));
  const year = Number.parseInt(String(extend.year || ""), 10);
  const finished = String(extend.finished ?? "").trim();
  return {
    search_term: searchTerm || null,
    page_number: page,
    items_per_page: PAGE_LIMIT,
    sort_by: sortBy,
    sort_order: sortOrder,
    filter_type_id: null,
    filter_meta_tags: extend.tag ? [String(extend.tag)] : null,
    filter_is_finished: finished === "" ? null : finished === "1",
    filter_format: extend.format || null,
    filter_release_year: !isOlderYear(extend) && Number.isFinite(year) ? year : null,
    filter_only_published: true
  };
}
function buildBrowsePath(page, extend = {}) {
  const params = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (extend.format) params.set("format", String(extend.format));
  if (String(extend.finished ?? "").trim()) params.set("finished", String(extend.finished));
  if (isOlderYear(extend)) params.set("older", "1");
  else if (extend.year) params.set("year", String(extend.year));
  if (extend.tag) params.set("tag", String(extend.tag));
  const sort = String(firstPresent(extend.sort, extend.by) || "").trim();
  if (sort && sort !== "title") params.set("sort", sort);
  const query = params.toString();
  return `/browse${query ? `?${query}` : ""}`;
}
function playHeader(url, host) {
  const header = { "User-Agent": SITE.ua };
  try {
    const host2 = new URL(url).hostname;
    if (host2.endsWith("pan.wo.cn") || host2.endsWith("moedot.net")) return header;
  } catch (_) {
    return header;
  }
  header.Referer = `${host}/`;
  header.Origin = host;
  return header;
}
async function requestText(host, url, options = {}) {
  const targetUrl = /^https?:\/\//i.test(url) ? url : absolutize(url, host);
  const resp = await req_default({
    url: targetUrl,
    method: "get",
    timeout: options.timeout || SITE.timeout,
    responseType: "text",
    transformResponse: [(data) => data],
    validateStatus: () => true,
    headers: {
      "User-Agent": SITE.ua,
      Referer: options.referer || `${host}/`,
      "Accept-Language": "zh-CN,zh;q=0.9",
      ...options.headers || {}
    }
  });
  if (resp.status < 200 || resp.status >= 300) throw new Error(`HTTP ${resp.status}`);
  return String(resp.data || "");
}
function readApiConfig(text) {
  const match = String(text || "").match(/["'](https?:\/\/[^"'\s\\]+)["']\s*,\s*["'](sb_publishable_[A-Za-z0-9_-]+)["']/);
  return match ? { url: match[1].replace(/\/+$/, ""), key: match[2] } : null;
}
async function discoverApiConfig(host) {
  const deadline = Date.now() + SITE.timeout;
  const html = await requestText(host, "/");
  const inline = readApiConfig(html);
  if (inline) return inline;
  const $ = loadHtml(html);
  const scripts = [...new Set($("script[src]").map((_, el) => absolutize($(el).attr("src"), host)).get())].filter((url) => url.startsWith(`${host}/_next/static/chunks/`)).slice(0, 40);
  for (let i = 0; i < scripts.length && Date.now() < deadline; i += 4) {
    const results = await Promise.allSettled(scripts.slice(i, i + 4).map((url) => requestText(host, url, { timeout: Math.max(1, deadline - Date.now()) })));
    for (const result of results) {
      const config = result.status === "fulfilled" && readApiConfig(result.value);
      if (config) return config;
    }
  }
  throw new Error("未找到站点公开 API 配置");
}
async function getApiConfig(host) {
  let entry = apiConfigCache.get(host);
  if (!entry || entry.expiresAt <= Date.now()) {
    entry = { promise: discoverApiConfig(host), expiresAt: Date.now() + API_CONFIG_TTL };
    apiConfigCache.set(host, entry);
  }
  try {
    return await entry.promise;
  } catch (error) {
    if (apiConfigCache.get(host) === entry) apiConfigCache.delete(host);
    throw error;
  }
}
async function apiRequest(host, path, data) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const config = await getApiConfig(host);
    const resp = await req_default({
      url: `${config.url}/${path}`,
      method: "post",
      data,
      timeout: SITE.timeout,
      validateStatus: () => true,
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        Origin: host,
        Referer: `${host}/`,
        "User-Agent": SITE.ua
      }
    });
    if (resp.status >= 200 && resp.status < 300) return resp.data;
    if (resp.status === 401 && attempt === 0) {
      const cached = apiConfigCache.get(host);
      if (cached && await cached.promise === config && apiConfigCache.get(host) === cached) {
        apiConfigCache.delete(host);
      }
      continue;
    }
    throw new Error(`API ${path} HTTP ${resp.status}`);
  }
}
async function supabaseRpc(host, name, data) {
  return apiRequest(host, `rest/v1/rpc/${name}`, data);
}
async function supabaseFunction(host, name, data) {
  return apiRequest(host, `functions/v1/${name}`, data);
}
function parseJsonLd(html) {
  const $ = loadHtml(html || "");
  const nodes = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text() || "{}");
      if (Array.isArray(data?.["@graph"])) nodes.push(...data["@graph"]);
      else nodes.push(data);
    } catch (_2) {
    }
  });
  return nodes;
}
function findPrimarySchema(html, animeId) {
  return parseJsonLd(html).find((item) => {
    const type = item?.["@type"];
    const url = String(item?.url || item?.["@id"] || "");
    return (type === "TVSeries" || type === "Movie") && url.includes(`/anime/${animeId}`);
  }) || {};
}
function readDlTerm($, term) {
  let value = "";
  $("dt").each((_, el) => {
    if (cleanText($(el).text()) === term) {
      value = cleanText($(el).next("dd").text());
      return false;
    }
    return void 0;
  });
  return value;
}
function countBackslashesBefore(text, index) {
  let count = 0;
  for (let i = index - 1; i >= 0 && text[i] === "\\"; i -= 1) count += 1;
  return count;
}
function parseEscapedJson(escaped) {
  return JSON.parse(String(escaped || "").replace(/\\"/g, '"').replace(/\\\\/g, "\\"));
}
function extractEscapedJsonArray(html, key) {
  const source = String(html || "");
  const escapedMarker = `\\"${key}\\":`;
  const plainMarker = `"${key}":`;
  let markerIndex = source.indexOf(escapedMarker);
  let escapedMode = true;
  if (markerIndex < 0) {
    markerIndex = source.indexOf(plainMarker);
    escapedMode = false;
  }
  if (markerIndex < 0) return [];
  const start = source.indexOf("[", markerIndex);
  if (start < 0) return [];
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < source.length; i += 1) {
    const char = source[i];
    if (escapedMode && char === '"' && countBackslashesBefore(source, i) % 4 === 1) {
      inString = !inString;
      continue;
    }
    if (!escapedMode) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === "\\" && inString) {
        escaped = true;
        continue;
      }
      if (char === '"') {
        inString = !inString;
        continue;
      }
    }
    if (inString) continue;
    if (char === "[") depth += 1;
    else if (char === "]") {
      depth -= 1;
      if (depth === 0) {
        const arrayText = source.slice(start, i + 1);
        try {
          return escapedMode ? parseEscapedJson(arrayText) : JSON.parse(arrayText);
        } catch (_) {
          return [];
        }
      }
    }
  }
  return [];
}
function itemListJsonLdToVods(html, host) {
  const itemList = parseJsonLd(html).find((item) => item?.["@type"] === "ItemList") || {};
  const elements = Array.isArray(itemList.itemListElement) ? itemList.itemListElement : [];
  return elements.map((entry) => itemToVod(entry?.item || entry, host)).filter((item) => item.vod_id && item.vod_name);
}
function parseBrowseTotal(html, fallbackTotal) {
  const totalMatch = String(html || "").match(/当前已选[\s\S]{0,120}?共[\s\S]{0,40}?(\d+)[\s\S]{0,40}?部/);
  if (totalMatch) return Number(totalMatch[1]);
  return fallbackTotal;
}
function parseBrowsePageCount(html, fallbackPage) {
  let pagecount = fallbackPage;
  for (const match of String(html || "").matchAll(/[?&]page=(\d+)/g)) {
    pagecount = Math.max(pagecount, Number(match[1]));
  }
  return Math.max(1, pagecount);
}
function fallbackSourcesFromLinks(html, animeId) {
  const $ = loadHtml(html || "");
  const episodes = [];
  $(`a[href*="/anime/${animeId}/play/"]`).each((_, el) => {
    const href = $(el).attr("href") || "";
    const match = href.match(/\/play\/(\d+)(?:\?source=([^&#]+))?/);
    if (!match) return;
    const episodeId = Number(match[1]);
    const text = safeEpisodeName($(el).text()) || `第 ${episodes.length + 1} 集`;
    if (!episodeId || episodes.some((item) => item.id === episodeId)) return;
    episodes.push({
      id: episodeId,
      title: text,
      episode_number: episodes.length + 1
    });
  });
  return episodes.length ? [{ code: "xfxf1", name: "稀饭新番主线-1", episodes }] : [];
}
function episodeLabel(ep, index) {
  const number = Number(ep?.episode_number || index + 1);
  const numberText = Number.isInteger(number) ? String(number).padStart(2, "0") : String(index + 1).padStart(2, "0");
  const title = safeEpisodeName(ep?.title || "");
  return title ? `第 ${numberText} 集 ${title}` : `第 ${numberText} 集`;
}
function buildPlayFields(sources, animeId, vodName, detailPath) {
  const playFrom = [];
  const playUrl = [];
  for (const source of sources || []) {
    const episodes = Array.isArray(source?.episodes) ? source.episodes : [];
    const line = episodes.map((ep, index) => {
      const episodeId = Number(ep?.id || 0);
      if (!episodeId) return "";
      const meta = encodeMeta({
        animeId: Number(animeId),
        episodeId,
        sourceId: Number(source.id) || void 0,
        sourceCode: source.code || "",
        sourceName: source.name || "",
        vodName,
        referer: detailPath
      });
      return `${episodeLabel(ep, index)}$${meta}`;
    }).filter(Boolean);
    if (!line.length) continue;
    playFrom.push(cleanText(source.name || source.code || `线路${playFrom.length + 1}`));
    playUrl.push(line.join("#"));
  }
  return {
    vod_play_from: playFrom.join("$$$"),
    vod_play_url: playUrl.join("$$$")
  };
}
async function init(_inReq, _outResp) {
  return {};
}
async function home(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  try {
    const data = await supabaseRpc(host, "search_animes", buildSearchBody({
      tid: "recent",
      page: 1,
      extend: { by: "release_date" }
    }));
    return {
      class: CLASSES,
      filters: FILTERS,
      list: (Array.isArray(data) ? data : []).map((item) => itemToVod(item, host)).filter((item) => item.vod_id && item.vod_name)
    };
  } catch (error) {
    console.error("xifannext home failed:", error.message);
    return { class: CLASSES, filters: FILTERS, list: [] };
  }
}
function vodListFromItems(items, host) {
  return (Array.isArray(items) ? items : []).map((item) => itemToVod(item, host)).filter((item) => item.vod_id && item.vod_name);
}
function uniqueVods(list) {
  const seen = new Set();
  return list.filter((item) => {
    if (!item.vod_id || seen.has(item.vod_id)) return false;
    seen.add(item.vod_id);
    return true;
  });
}
function singlePageResult(items, page, host) {
  const allList = vodListFromItems(items, host);
  return {
    list: page > 1 ? [] : allList,
    page,
    pagecount: 1,
    limit: PAGE_LIMIT,
    total: allList.length
  };
}
async function categoryAll(host, page, extend) {
  if (isOlderYear(extend)) {
    const html = await requestText(host, buildBrowsePath(page, extend));
    const list2 = itemListJsonLdToVods(html, host);
    const total2 = parseBrowseTotal(html, list2.length);
    const pagecount = parseBrowsePageCount(html, Math.ceil(total2 / PAGE_LIMIT) || page);
    return { list: list2, page, pagecount, limit: PAGE_LIMIT, total: total2 };
  }
  const data = await supabaseRpc(host, "search_animes", buildSearchBody({ tid: "all", page, extend }));
  const rows = Array.isArray(data) ? data : [];
  const list = vodListFromItems(rows, host);
  const total = Number(rows[0]?.total_count || list.length);
  return {
    list,
    page,
    pagecount: Math.max(1, Math.ceil(total / PAGE_LIMIT)),
    limit: PAGE_LIMIT,
    total
  };
}
async function categoryRecent(host, page, extend) {
  const html = await requestText(host, "/recent");
  const days = Number(firstPresent(extend.days, 7));
  const windows = extractEscapedJsonArray(html, "windows");
  const picked = windows.find((item) => Number(item?.days) === days) || windows[0] || {};
  return singlePageResult(picked.items || [], page, host);
}
async function categoryRanking(host, page, extend) {
  const kind = String(firstPresent(extend.kind, "trending_week")).trim() || "trending_week";
  const section = String(firstPresent(extend.section, "all")).trim() || "all";
  const html = await requestText(host, `/rankings?kind=${encodeURIComponent(kind)}`);
  const sections = extractEscapedJsonArray(html, "sections");
  const picked = sections.find((item) => String(item?.key || "") === section) || sections[0] || {};
  return singlePageResult(picked.items || [], page, host);
}
async function categorySchedule(host, page, extend) {
  const html = await requestText(host, "/schedule");
  const weekday = String(extend.weekday ?? "").trim();
  const schedule = extractEscapedJsonArray(html, "schedule");
  const items = weekday === "" ? uniqueVods(schedule.flatMap((day) => vodListFromItems(day?.animes || [], host))) : vodListFromItems((schedule.find((day) => String(day?.weekday) === weekday) || {}).animes || [], host);
  return {
    list: page > 1 ? [] : items,
    page,
    pagecount: 1,
    limit: PAGE_LIMIT,
    total: items.length
  };
}
async function category(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const tid = String(inReq.body?.id || inReq.body?.tid || "all");
  const page = Math.max(1, Number(inReq.body?.page || inReq.body?.pg || 1));
  const extend = normalizeFilters(inReq.body || {});
  try {
    if (tid === "recent") return await categoryRecent(host, page, extend);
    if (tid === "ranking") return await categoryRanking(host, page, extend);
    if (tid === "schedule") return await categorySchedule(host, page, extend);
    return await categoryAll(host, page, extend);
  } catch (error) {
    console.error("xifannext category failed:", error.message);
    return { list: [], page, pagecount: page, limit: PAGE_LIMIT, total: 0 };
  }
}
async function search(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const wd = String(inReq.body?.wd || "").trim();
  if (!wd) return { list: [] };
  try {
    const data = await supabaseRpc(host, "suggest_animes", { q: wd, lim: 20 });
    let list = (Array.isArray(data) ? data : []).map((item) => itemToVod(item, host)).filter((item) => item.vod_id && item.vod_name);
    if (!list.length) {
      const fallback = await supabaseRpc(host, "search_animes", buildSearchBody({ page: 1, searchTerm: wd }));
      list = (Array.isArray(fallback) ? fallback : []).map((item) => itemToVod(item, host)).filter((item) => item.vod_id && item.vod_name);
    }
    return { list };
  } catch (error) {
    console.error("xifannext search failed:", error.message);
    return { list: [] };
  }
}
async function detail(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const bodyId = inReq.body?.id;
  const ids = (Array.isArray(bodyId) ? bodyId : String(bodyId || "").split(",")).map(normalizeAnimeId).filter(Boolean);
  const list = [];
  for (const animeId of ids) {
    const detailPath = `/anime/${animeId}`;
    try {
      const html = await requestText(host, detailPath);
      const $ = loadHtml(html);
      const schema = findPrimarySchema(html, animeId);
      const vodName = cleanText(schema.name || $("h1").first().text());
      const sources = extractEscapedJsonArray(html, "sources");
      const playSources = sources.length ? sources : fallbackSourcesFromLinks(html, animeId);
      const playFields = buildPlayFields(playSources, animeId, vodName, detailPath);
      list.push({
        vod_id: detailPath,
        vod_name: vodName,
        vod_pic: unwrapNextImage(schema.image || $("img[alt]").first().attr("src") || "", host),
        vod_remarks: schema.numberOfEpisodes ? `全 ${schema.numberOfEpisodes} 集` : "",
        vod_content: cleanText(schema.description || ""),
        vod_director: readDlTerm($, "导演"),
        vod_actor: readDlTerm($, "声优"),
        vod_year: String(schema.datePublished || "").slice(0, 4),
        vod_area: cleanText(schema.countryOfOrigin || ""),
        vod_class: Array.isArray(schema.genre) ? schema.genre.join(",") : cleanText(schema.genre || ""),
        ...playFields
      });
    } catch (error) {
      console.error("xifannext detail failed:", animeId, error.message);
    }
  }
  return { list };
}
async function play(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const rawPlayId = String(inReq.body?.id || "").trim();
  const meta = decodeMeta(rawPlayId);
  const animeId = normalizeAnimeId(meta.animeId || meta.referer || rawPlayId);
  const episodeId = Number(meta.episodeId || (rawPlayId.match(/\/play\/(\d+)/) || [])[1] || 0);
  const sourceCode = String(meta.sourceCode || (() => {
    try {
      return new URL(rawPlayId, host).searchParams.get("source") || "";
    } catch (_) {
      return "";
    }
  })()).trim();
  if (!episodeId) {
    const url = /^https?:\/\//i.test(rawPlayId) ? rawPlayId : "";
    return { parse: /\.(?:m3u8|mp4)(?:[?#]|$)/i.test(url) ? 0 : 1, url, header: playHeader(url, host) };
  }
  const playPage = animeId ? `${host}/anime/${animeId}/play/${episodeId}${sourceCode ? `?source=${encodeURIComponent(sourceCode)}` : ""}` : "";
  try {
    let sourceId = Number(meta.sourceId || 0);
    if (!sourceId && animeId) {
      const html = await requestText(host, `/anime/${animeId}`);
      const sources = extractEscapedJsonArray(html, "sources");
      const selected = sourceCode ? sources.find((item) => item.code === sourceCode) : sources.find((item) => item.episodes?.some((ep) => Number(ep.id) === episodeId));
      sourceId = Number(selected?.id || 0);
    }
    if (!Number.isSafeInteger(sourceId) || sourceId <= 0) throw new Error("未找到播放线路");
    const data = await supabaseFunction(host, "issue-web-playback", {
      action: "fallback",
      episode_id: episodeId,
      source_id: sourceId
    });
    const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
    const picked = candidates.find((item) => Number(item.source_id) === sourceId) || candidates.find((item) => sourceCode && item.source_code === sourceCode);
    const finalUrl = String(picked?.url || data?.url || "").trim();
    if (!data?.ok || !/^https?:\/\//i.test(finalUrl)) throw new Error("未取得播放地址");
    return {
      parse: 0,
      url: finalUrl,
      header: playHeader(finalUrl, host)
    };
  } catch (error) {
    console.error("xifannext play failed:", episodeId, error.message);
    return {
      parse: 1,
      url: playPage,
      header: playHeader(playPage, host)
    };
  }
}
var xifannext_default = {
  meta: {
    key: "xifannext",
    name: "稀饭",
    type: 3
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
  },
  check: getUrlCache
};
module.exports = xifannext_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
