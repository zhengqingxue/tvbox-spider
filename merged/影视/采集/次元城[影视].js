// @name 次元城
// @author
// @description OmniBox 影视源（key: ciyuancheng）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/次元城[影视].js

/**
 * 次元城（key: ciyuancheng）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/次元城.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：CIYUANCHENG_URLS=地址1,地址2（覆盖站点默认地址）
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
var DEFAULT_URL = "https://www.cycani.org";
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
function normalizeSetting(value) {
  return {
    url: normalizeUrl(value?.url),
    username: String(value?.username || "").trim(),
    password: String(value?.password || "")
  };
}
var getSettingCache = async (server) => normalizeSetting(
  await server.db.getObjectDefault("/ciyuancheng", {})
);
var getUrlCache = async (server) => (await getSettingCache(server)).url;
var UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36";
var PAGE_LIMIT = 24;
var SECTION_LIMIT = 100;
var sessions = new WeakMap();
function normalizeText(value) {
  return String(value || "").replace(/&nbsp;/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
function positiveInt(value, fallback = 1) {
  const number = Number.parseInt(value, 10);
  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}
function absoluteUrl(value, host) {
  if (!value) return "";
  try {
    const url = new URL(String(value), host);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}
async function api(host, path, { query, body, token } = {}) {
  const url = new URL("/api" + path, host);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== void 0 && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  const options = {
    headers: {
      "User-Agent": UA,
      Accept: "application/json",
      Referer: host + "/",
      "x-app-name": "cyc_web",
      "x-app-version": "cycweb",
      "x-time-zone": "Asia/Shanghai",
      ...token ? { Authorization: token } : {}
    },
    timeout: 15e3,
    maxContentLength: 3 * 1024 * 1024,
    maxRedirects: token || body ? 0 : 5,
    validateStatus: () => true
  };
  let response;
  try {
    response = body === void 0 ? await req_default.get(url.href, options) : await req_default.post(url.href, body, options);
  } catch {
    throw new Error("次元城请求失败，请检查网络或域名");
  }
  let payload = response.data;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      throw new Error("次元城接口未返回有效 JSON");
    }
  }
  if (!payload || typeof payload !== "object" || !Object.hasOwn(payload, "code")) {
    throw new Error("次元城接口未返回有效 JSON");
  }
  const code = Number(payload.code);
  if (response.status < 200 || response.status >= 300 || code !== 0) {
    const authFailed = response.status === 401 || [401, 1001, 1002].includes(code);
    throw Object.assign(new Error(authFailed ? "次元城登录已失效" : "次元城接口请求失败（HTTP " + response.status + "，code " + code + "）"), {
      authFailed
    });
  }
  return payload.data;
}
function toVod(item, host) {
  const id = String(item?.video_id ?? item?.id ?? "");
  const name = normalizeText(item?.title);
  if (!/^\d+$/.test(id) || !name) return null;
  return {
    vod_id: id,
    vod_name: name,
    vod_pic: absoluteUrl(item.cover_url, host),
    vod_remarks: normalizeText(item.remarks)
  };
}
function pageResult(data, host, requestedPage) {
  const list = (Array.isArray(data?.list) ? data.list : []).map((item) => toVod(item, host)).filter(Boolean);
  const page = positiveInt(data?.pager?.page, requestedPage);
  const limit = positiveInt(data?.pager?.page_size, PAGE_LIMIT);
  const count = Number(data?.pager?.total);
  const total = Number.isFinite(count) && count >= 0 ? count : list.length;
  return { page, pagecount: Math.max(1, Math.ceil(total / limit)), limit, total, list };
}
function zoneFilters(zone) {
  const filters = [];
  for (const [key, field, name] of [
    ["tag", "categories", "题材"],
    ["area", "areas", "地区"],
    ["language", "languages", "语言"],
    ["year", "years", "年份"]
  ]) {
    const values = Array.isArray(zone.filters?.[field]) ? zone.filters[field] : [];
    const options = [...new Set(values.map(normalizeText))].filter((value) => value && value !== "分类资源不代表全部资源" && value !== "全部");
    if (options.length) filters.push({ key, name, init: "", value: [{ n: "全部", v: "" }, ...options.map((value) => ({ n: value, v: value }))] });
  }
  filters.push({ key: "order_by", name: "排序", init: "update_time", value: [
    { n: "更新时间", v: "update_time" },
    { n: "热度", v: "hits" },
    { n: "评分", v: "score" }
  ] });
  return filters;
}
async function recommendations(host) {
  const data = await api(host, "/index/recommend");
  const seen = new Set();
  return (Array.isArray(data?.list) ? data.list : []).flatMap((group) => group?.videos || []).map((item) => toVod(item, host)).filter((item) => {
    if (!item || seen.has(item.vod_id)) return false;
    seen.add(item.vod_id);
    return true;
  }).slice(0, PAGE_LIMIT);
}
async function home(inReq) {
  const host = await getUrlCache(inReq.server);
  const [data, list] = await Promise.all([
    api(host, "/video-zones"),
    recommendations(host).catch(() => [])
  ]);
  const classes = [];
  const filters = {};
  for (const zone of Array.isArray(data?.list) ? data.list : []) {
    if (!zone?.id || !zone.name) continue;
    const id = String(zone.id);
    classes.push({ type_id: id, type_name: normalizeText(zone.name) });
    filters[id] = zoneFilters(zone);
  }
  return { class: classes, filters, list };
}
async function homeVod(inReq) {
  return { list: await recommendations(await getUrlCache(inReq.server)) };
}
async function category(inReq) {
  const host = await getUrlCache(inReq.server);
  const body = inReq.body || {};
  const id = String(body.id || "1");
  const page = positiveInt(body.page);
  const filters = body.filters || body.extend || body.ext || {};
  const order = filters.order_by || filters.by || filters.sort || "update_time";
  const data = await api(host, "/videos", { query: {
    page,
    page_size: PAGE_LIMIT,
    zone_id: { 20: "1", 21: "2" }[id] || id,
    tag: filters.tag || filters.class,
    year: filters.year,
    area: filters.area,
    language: filters.language,
    order_by: order === "time" ? "update_time" : order
  } });
  return pageResult(data, host, page);
}
async function search(inReq) {
  const page = positiveInt(inReq.body?.page);
  const keyword = String(inReq.body?.wd || "").trim();
  if (!keyword) return { page, pagecount: 1, limit: PAGE_LIMIT, total: 0, list: [] };
  const host = await getUrlCache(inReq.server);
  const data = await api(host, "/videos/search", { query: { q: keyword, page, page_size: PAGE_LIMIT } });
  return pageResult(data, host, page);
}
function playLabel(value) {
  return normalizeText(value).replace(/[$#]/g, " ").trim();
}
async function sections(host, videoId, code) {
  const episodes = [];
  const seen = new Set();
  for (let page = 1; ; page++) {
    const data = await api(host, "/videos/" + videoId + "/sections", { query: { player_code: code, page, page_size: SECTION_LIMIT } });
    const rows = Array.isArray(data?.list) ? data.list : [];
    let added = 0;
    for (const item of rows) {
      const id = String(item?.id || "");
      if (!/^\d+$/.test(id) || seen.has(id)) continue;
      seen.add(id);
      added++;
      episodes.push((playLabel(item.title) || "第" + (episodes.length + 1) + "集") + "$section:" + id);
    }
    const limit = positiveInt(data?.pager?.page_size, SECTION_LIMIT);
    const total = Number(data?.pager?.total);
    if (!added || (Number.isFinite(total) ? page * limit >= total : rows.length < limit)) break;
  }
  return episodes;
}
async function detail(inReq) {
  const host = await getUrlCache(inReq.server);
  const ids = Array.isArray(inReq.body?.id) ? inReq.body.id : [inReq.body?.id];
  const list = [];
  for (const raw of ids.filter(Boolean)) {
    let id = String(raw).trim();
    try {
      id = String(JSON.parse(id)?.id || id);
    } catch {
    }
    if (!/^\d+$/.test(id)) continue;
    const data = await api(host, "/videos/" + id);
    const vod = toVod(data, host);
    if (!vod) continue;
    const sources = Array.isArray(data.play_from) ? data.play_from : [];
    const lines = await Promise.all(sources.filter((item) => item?.code).map(async (item, index) => ({
      name: playLabel(item.title) || "CYC_" + (index + 1),
      episodes: await sections(host, id, item.code)
    })));
    const available = lines.filter((line) => line.episodes.length);
    const textList = (value) => Array.isArray(value) ? value.map(normalizeText).filter(Boolean).join(",") : normalizeText(value);
    list.push({
      ...vod,
      vod_year: String(data.year || ""),
      vod_area: normalizeText(data.area),
      type_name: textList(data.categories),
      vod_actor: textList(data.actor),
      vod_director: textList(data.director),
      vod_content: normalizeText(data.description),
      vod_play_from: available.map((line) => line.name).join("$$$"),
      vod_play_url: available.map((line) => line.episodes.join("#")).join("$$$")
    });
  }
  return { list };
}
async function sessionFor(server) {
  const setting = await getSettingCache(server);
  let state = sessions.get(server);
  if (!state || ["url", "username", "password"].some((key) => state.setting[key] !== setting[key])) {
    state = { setting, token: "", loginPromise: null };
    sessions.set(server, state);
  }
  return state;
}
async function login(state) {
  if (state.token) return state.token;
  const { url, username, password } = state.setting;
  if (!username || !password) throw new Error("次元城播放需要登录，请在站源设置中填写账号和密码");
  if (!state.loginPromise) {
    state.loginPromise = (async () => {
      let data;
      try {
        data = await api(url, "/auth/login", { body: { username, password } });
      } catch {
        throw new Error("次元城登录失败，请检查账号、密码或网络");
      }
      if (typeof data?.token !== "string" || !data.token.trim()) throw new Error("次元城登录未返回有效令牌");
      state.token = data.token.trim();
      return state.token;
    })().finally(() => {
      state.loginPromise = null;
    });
  }
  return state.loginPromise;
}
async function play(inReq) {
  const match = String(inReq.body?.id || "").match(/^section:([1-9]\d*)$/);
  if (!match) throw new Error("次元城播放信息已更新，请刷新详情后重试");
  const state = await sessionFor(inReq.server);
  const token = await login(state);
  const path = "/v2/sections/" + match[1] + "/play-url";
  let data;
  try {
    data = await api(state.setting.url, path, { token });
  } catch (error) {
    if (!error.authFailed) throw error;
    if (state.token === token) state.token = "";
    data = await api(state.setting.url, path, { token: await login(state) });
  }
  const url = String(data?.url || "").trim();
  if (!/^https?:\/\//i.test(url) || !absoluteUrl(url, state.setting.url)) throw new Error("次元城未返回有效播放地址");
  return { parse: 0, jx: 0, url, header: { "User-Agent": UA, Referer: state.setting.url + "/" } };
}
var ciyuancheng_default = {
  meta: { key: "ciyuancheng", name: "次元城", type: 3 },
  api: async (fastify) => {
    fastify.post("/init", async () => ({}));
    fastify.post("/home", home);
    fastify.post("/homeVod", homeVod);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
  },
  check: getUrlCache
};
module.exports = ciyuancheng_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
