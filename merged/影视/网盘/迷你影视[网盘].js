// @name 迷你影视
// @author
// @description OmniBox 影视源（key: miniyingshi）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/迷你影视[网盘].js

/**
 * 迷你影视（key: miniyingshi）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/迷你影视.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：MINIYINGSHI_URLS=地址1,地址2（覆盖站点默认地址）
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
const { init, detail: panDetail, play, proxy, getPanInfos } = __requireShim("@catpaw/pan");
var DEFAULT_URL = "https://www.miniyingshi.com";
function normalizeUrl(value) {
  const raw = String(value || "").trim() || DEFAULT_URL;
  let url;
  try {
    url = new URL(raw.includes("://") ? raw : "https://" + raw);
  } catch {
  }
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw Object.assign(new Error("请输入有效的迷你影视域名"), { statusCode: 400 });
  }
  return url.origin;
}
var getSettingCache = async (server) => {
  const setting = await server.db.getObjectDefault("/miniyingshi", {}) || {};
  return { url: normalizeUrl(setting.url), username: String(setting.username || "").trim(), password: String(setting.password || "") };
};
var getUrlCache = async (server) => (await getSettingCache(server)).url;
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
var CLASSES = [{ type_id: "1", type_name: "电影" }, { type_id: "2", type_name: "剧集" }, { type_id: "4", type_name: "综艺" }, { type_id: "3", type_name: "动漫" }];
var PROVIDERS = { 1: "xunlei", 2: "baidu", 3: "quark", 4: "ali", 5: "uc", 6: "123", 7: "115", 8: "tianyi", 9: "guangyapan" };
var SORTS = [["updated", "最近更新"], ["added", "最新收录"], ["released", "上映时间"], ["hot", "热度"], ["doubanScore", "豆瓣评分"], ["netdisk", "网盘最多"]];
var PREFIX = "miniyingshi:";
var GROUP_SIZE = 30;
var sessions = new WeakMap();
var text = (value) => String(value ?? "").trim();
var pageOf = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 1;
var validId = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(value);
var emptyPage = (page) => ({ page, pagecount: 1, list: [] });
var fail = (message) => new Error("迷你影视：" + message);
var encode = (value) => PREFIX + Buffer.from(JSON.stringify(value)).toString("base64url");
function decode(value) {
  if (typeof value !== "string" || !value.startsWith(PREFIX) || value.length > 16384) return null;
  try {
    const result = JSON.parse(Buffer.from(value.slice(PREFIX.length), "base64url").toString());
    return result && validId(result.id) && ["video", "group", "resource"].includes(result.kind) ? result : null;
  } catch {
    return null;
  }
}
function checked(response) {
  const code = response.data?.code;
  if (response.status === 401 || code === -2) throw fail("登录已失效，请检查站源设置中的邮箱和密码");
  if (code === 82008) throw fail("邮箱或密码错误");
  if (response.status === 429 || [82010, 83502, 89e3, 89001, 89006].includes(code)) throw fail("访问次数受限，请稍后重试");
  if (response.status !== 200 || code !== 0 || response.data?.data == null) {
    throw fail("接口请求失败（" + (Number.isFinite(code) ? code : "HTTP " + response.status) + "）");
  }
  return response.data.data;
}
function createSession(setting) {
  const cookies = new Map(), cache = new Map();
  let gatePending, authPending, loggedIn = false, authVersion = 0;
  const cookieHeader = (path) => [...cookies.values()].filter((cookie) => cookie.expires > Date.now() && (!cookie.secure || setting.url.startsWith("https:")) && (path === cookie.path || path.startsWith(cookie.path) && (cookie.path.endsWith("/") || path[cookie.path.length] === "/"))).sort((a, b) => b.path.length - a.path.length).map((cookie) => cookie.name + "=" + cookie.value).join("; ");
  async function send(path, body) {
    const url = new URL(setting.url + "/api" + path);
    let response;
    try {
      response = await req_default.request({
        url: url.href,
        method: body === void 0 ? "GET" : "POST",
        data: body,
        headers: {
          "User-Agent": UA,
          Accept: "application/json",
          Origin: setting.url,
          Referer: setting.url + "/",
          "Content-Type": "application/json",
          Cookie: cookieHeader(url.pathname)
        },
        timeout: 15e3,
        maxRedirects: 0,
        maxContentLength: 4 * 1024 * 1024,
        validateStatus: () => true
      });
    } catch {
      throw fail("网络请求失败，请稍后重试");
    }
    const rawCookies = response.headers?.["set-cookie"];
    for (const raw of Array.isArray(rawCookies) ? rawCookies : rawCookies ? [rawCookies] : []) {
      const parts = raw.split(";").map(text), at = parts[0].indexOf("=");
      if (at < 1) continue;
      const attrs = Object.fromEntries(parts.slice(1).map((part) => {
        const i = part.indexOf("=");
        return [part.slice(0, i < 0 ? void 0 : i).toLowerCase(), i < 0 ? true : part.slice(i + 1)];
      }));
      const domain = String(attrs.domain || url.hostname).replace(/^\./, "").toLowerCase();
      if (url.hostname !== domain && !url.hostname.endsWith("." + domain)) continue;
      const name = parts[0].slice(0, at), value = parts[0].slice(at + 1);
      const cookiePath = String(attrs.path || "").startsWith("/") ? attrs.path : url.pathname.slice(0, url.pathname.lastIndexOf("/")) || "/";
      const age = Number(attrs["max-age"]), expiry = Date.parse(attrs.expires);
      const expires = attrs["max-age"] != null && Number.isFinite(age) ? Date.now() + age * 1e3 : Number.isFinite(expiry) ? expiry : Infinity;
      const key = name + "\n" + cookiePath;
      if (!value || expires <= Date.now()) cookies.delete(key);
      else cookies.set(key, { name, value, path: cookiePath, expires, secure: !!attrs.secure });
    }
    if (typeof response.data === "string") {
      try {
        response.data = JSON.parse(response.data);
      } catch {
        response.data = null;
      }
    }
    return response;
  }
  async function request(path, body) {
    let response = await send(path, body);
    if (response.status === 403 && response.headers?.["x-mys-gate"] === "required") {
      gatePending ??= send("/gate", {}).then((result) => {
        if (result.status !== 200 || result.data?.code !== 0) throw fail("站点访问验证失败");
      }).finally(() => {
        gatePending = void 0;
      });
      await gatePending;
      response = await send(path, body);
    }
    return response;
  }
  async function authenticate(renew = false) {
    if (!renew && loggedIn) return;
    if (authPending) return authPending;
    authPending = (async () => {
      if (renew && cookieHeader("/api/auth/refresh").includes("mys_rt=")) {
        const refreshed = await request("/auth/refresh", {});
        if (refreshed.status === 200 && refreshed.data?.code === 0) {
          loggedIn = true;
          authVersion++;
          return;
        }
        if (refreshed.status !== 401 && ![-2, 82007, 82011, 82012].includes(refreshed.data?.code)) checked(refreshed);
      }
      loggedIn = false;
      if (!setting.username || !setting.password) throw fail("请在站源设置中填写登录邮箱和密码");
      checked(await request("/auth/login", { email: setting.username, password: setting.password }));
      loggedIn = true;
      authVersion++;
    })();
    try {
      await authPending;
    } finally {
      authPending = void 0;
    }
  }
  async function api(path, auth = false) {
    if (auth) await authenticate();
    const version = authVersion;
    let response = await request(path);
    if (response.status === 401 || response.data?.code === -2) {
      if (version === authVersion) await authenticate(true);
      response = await request(path);
    }
    return checked(response);
  }
  async function cached(path) {
    const existing = cache.get(path);
    if (existing?.expires > Date.now()) return existing.promise;
    const entry = { expires: Date.now() + 5 * 60 * 1e3 };
    entry.promise = api(path).catch((error) => {
      if (cache.get(path) === entry) cache.delete(path);
      throw error;
    });
    cache.set(path, entry);
    while (cache.size > 40) cache.delete(cache.keys().next().value);
    return entry.promise;
  }
  return { api, cached };
}
async function session(server) {
  const setting = await getSettingCache(server), key = JSON.stringify(setting);
  let current = sessions.get(server);
  if (current?.key !== key) {
    current = { key, ...createSession(setting) };
    sessions.set(server, current);
  }
  return current;
}
function videoItem(item) {
  const name = text(item.seriesLabel || item.title) + (!item.seriesLabel && item.mediaType !== 1 && Number(item.seasonNumber) > 0 ? " 第" + item.seasonNumber + "季" : "");
  const id = encode({ kind: "video", id: item.id, name, pic: text(item.posterThumbURL) });
  return {
    vod_id: id,
    vod_name: name,
    vod_pic: text(item.posterThumbURL),
    vod_remarks: [item.year, Number(item.netdiskShareCount) > 0 ? "网盘 " + item.netdiskShareCount + " 条" : "暂无网盘"].filter(Boolean).join(" / "),
    vod_tag: "folder",
    type_id: "pan_video",
    type_name: "网盘分组",
    cate: { id, name }
  };
}
function listing(data, page) {
  const pagination = data.pagination || {}, size = Number(pagination.size) || 42;
  const total = Number.isFinite(pagination.total) ? pagination.total : void 0;
  const pagecount = total !== void 0 ? Math.max(1, Math.ceil(total / size)) : page + (pagination.hasMore ? 1 : 0);
  return {
    page,
    pagecount: Math.min(50, pagecount),
    limit: size,
    ...total !== void 0 ? { total } : {},
    list: (Array.isArray(data.list) ? data.list : []).filter((item) => validId(item?.id)).map(videoItem)
  };
}
async function home(inReq) {
  const current = await session(inReq.server), tags = await current.cached("/tags");
  const values = (rows) => [{ n: "全部", v: "" }, ...(rows || []).filter((row) => validId(row.id)).map((row) => ({ n: row.name, v: row.id }))];
  const currentYear = (new Date()).getFullYear();
  const years = Array.from({ length: Math.max(1, currentYear - 2019) }, (_, index) => String(currentYear - index));
  const filters = Object.fromEntries(CLASSES.map((item) => [item.type_id, [
    { key: "genre", name: "", value: values(tags.genres?.filter((tag) => tag.mediaTypeMask & 1 << Number(item.type_id) - 1)) },
    { key: "region", name: "", value: values(tags.regions) },
    { key: "year", name: "", value: [{ n: "全部", v: "" }, ...years.map((year) => ({ n: year, v: year })), ...["2010s", "2000s", "1990s", "1980s"].map((year) => ({ n: year.slice(0, 4) + "年代", v: year })), { n: "更早", v: "earlier" }] },
    { key: "language", name: "", value: values(tags.languages) },
    { key: "sort", name: "", init: "updated", value: SORTS.map(([v, n]) => ({ n, v })) },
    { key: "resource", name: "", init: "1", value: [{ n: "有资源", v: "1" }, { n: "全部", v: "0" }] }
  ]]));
  return { class: CLASSES.map((item) => ({ ...item })), filters };
}
async function groups(current, video) {
  const data = await current.cached("/titles/" + video.id + "/netdisk-shares"), grouped = new Map();
  for (const item of Array.isArray(data.list) ? data.list : []) {
    const panKey = PROVIDERS[item.provider];
    if (!panKey || !validId(item.id) || globalThis.getPanEnabled && !globalThis.getPanEnabled(panKey)) continue;
    if (!grouped.has(panKey)) grouped.set(panKey, new Map());
    grouped.get(panKey).set(item.id, item);
  }
  const pans = getPanInfos(), order = Array.isArray(globalThis.Pans) ? globalThis.Pans.map((pan) => pan.key) : pans.map((pan) => pan.key);
  return [...grouped].map(([key, items]) => ({ pan: pans.find((pan) => pan.key === key), items: [...items.values()] })).filter((group) => group.pan).sort((a, b) => (order.includes(a.pan.key) ? order.indexOf(a.pan.key) : 999) - (order.includes(b.pan.key) ? order.indexOf(b.pan.key) : 999));
}
async function category(inReq) {
  const body = inReq.body || {}, page = pageOf(body.page), route = decode(body.id);
  if (route && ["video", "group"].includes(route.kind)) {
    if (route.kind === "video" && page > 1) return emptyPage(page);
    const all = await groups(await session(inReq.server), route);
    if (route.kind === "video") return { page: 1, pagecount: 1, list: all.map(({ pan, items: items2 }) => {
      const id = encode({ ...route, kind: "group", panKey: pan.key });
      return {
        vod_id: id,
        vod_name: pan.name,
        vod_pic: pan.pic,
        vod_remarks: items2.length + "条资源",
        vod_tag: "folder",
        type_id: "pan_category",
        type_name: "网盘分组",
        panType: pan.key,
        cate: { id, name: pan.name }
      };
    }) };
    const hit = all.find((group) => group.pan.key === route.panKey), items = hit?.items || [];
    return {
      page,
      pagecount: Math.max(1, Math.ceil(items.length / GROUP_SIZE)),
      limit: GROUP_SIZE,
      total: items.length,
      list: items.slice((page - 1) * GROUP_SIZE, page * GROUP_SIZE).map((item) => ({
        vod_id: encode({ kind: "resource", id: item.id, titleId: route.id, panKey: route.panKey, name: text(item.title) || route.name, pic: route.pic }),
        vod_name: text(item.title) || route.name,
        vod_pic: route.pic || hit.pan.pic,
        vod_remarks: hit.pan.name
      }))
    };
  }
  if (!CLASSES.some((item) => item.type_id === String(body.id)) || page > 50) return emptyPage(page);
  const f = body.filters || {}, query = new URLSearchParams({ mediaType: String(body.id), page: String(page), sort: SORTS.some(([key]) => key === f.sort) ? f.sort : "updated" });
  for (const [key, upstream] of [["genre", "genres"], ["region", "regions"], ["language", "languages"]]) if (validId(f[key])) query.set(upstream, f[key]);
  const year = text(f.year);
  if (/^\d{4}$/.test(year)) {
    query.set("yearFrom", year);
    query.set("yearTo", year);
  } else if (/^\d{4}s$/.test(year)) {
    query.set("yearFrom", year.slice(0, 4));
    query.set("yearTo", String(Number(year.slice(0, 4)) + 9));
  } else if (year === "earlier") query.set("yearTo", "1979");
  if (f.resource !== "0") query.set("hasResource", "true");
  return listing(await (await session(inReq.server)).api("/titles?" + query), page);
}
async function search(inReq) {
  const page = pageOf(inReq.body?.page), wd = text(inReq.body?.wd);
  if (!wd || page > 50) return emptyPage(page);
  return listing(await (await session(inReq.server)).api("/search/titles?" + new URLSearchParams({ q: wd, page: String(page) })), page);
}
async function detail(inReq) {
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id], list = [];
  for (const id of ids) {
    const resource = decode(id), pan = getPanInfos().find((pan2) => pan2.key === resource?.panKey);
    if (resource?.kind !== "resource" || !pan) continue;
    const credential = await (await session(inReq.server)).api("/netdisk-shares/" + resource.id + "/credential", true);
    let url;
    try {
      url = new URL(credential.shareURL);
    } catch {
      throw fail("分享链接无效");
    }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || !pan.validator(url.href)) throw fail("分享链接与网盘类型不匹配");
    const code = text(credential.accessCode);
    if (code && ["baidu", "123", "115", "xunlei"].includes(pan.key)) url.searchParams.set(pan.key === "115" ? "password" : "pwd", code);
    const shareUrl = url.href + (code && pan.key === "tianyi" ? " 访问码:" + code : "");
    const parsed = await panDetail([shareUrl], inReq);
    list.push({
      vod_id: id,
      vod_name: text(resource.name),
      vod_pic: text(resource.pic) || pan.pic,
      vod_play_from: parsed.froms,
      vod_play_url: parsed.urls,
      vod_links: parsed.links
    });
  }
  return { list };
}
var miniyingshi_default = {
  meta: { key: "miniyingshi", name: "迷你影视", type: 3 },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/search", search);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.get("/proxy/:site/:what/:flag/:shareId/:fileId/:end", proxy);
  },
  check: getUrlCache
};
module.exports = miniyingshi_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
