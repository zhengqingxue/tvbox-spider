// @name 咖啡
// @author
// @description OmniBox 影视源（key: kafei）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/咖啡[影视].js

/**
 * 咖啡（key: kafei）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/咖啡.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：KAFEI_URLS=地址1,地址2（覆盖站点默认地址）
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
var DEFAULT_URL = "https://kafeizhibo.cc";
function normalizeUrl(value) {
  let text2 = String(value || "").trim();
  if (!text2) return DEFAULT_URL;
  if (!/^https?:\/\//i.test(text2)) text2 = `https://${text2}`;
  try {
    const url = new URL(text2);
    return ["http:", "https:"].includes(url.protocol) && url.hostname ? url.origin : DEFAULT_URL;
  } catch {
    return DEFAULT_URL;
  }
}
var getUrlCache = async (server) => {
  const obj = await server.db.getObjectDefault("/kafei", {});
  return normalizeUrl(obj?.url || DEFAULT_URL);
};
var DEFAULT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
var LIVE_ID_PREFIX = "live:";
var SCHEDULE_ID_PREFIX = "schedule:";
var MEDIA_URL_RE = /\.(m3u8|mp4|mkv|flv|avi|webm|mov)(?:[?#]|$)/i;
var CATEGORIES = [
  { type_id: "schedule", type_name: "赛程" },
  { type_id: "live", type_name: "直播" },
  { type_id: "replay", type_name: "录播" }
];
var LIVE_TYPE_VALUES = [
  { n: "全部", v: "all" },
  { n: "热门", v: "hot" },
  { n: "足球", v: "1" },
  { n: "篮球", v: "2" },
  { n: "网球", v: "3" },
  { n: "台球", v: "19" }
];
var REPLAY_TYPE_VALUES = [
  { n: "全部", v: "all" },
  { n: "热门", v: "hot" },
  { n: "NBA", v: "nba" },
  { n: "足球", v: "1" },
  { n: "篮球", v: "2" }
];
var SCHEDULE_TYPE_VALUES = [
  { n: "全部", v: "all" },
  { n: "热门", v: "hot" },
  { n: "足球", v: "1" },
  { n: "篮球", v: "2" },
  { n: "网球", v: "3" },
  { n: "台球", v: "19" }
];
var FILTERS = {
  live: [
    {
      key: "type",
      name: "",
      init: "all",
      value: LIVE_TYPE_VALUES
    }
  ],
  replay: [
    {
      key: "type",
      name: "",
      init: "all",
      value: REPLAY_TYPE_VALUES
    }
  ],
  schedule: [
    {
      key: "type",
      name: "",
      init: "all",
      value: SCHEDULE_TYPE_VALUES
    }
  ]
};
var siteStates = new Map();
function stateFor(host) {
  if (!siteStates.has(host)) siteStates.set(host, { scheduleItemCache: new Map() });
  return siteStates.get(host);
}
function text(value) {
  return String(value == null ? "" : value).trim();
}
function hasText(value) {
  return value !== void 0 && value !== null && text(value) !== "";
}
function normalizeUrl2(value = "", host) {
  const raw = text(value);
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  try {
    return new URL(raw, host).toString();
  } catch (_) {
    return raw;
  }
}
function normalizePlayUrl(value = "", host) {
  const raw = text(value);
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  if (raw.startsWith("/")) return normalizeUrl2(raw, host);
  if (/^[\w.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(raw)) return `https://${raw}`;
  return raw;
}
function isHttpUrl(value = "") {
  return /^https?:\/\//i.test(text(value));
}
function isDirectMediaUrl(value = "") {
  return MEDIA_URL_RE.test(text(value));
}
function pickImage(item = {}, host) {
  const cover = normalizeUrl2(item.cover_image, host);
  if (cover && !cover.includes("default_cover")) return cover;
  return normalizeUrl2(item.home_team_logo, host) || normalizeUrl2(item.away_team_logo, host) || cover;
}
function pickLiveImage(item = {}, host) {
  return normalizeUrl2(item.screenshot, host) || pickImage(item.match_info || item, host) || normalizeUrl2(item.avatar, host) || pickImage(item, host);
}
function formatScore(item = {}) {
  if (!hasText(item.home_score) || !hasText(item.away_score)) return "";
  return `${text(item.home_score)} - ${text(item.away_score)}`;
}
function formatMatchTitle(item = {}) {
  const home2 = text(item.home_team);
  const away = text(item.away_team);
  const league = text(item.league_name);
  const fallback = text(item.match_name || item.title || item.name || (item.match_id ?? item.id));
  const teams = home2 && away ? `${home2} vs ${away}` : home2 || away || fallback || "赛事录像";
  return league ? `${teams} (${league})` : teams;
}
function formatStatus(value = "") {
  const status = text(value).toLowerCase();
  const map = {
    live: "直播中",
    online: "在线",
    finished: "已结束",
    upcoming: "未开始"
  };
  return map[status] || text(value);
}
function formatScheduleTime(value = "") {
  const raw = text(value);
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2})/);
  if (match) {
    return {
      time: match[4],
      date: `${match[2]}-${match[3]}`
    };
  }
  return { time: raw, date: "" };
}
function extractList(data = {}) {
  const payload = data.data ?? data;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.list)) return payload.list;
  if (Array.isArray(payload?.records)) return payload.records;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
}
function extractTotal(data = {}) {
  const payload = data.data ?? data;
  const candidates = [payload?.total, payload?.count, data?.total, data?.count];
  for (const value of candidates) {
    const n = Number.parseInt(value, 10);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}
function buildPageResult(page, pageSize, list, total = null) {
  const knownTotal = Number.isFinite(total) ? total : null;
  return {
    page,
    pagecount: knownTotal === null ? page + (list.length >= pageSize ? 1 : 0) : Math.max(page, Math.ceil(knownTotal / pageSize)),
    limit: pageSize,
    total: knownTotal === null ? (page - 1) * pageSize + list.length + (list.length >= pageSize ? 1 : 0) : knownTotal,
    list
  };
}
async function requestJson(host, path, params = {}) {
  const url = path.startsWith("http") ? path : `${host}/api/v1${path}`;
  const resp = await req_default.get(url, {
    params,
    headers: {
      "User-Agent": DEFAULT_UA,
      Accept: "application/json, text/plain, */*",
      Referer: `${host}/pc/replay`
    },
    timeout: 15e3,
    validateStatus: () => true
  });
  if (resp.status < 200 || resp.status >= 400) {
    throw new Error(`HTTP ${resp.status} @ ${url}`);
  }
  const data = typeof resp.data === "string" ? JSON.parse(resp.data || "{}") : resp.data || {};
  const code = Number(data?.code);
  if (Number.isFinite(code) && code !== 0 && code !== 200) {
    throw new Error(data?.message || data?.msg || `API code=${data.code}`);
  }
  return data;
}
async function fetchRecordings(host, page = 1, size = 30, { league = "", type = "" } = {}) {
  const params = { page, size };
  if (league) {
    params.league = league;
  } else if (type && type !== "all" && type !== "nba") {
    params.type = type;
  }
  return requestJson(host, "/recordings", params);
}
async function fetchLiveAnchors(host, type = "all") {
  return requestJson(host, "/archor", {
    type: type || "all",
    _t: Date.now()
  });
}
async function fetchRoom(host, roomId) {
  return requestJson(host, `/room/${encodeURIComponent(roomId)}`);
}
async function fetchSchedule(host, type = "hot", page = 1, size = 30) {
  return requestJson(host, "/schedule", {
    type: type || "hot",
    page,
    size,
    platform: "pc",
    _t: Date.now()
  });
}
function mapRecording(item = {}, host) {
  const matchId = text(item.match_id ?? item.id);
  const recordingCount = text(item.recording_count);
  const remarks = [
    formatScore(item),
    text(item.start_time),
    recordingCount ? `${recordingCount}个录像` : ""
  ].filter(Boolean);
  return {
    vod_id: matchId,
    vod_name: formatMatchTitle(item),
    vod_pic: pickImage(item, host),
    vod_remarks: remarks.join(" | "),
    type_name: text(item.league_name)
  };
}
function mapLiveAnchor(item = {}, host) {
  const match = item.match_info || item;
  const roomId = text(item.room_id || item.archor?.room_id || item.match_id);
  const status = formatStatus(item.status || match.status);
  const heat = text(item.heat);
  const remarks = [
    status,
    formatScore(item) || formatScore(match),
    heat ? `热度 ${heat}` : ""
  ].filter(Boolean);
  return {
    vod_id: roomId ? `${LIVE_ID_PREFIX}${roomId}` : "",
    vod_name: text(item.title) || formatMatchTitle(match),
    vod_pic: pickLiveImage(item, host),
    vod_remarks: remarks.join(" | "),
    type_name: text(item.league_name || match.league_name)
  };
}
function pickFirstRoomId(item = {}) {
  if (item.archor?.room_id) return text(item.archor.room_id);
  const archors = Array.isArray(item.archors) ? item.archors : [];
  const first = archors.find((archor) => archor?.room_id);
  return text(first?.room_id || item.room_id);
}
function mapScheduleItem(item = {}, host, state) {
  const roomId = pickFirstRoomId(item);
  const matchId = text(item.match_id ?? item.id);
  const vodId = roomId && matchId ? `${SCHEDULE_ID_PREFIX}${matchId}:${roomId}` : "";
  const scheduleTime = formatScheduleTime(item.start_time);
  const remarks = [
    scheduleTime.time || formatStatus(item.status),
    scheduleTime.date,
    formatScore(item),
    item.is_hot ? "热门" : ""
  ].filter(Boolean);
  if (vodId) state.scheduleItemCache.set(vodId, item);
  return {
    vod_id: vodId,
    vod_name: text(item.title) || formatMatchTitle(item),
    vod_pic: pickLiveImage(item, host),
    vod_remarks: remarks.join(" | "),
    type_name: text(item.league_name)
  };
}
function safePlayName(value, fallback) {
  return (text(value) || fallback).replace(/[$#]/g, " ").replace(/\s+/g, " ").trim() || fallback;
}
function buildPlayLine(records = [], fallbackPrefix = "播放", host) {
  return records.map((item, index) => {
    const url = normalizePlayUrl(item.video_url || item.stream_url || item.url || item.play_url, host);
    if (!url) return "";
    const name = safePlayName(item.title || item.name, `${fallbackPrefix}${index + 1}`);
    return `${name}$${encodeURIComponent(url)}`;
  }).filter(Boolean).join("#");
}
function decodePlayId(value = "") {
  const raw = text(value);
  if (!raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch (_) {
    return raw;
  }
}
function resolveReplayUrl(value = "") {
  const match = value.match(/^https?:\/\/hello\.ooo0ooo\.top\/replay\/([a-f\d]+vodsgp(\d+)\/[^?#]+\.m3u8)([?#].*)?$/i);
  if (!match) return value;
  return `https://${match[2]}.vod2.myqcloud.com/${match[1]}${match[3] || ""}`;
}
function liveTypeFromCategoryId(tid = "") {
  const id = text(tid);
  if (id === "live") return "all";
  if (!id.startsWith("live_")) return null;
  return id.slice("live_".length) || "all";
}
function roomMatchFromPayload(payload = {}) {
  const roomInfo = payload.room_info || {};
  const archor = payload.archor || {};
  const teams = payload.teams || {};
  return {
    match_id: roomInfo.match_id || payload.match_id,
    room_id: roomInfo.room_id || archor.room_id,
    title: roomInfo.title || archor.name,
    league_name: roomInfo.league || roomInfo.league_name,
    home_team: teams.home?.name || roomInfo.home_team,
    away_team: teams.away?.name || roomInfo.away_team,
    home_team_logo: teams.home?.logo,
    away_team_logo: teams.away?.logo,
    home_score: roomInfo.home_score ?? payload.home_score,
    away_score: roomInfo.away_score ?? payload.away_score,
    status: payload.status || roomInfo.status || archor.status,
    screenshot: archor.screenshot,
    screenshot_updated_at: archor.screenshot_updated_at,
    avatar: archor.avatar || roomInfo.avatar,
    heat: archor.heat,
    notice: roomInfo.notice || roomInfo.notice_h5
  };
}
function scheduleMatchFromItem(item = {}) {
  return {
    match_id: item.match_id || item.id,
    room_id: pickFirstRoomId(item),
    title: text(item.title) || formatMatchTitle(item),
    league_name: item.league_name,
    home_team: item.home_team || item.homeTeam?.name,
    away_team: item.away_team || item.awayTeam?.name,
    home_team_logo: item.home_team_logo || item.homeTeam?.logo,
    away_team_logo: item.away_team_logo || item.awayTeam?.logo,
    home_score: item.home_score,
    away_score: item.away_score,
    status: item.status,
    screenshot: item.screenshot,
    avatar: item.archor?.avatar,
    heat: item.archor?.heat,
    start_time: item.start_time,
    notice: item.is_hot ? "热门赛程" : ""
  };
}
function collectLiveSignals(payload = {}, host) {
  const signals = [];
  const seen = new Set();
  const add = (item = {}, fallbackPrefix = "线路") => {
    const url = normalizePlayUrl(item.stream_url || item.url || item.play_url, host);
    if (!url || seen.has(url)) return;
    seen.add(url);
    signals.push({
      name: safePlayName(item.name || item.title, `${fallbackPrefix}${signals.length + 1}`),
      url
    });
  };
  add(payload, "线路");
  add(payload.archor, "主播");
  (Array.isArray(payload.archors) ? payload.archors : []).forEach((item) => add(item, "主播"));
  (Array.isArray(payload.signals) ? payload.signals : []).forEach((item) => add(item, "线路"));
  [
    payload.external_signals_pc,
    payload.external_signals,
    payload.external_signals_h5,
    payload.room_info?.external_signals_pc,
    payload.room_info?.external_signals,
    payload.room_info?.external_signals_h5
  ].forEach((list) => {
    (Array.isArray(list) ? list : []).forEach((item) => add(item, "外部"));
  });
  return signals;
}
async function init(_inReq, _outResp) {
  return {};
}
async function home(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const state = stateFor(host);
  try {
    const data = await fetchSchedule(host, "all", 1, 30);
    const list = extractList(data).map((item) => mapScheduleItem(item, host, state)).filter((vod) => vod.vod_id && vod.vod_name);
    return { class: CATEGORIES, filters: FILTERS, list };
  } catch (error) {
    console.error("kafei home failed:", error.message);
    return { class: CATEGORIES, filters: FILTERS, list: [] };
  }
}
async function category(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const state = stateFor(host);
  const tid = text(inReq.body?.id || "all");
  const page = Math.max(1, Number.parseInt(inReq.body?.page || 1, 10));
  const extend = inReq.body?.filters || {};
  if (tid === "schedule") {
    const scheduleType = text(extend.type || "all");
    const pageSize2 = 30;
    try {
      const data = await fetchSchedule(host, scheduleType, page, pageSize2);
      const list = extractList(data).map((item) => mapScheduleItem(item, host, state)).filter((vod) => vod.vod_id && vod.vod_name);
      return buildPageResult(page, pageSize2, list, extractTotal(data));
    } catch (error) {
      console.error("kafei schedule category failed:", scheduleType, error.message);
      return { page, pagecount: page, limit: pageSize2, total: 0, list: [] };
    }
  }
  const liveType = liveTypeFromCategoryId(tid);
  if (liveType !== null) {
    const finalLiveType = text(extend.type || liveType || "all");
    if (page > 1) return { page, pagecount: 1, limit: 100, total: 0, list: [] };
    try {
      const data = await fetchLiveAnchors(host, finalLiveType);
      const list = extractList(data).map((item) => mapLiveAnchor(item, host)).filter((vod) => vod.vod_id && vod.vod_name);
      return { page: 1, pagecount: 1, limit: list.length || 100, total: list.length, list };
    } catch (error) {
      console.error("kafei live category failed:", tid, error.message);
      return { page: 1, pagecount: 1, limit: 100, total: 0, list: [] };
    }
  }
  const replayType = tid === "replay" ? text(extend.type || "all") : tid;
  const normalizedTid = replayType.toLowerCase();
  const pageSize = normalizedTid === "nba" ? 20 : 30;
  try {
    const data = await fetchRecordings(host, page, pageSize, {
      league: normalizedTid === "nba" ? "NBA" : "",
      type: normalizedTid === "all" ? "" : replayType
    });
    const list = extractList(data).map((item) => mapRecording(item, host)).filter((vod) => vod.vod_id && vod.vod_name);
    return buildPageResult(page, pageSize, list, extractTotal(data));
  } catch (error) {
    console.error("kafei category failed:", tid, error.message);
    return { page, pagecount: page, limit: pageSize, total: 0, list: [] };
  }
}
async function detail(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const state = stateFor(host);
  const ids = !Array.isArray(inReq.body?.id) ? [inReq.body?.id] : inReq.body.id;
  const videos = [];
  for (const rawId of ids) {
    const id = text(rawId);
    if (!id) continue;
    try {
      if (id.startsWith(LIVE_ID_PREFIX) || id.startsWith(SCHEDULE_ID_PREFIX)) {
        const isSchedule = id.startsWith(SCHEDULE_ID_PREFIX);
        const rawRoomId = isSchedule ? id.slice(SCHEDULE_ID_PREFIX.length).split(":").pop() : id.slice(LIVE_ID_PREFIX.length);
        const cachedScheduleItem = isSchedule ? state.scheduleItemCache.get(id) : null;
        const data2 = cachedScheduleItem ? null : await fetchRoom(host, rawRoomId);
        const payload2 = cachedScheduleItem || data2?.data || {};
        const match2 = cachedScheduleItem ? scheduleMatchFromItem(payload2) : roomMatchFromPayload(payload2);
        const signals = collectLiveSignals(payload2, host);
        const playLine = signals.map((item) => `${item.name}$${encodeURIComponent(item.url)}`).join("#");
        videos.push({
          vod_id: id,
          vod_name: text(match2.title) || formatMatchTitle(match2),
          vod_pic: pickLiveImage(match2, host),
          type_name: text(match2.league_name),
          vod_remarks: [formatStatus(match2.status), formatScore(match2)].filter(Boolean).join(" | "),
          vod_content: [
            text(match2.league_name),
            text(match2.title) || formatMatchTitle(match2),
            formatScore(match2) ? `比分 ${formatScore(match2)}` : "",
            text(match2.start_time) ? `比赛时间: ${text(match2.start_time)}` : "",
            text(match2.notice)
          ].filter(Boolean).join("，"),
          vod_play_from: playLine ? "直播" : "",
          vod_play_url: playLine
        });
        continue;
      }
      const data = await requestJson(host, `/match/${encodeURIComponent(id)}/recordings`);
      const payload = data.data || {};
      const match = payload.match || payload;
      const replays = Array.isArray(payload.replays) ? payload.replays : [];
      const highlights = Array.isArray(payload.highlights) ? payload.highlights : [];
      const playFrom = [];
      const playUrl = [];
      const replayLine = buildPlayLine(replays, "录像", host);
      if (replayLine) {
        playFrom.push("录像");
        playUrl.push(replayLine);
      }
      const highlightLine = buildPlayLine(highlights, "集锦", host);
      if (highlightLine) {
        playFrom.push("集锦");
        playUrl.push(highlightLine);
      }
      videos.push({
        vod_id: id,
        vod_name: formatMatchTitle(match),
        vod_pic: pickImage(match, host),
        type_name: text(match.league_name),
        vod_remarks: formatScore(match),
        vod_content: [
          text(match.league_name),
          text(match.match_round),
          formatMatchTitle(match),
          formatScore(match) ? `比分 ${formatScore(match)}` : "",
          text(match.start_time) ? `比赛时间: ${text(match.start_time)}` : ""
        ].filter(Boolean).join("，"),
        vod_play_from: playFrom.join("$$$"),
        vod_play_url: playUrl.join("$$$")
      });
    } catch (error) {
      console.error("kafei detail failed:", id, error.message);
    }
  }
  return { list: videos };
}
async function play(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const playUrl = resolveReplayUrl(decodePlayId(inReq.body?.id));
  if (!playUrl) return { parse: 0, url: "", header: {} };
  const needParse = isHttpUrl(playUrl) && !isDirectMediaUrl(playUrl);
  return {
    parse: needParse ? 1 : 0,
    url: playUrl,
    header: {
      "User-Agent": DEFAULT_UA,
      Referer: host,
      Origin: host
    }
  };
}
async function search(inReq, _outResp) {
  const host = await getUrlCache(inReq.server);
  const keyword = text(inReq.body?.wd || inReq.body?.keyword).toLowerCase();
  const pageSize = 100;
  if (!keyword) return { page: 1, pagecount: 1, limit: pageSize, total: 0, list: [] };
  try {
    const [liveResult, replayResult] = await Promise.allSettled([
      fetchLiveAnchors(host, "all"),
      fetchRecordings(host, 1, pageSize)
    ]);
    const liveItems = liveResult.status === "fulfilled" ? extractList(liveResult.value) : [];
    const replayItems = replayResult.status === "fulfilled" ? extractList(replayResult.value) : [];
    const liveList = liveItems.filter((item) => {
      const match = item.match_info || item;
      const haystack = [
        item.title,
        item.name,
        item.home_team,
        item.away_team,
        item.league_name,
        match.home_team,
        match.away_team,
        match.league_name
      ].map(text).join(" ").toLowerCase();
      return haystack.includes(keyword);
    }).map((item) => mapLiveAnchor(item, host));
    const replayList = replayItems.filter((item) => {
      const haystack = [
        item.home_team,
        item.away_team,
        item.league_name,
        item.match_name,
        item.title
      ].map(text).join(" ").toLowerCase();
      return haystack.includes(keyword);
    }).map((item) => mapRecording(item, host));
    const list = [...liveList, ...replayList].filter((vod) => vod.vod_id && vod.vod_name);
    return { page: 1, pagecount: 1, limit: pageSize, total: list.length, list };
  } catch (error) {
    console.error("kafei search failed:", error.message);
    return { page: 1, pagecount: 1, limit: pageSize, total: 0, list: [] };
  }
}
var kafei_default = {
  meta: {
    key: "kafei",
    name: "咖啡",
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
module.exports = kafei_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
