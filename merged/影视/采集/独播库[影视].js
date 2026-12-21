// @name 独播库
// @author
// @description OmniBox 影视源（key: dbku）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/独播库[影视].js

/**
 * 独播库（key: dbku）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/独播库.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：DBKU_URLS=地址1,地址2（覆盖站点默认地址）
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
var DEFAULT_URL = "https://www.dbku.tv";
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
  const obj = await server.db.getObjectDefault("/dbku", {});
  return normalizeUrl(obj?.url || DEFAULT_URL);
};
var ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
var timeout = 2e4;
var classes = [
  { type_id: "1", type_name: "电影" },
  { type_id: "2", type_name: "连续剧" },
  { type_id: "3", type_name: "综艺" },
  { type_id: "4", type_name: "动漫" }
];
var filterKeyMap = {
  类型: "tid",
  剧情: "class",
  地区: "area",
  年份: "year",
  语言: "lang",
  字母: "letter",
  排序: "by"
};
var filterPartIndex = {
  area: 1,
  by: 2,
  class: 3,
  lang: 4,
  letter: 5,
  year: 11
};
var filterCache = { host: "", expireAt: 0, value: null };
function normalizeText(value = "") {
  return String(value || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
}
function absUrl(value = "", host) {
  const text = String(value || "").trim().replace(/^["']|["']$/g, "");
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (text.startsWith("//")) return "https:" + text;
  if (text.startsWith("/")) return host + text;
  return host + "/" + text.replace(/^\.\//, "");
}
function relocateSiteUrl(value = "", host) {
  const text = String(value || "").trim();
  if (!text) return "";
  try {
    const target = /^https?:\/\//i.test(text) ? new URL(text) : new URL(text, `${host}/`);
    return new URL(`${target.pathname}${target.search}${target.hash}`, `${host}/`).href;
  } catch (_) {
    return absUrl(text, host);
  }
}
function requestHeaders(host, referer) {
  return {
    "User-Agent": ua,
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    Referer: referer || host + "/"
  };
}
async function requestText(host, reqUrl, options = {}) {
  const targetUrl = /^https?:\/\//i.test(reqUrl) ? reqUrl : absUrl(reqUrl, host);
  const resp = await req_default(targetUrl, {
    method: options.method || "get",
    headers: { ...requestHeaders(host, options.referer), ...options.headers || {} },
    data: options.data,
    timeout: options.timeout || timeout,
    responseType: "text",
    transformResponse: [(data) => data]
  });
  return String(resp.data || "");
}
function decodePlayerUrl(playerData) {
  const rawUrl = String(playerData?.url || "").trim();
  const encrypt = String(playerData?.encrypt || "").trim();
  if (!rawUrl) return "";
  if (encrypt === "1") {
    try {
      return decodeURIComponent(rawUrl);
    } catch (_) {
      return rawUrl;
    }
  }
  if (encrypt === "2") {
    try {
      return decodeURIComponent(Buffer.from(rawUrl, "base64").toString("utf8"));
    } catch (_) {
      try {
        return Buffer.from(rawUrl, "base64").toString("utf8");
      } catch (_2) {
        return rawUrl;
      }
    }
  }
  return rawUrl;
}
function extractPlayerData(html) {
  const match = String(html || "").match(/var\s+player_data\s*=\s*(\{[\s\S]*?\})\s*<\/script>/i) || String(html || "").match(/player_data\s*=\s*(\{[\s\S]*?\})\s*;/i);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch (_) {
    return null;
  }
}
function isDirectMediaUrl(value) {
  return /^https?:\/\//i.test(value) && /(?:\.m3u8|\.mp4|\.flv|\.m4v|\.m4s)(?:[?#]|$)/i.test(value);
}
function buildVodShowUrl(host, tid, page = 1, extend = {}) {
  const parts = new Array(12).fill("");
  parts[0] = String(extend.tid || tid || "1").trim();
  parts[1] = String(extend.area || "").trim();
  parts[2] = String(extend.by || extend.sort || "").trim();
  parts[3] = String(extend.class || "").trim();
  parts[4] = String(extend.lang || "").trim();
  parts[5] = String(extend.letter || "").trim();
  parts[8] = String(page || 1).trim();
  parts[11] = String(extend.year || "").trim();
  const encoded = parts.map((item) => encodeURIComponent(item)).join("-");
  return `${host}/vodshow/${encoded}.html`;
}
function getValueFromVodShowHref(href, key) {
  const match = String(href || "").match(/\/vodshow\/([^/?#]+)\.html/i);
  if (!match) return "";
  const parts = decodeURIComponent(match[1]).split("-");
  if (key === "tid") return parts[0] || "";
  const index = filterPartIndex[key];
  return index === void 0 ? "" : parts[index] || "";
}
function parseFilterList($) {
  const filterObj = {};
  $(".myui-screen__list").each((_, element) => {
    const title = normalizeText($(element).find("li:first a").text());
    const key = filterKeyMap[title];
    if (!key) return;
    const values = [];
    $(element).find("li a").slice(1).each((index, link) => {
      const name = normalizeText($(link).text());
      if (!name) return;
      const href = $(link).attr("href") || "";
      const value = index === 0 ? "" : getValueFromVodShowHref(href, key);
      values.push({ n: name, v: value });
    });
    if (values.length > 1) {
      filterObj[key] = {
        key,
        name: "",
        init: key === "by" ? "" : "",
        value: values
      };
    }
  });
  return Object.values(filterObj);
}
async function getFilters(host) {
  if (filterCache.host !== host) {
    filterCache = { host, expireAt: 0, value: null };
  }
  if (filterCache.value && filterCache.expireAt > Date.now()) return filterCache.value;
  const result = {};
  await Promise.all(classes.map(async (item) => {
    try {
      const html = await requestText(host, `${host}/vodshow/${item.type_id}-----------.html`);
      const $ = load(html);
      const filters = parseFilterList($);
      if (filters.length) result[item.type_id] = filters;
    } catch (error) {
      console.error(`dbku filter fetch failed ${item.type_id}:`, error.message);
    }
  }));
  filterCache = { host, expireAt: Date.now() + 6 * 60 * 60 * 1e3, value: result };
  return result;
}
function extractCards($, root, host) {
  const scope = root && root.length ? root : $.root();
  const videos = [];
  const seen = new Set();
  scope.find(".myui-vodlist__box").each((_, element) => {
    const box = $(element);
    const link = box.find('a.myui-vodlist__thumb[href*="/voddetail/"]').first();
    const href = link.attr("href") || "";
    const vod_id = href.match(/\/voddetail\/\d+\.html/i) ? href : "";
    const vod_name = normalizeText(link.attr("title") || box.find(".title a").first().text());
    if (!vod_id || !vod_name || seen.has(vod_id)) return;
    seen.add(vod_id);
    videos.push({
      vod_id,
      vod_name,
      vod_pic: absUrl(link.attr("data-original") || link.find("img").attr("data-original") || link.find("img").attr("src") || "", host),
      vod_remarks: normalizeText(link.find(".pic-text").text())
    });
  });
  if (videos.length) return videos;
  scope.find(".myui-vodlist__media li").each((_, element) => {
    const item = $(element);
    const link = item.find('a[href*="/voddetail/"]').first();
    const href = link.attr("href") || "";
    const vod_id = href.match(/\/voddetail\/\d+\.html/i) ? href : "";
    const vod_name = normalizeText(link.attr("title") || item.find(".title a").first().text());
    if (!vod_id || !vod_name || seen.has(vod_id)) return;
    seen.add(vod_id);
    videos.push({
      vod_id,
      vod_name,
      vod_pic: absUrl(item.find("[data-original]").first().attr("data-original") || item.find("img").first().attr("src") || "", host),
      vod_remarks: normalizeText(item.find(".pic-text, .pic-tag").first().text())
    });
  });
  return videos;
}
function pickDetailData($, label) {
  const target = $(".myui-content__detail p.data").filter((_, element) => normalizeText($(element).text()).includes(`${label}：`)).first();
  if (!target.length) return "";
  const clone = target.clone();
  clone.find(".text-muted, .split-line").remove();
  return normalizeText(clone.text().replace(new RegExp(`^${label}[：:]?`), ""));
}
function parsePlaySources($, host) {
  const froms = [];
  const urls = [];
  $('.tab-content [id^="playlist"]').each((index, element) => {
    const episodes = [];
    $(element).find('a[href*="/vodplay/"]').each((_, link) => {
      const name = normalizeText($(link).text());
      const href = $(link).attr("href") || "";
      if (!name || !href) return;
      episodes.push(`${name}$${absUrl(href, host)}`);
    });
    if (!episodes.length) return;
    froms.push(index === 0 ? "独播库" : `独播库${index + 1}`);
    urls.push(episodes.join("#"));
  });
  if (!urls.length) {
    const episodes = [];
    $('a[href*="/vodplay/"]').each((_, link) => {
      const name = normalizeText($(link).text());
      const href = $(link).attr("href") || "";
      if (!name || !href || !/第|正片|HD|全集|期|集/i.test(name)) return;
      episodes.push(`${name}$${absUrl(href, host)}`);
    });
    if (episodes.length) {
      froms.push("独播库");
      urls.push([...new Set(episodes)].join("#"));
    }
  }
  return { playFrom: froms.join("$$$"), playUrl: urls.join("$$$") };
}
async function init(_inReq, _outResp) {
  return {};
}
async function home(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  return {
    class: classes,
    filters: await getFilters(host)
  };
}
async function category(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const tid = String(inReq.body?.id || "1").trim();
  let page = Number.parseInt(inReq.body?.page || 1, 10);
  if (!page || page < 1) page = 1;
  const extend = inReq.body?.filters || {};
  const reqUrl = buildVodShowUrl(host, tid, page, extend);
  const html = await requestText(host, reqUrl);
  const $ = load(html);
  const videos = extractCards($, $("#content-container").first(), host);
  const pageText = normalizeText($(".myui-page").first().text());
  const pageCount = Number.parseInt(pageText.match(/\d+\s*\/\s*(\d+)/)?.[1] || "", 10);
  const hasMore = $(".myui-page a").filter((_, a) => normalizeText($(a).text()) === "下一页").length > 0;
  return {
    page,
    pagecount: pageCount || (hasMore ? page + 1 : page),
    limit: 48,
    total: (pageCount || (hasMore ? page + 1 : page)) * 48,
    list: videos
  };
}
async function detail(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const ids = !Array.isArray(inReq.body?.id) ? [inReq.body?.id] : inReq.body.id;
  const videos = [];
  for (const id of ids) {
    const detailUrl = relocateSiteUrl(id, host);
    if (!detailUrl) continue;
    const html = await requestText(host, detailUrl);
    const $ = load(html);
    const play2 = parsePlaySources($, host);
    videos.push({
      vod_id: String(id || ""),
      vod_name: normalizeText($(".myui-content__detail h1.title").first().text() || $("title").text().replace(/线上看[\s\S]*$/i, "")),
      vod_pic: absUrl($(".myui-content__thumb img").first().attr("data-original") || $("meta[property='og:image']").attr("content") || "", host),
      type_name: pickDetailData($, "分类"),
      vod_year: pickDetailData($, "年份"),
      vod_area: pickDetailData($, "地区"),
      vod_remarks: normalizeText($('.myui-content__detail .data:contains("更新") .text-red').first().text()),
      vod_actor: pickDetailData($, "主演"),
      vod_director: pickDetailData($, "导演"),
      vod_content: normalizeText($("#desc .data p").first().text() || $("#desc .sketch").first().text()),
      vod_play_from: play2.playFrom,
      vod_play_url: play2.playUrl
    });
  }
  return { list: videos };
}
async function play(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const playId = String(inReq.body?.id || "").trim();
  if (!playId) return { parse: 1, url: "" };
  const pageUrl = relocateSiteUrl(playId, host);
  try {
    const html = await requestText(host, pageUrl, { referer: pageUrl });
    const playerData = extractPlayerData(html);
    const rawUrl = decodePlayerUrl(playerData);
    if (isDirectMediaUrl(rawUrl)) {
      return {
        parse: 0,
        url: rawUrl,
        header: requestHeaders(host, pageUrl)
      };
    }
    return {
      parse: 1,
      url: rawUrl || pageUrl,
      header: requestHeaders(host, pageUrl)
    };
  } catch (error) {
    console.error("dbku play failed:", error.message);
    return { parse: 1, url: pageUrl, header: requestHeaders(host, pageUrl) };
  }
}
async function search(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const wd = normalizeText(inReq.body?.wd || "");
  let page = Number.parseInt(inReq.body?.page || 1, 10);
  if (!page || page < 1) page = 1;
  if (!wd) return { page, pagecount: page, list: [] };
  const reqUrl = `${host}/vodsearch/-------------.html?wd=${encodeURIComponent(wd)}&page=${page}`;
  const html = await requestText(host, reqUrl);
  const $ = load(html);
  const videos = extractCards($, $("#content-container").first(), host);
  const pageText = normalizeText($(".myui-page").first().text());
  const pageCount = Number.parseInt(pageText.match(/\d+\s*\/\s*(\d+)/)?.[1] || "", 10);
  const hasMore = $(".myui-page a").filter((_, a) => normalizeText($(a).text()) === "下一页").length > 0;
  return {
    page,
    pagecount: pageCount || (hasMore ? page + 1 : page),
    list: videos
  };
}
var dbku_default = {
  meta: {
    key: "dbku",
    name: "独播库",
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
module.exports = dbku_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
