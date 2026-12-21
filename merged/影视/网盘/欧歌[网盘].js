// @name 欧歌
// @author
// @description OmniBox 影视源（key: ouge）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/欧歌[网盘].js

/**
 * 欧歌（key: ouge）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/欧歌.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：OUGE_URLS=地址1,地址2（覆盖站点默认地址）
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
const { ua, init, detail: panDetail, proxy, play } = __requireShim("@catpaw/pan");
var defaultUrls = [
  "https://woog.nxog.eu.org",
  "https://woog.430520.xyz",
  "https://ogkk.nxog.eu.org"
];
var getCache = async (server) => {
  const obj = await server.db.getObjectDefault(`/ouge`, {});
  return obj?.urls || server.config.ouge?.urls || defaultUrls;
};
var IOS_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 13_2_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.0.3 Mobile/15E148 Safari/604.1";
const axios = (() => { const m = __requireShim("axios"); return m && m.default ? m.default : m; })();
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
var CORE_TAGS = [
  "美剧",
  "韩剧",
  "日剧",
  "台剧",
  "港剧",
  "港台剧",
  "国产剧",
  "大陆剧",
  "内地剧",
  "泰剧",
  "英剧",
  "美剧版",
  "英剧版",
  "日剧版",
  "韩剧版",
  "台剧版",
  "港剧版",
  "泰剧版",
  "影后",
  "影帝",
  "国剧",
  "微短剧",
  "短剧",
  "电影",
  "剧集",
  "综艺",
  "犯罪",
  "动漫",
  "动画",
  "纪录片",
  "短片",
  "连续剧",
  "系列剧",
  "网络剧",
  "电视剧"
];
var OTHER_TAGS = [
  "影片",
  "片子",
  "片花",
  "片段",
  "预告",
  "预告片",
  "花絮",
  "幕后",
  "访谈",
  "特别篇",
  "番外篇",
  "OVA",
  "OAD",
  "SP",
  "TV版",
  "剧场版",
  "电影版",
  "影版",
  "剧版",
  "国语版",
  "普通话版",
  "粤语版",
  "闽南语版",
  "客家语版",
  "吴语版",
  "川语版",
  "湘语版",
  "赣语版",
  "粤语配音版",
  "国语配音版",
  "普通话配音版",
  "方言版",
  "原版配音",
  "原音版",
  "台语版",
  "粤语中字版",
  "国语中字版",
  "普通话中字版",
  "粤语原声版",
  "国语原声版",
  "普通话原声版",
  "粤语内嵌字幕版",
  "国语内嵌字幕版",
  "普通话内嵌字幕版",
  "动画版",
  "真人版",
  "改编版",
  "重制版",
  "修复版",
  "加长版",
  "未删减版",
  "完整版",
  "导演剪辑版",
  "终极版",
  "特别版",
  "限定版",
  "收藏版",
  "豪华版",
  "典藏版",
  "高清版",
  "超清版",
  "标清版",
  "HD版",
  "UHD版",
  "4K版",
  "蓝光版",
  "DVD版",
  "BD版",
  "WEB版",
  "TVrip",
  "BDrip",
  "DVDrip",
  "HDrip",
  "WEB-DL",
  "HDTV",
  "DVDRip",
  "BRRip",
  "HDRip",
  "BluRay",
  "TS",
  "TC",
  "CAM",
  "抢先版",
  "枪版",
  "偷拍版",
  "泄露版",
  "抢先看",
  "正片",
  "正片片段",
  "正片精华",
  "花絮集锦",
  "幕后花絮",
  "制作特辑",
  "访谈录",
  "首映礼",
  "红毯秀",
  "路演",
  "发布会",
  "预告片合集",
  "预告片花絮",
  "片花预告",
  "精彩片段",
  "精彩集锦",
  "精选片段",
  "高能片段",
  "高光时刻",
  "剪辑版",
  "混剪",
  "MV",
  "主题曲",
  "插曲",
  "片尾曲",
  "配乐",
  "原声",
  "OST",
  "原声带",
  "原声大碟",
  "音乐集",
  "音乐会",
  "演唱",
  "Live",
  "Live版",
  "现场版",
  "现场录制",
  "舞台版",
  "舞台剧",
  "话剧",
  "歌剧",
  "舞剧",
  "戏曲",
  "京剧",
  "越剧",
  "粤剧",
  "评剧",
  "黄梅戏",
  "二人转",
  "相声",
  "小品",
  "综艺秀",
  "真人秀",
  "脱口秀",
  "访谈节目",
  "纪录片系列",
  "专题片",
  "科教片",
  "动画片",
  "动漫片",
  "动画短片",
  "动画电影",
  "动画系列",
  "动画剧集",
  "动画连续剧",
  "动画OVA",
  "动画OAD",
  "动画SP",
  "动画特典",
  "动画合集",
  "动画精选",
  "电影合集",
  "影片合集",
  "系列合集",
  "合集版",
  "套装版",
  "套装合集",
  "全集",
  "全系列",
  "全季",
  "第一季",
  "第二季",
  "第三季",
  "第四季",
  "第五季",
  "第六季",
  "第七季",
  "第八季",
  "第九季",
  "第十季",
  "更新中",
  "完结",
  "完结篇",
  "完结季",
  "最终季",
  "最终章",
  "终章",
  "终篇",
  "大结局",
  "大結局",
  "特别篇完结",
  "番外完结",
  "OVA完结",
  "OAD完结",
  "SP完结",
  "全剧终",
  "完结撒花",
  "完结纪念",
  "完结特辑",
  "完结访谈",
  "完结花絮",
  "完结合集",
  "完结篇合集",
  "完结纪念合集",
  "完结特辑合集",
  "完结访谈合集",
  "完结花絮合集",
  "完结纪念特辑",
  "完结纪念访谈",
  "完结纪念花絮",
  "完结纪念合集特辑",
  "完结纪念合集访谈",
  "完结纪念合集花絮",
  "完结纪念特辑访谈",
  "完结纪念特辑花絮",
  "完结纪念访谈花絮",
  "完结纪念合集特辑访谈花絮",
  "BD",
  "BDRIP",
  "WEB-DL",
  "HDRip",
  "DVDRip",
  "BDRip",
  "BRRip",
  "Rip",
  "BluRay",
  "IMAX",
  "CAM",
  "HD",
  "HDR",
  "UHD",
  "4K",
  "1080p",
  "720p",
  "2160p",
  "480p",
  "120fps",
  "60fps",
  "x264",
  "x265",
  "H264",
  "HEVC",
  "AAC",
  "dts",
  "ddp",
  "truehd",
  "10bit",
  "8bit",
  "5.1",
  "7.1",
  "国语",
  "粤语",
  "英语",
  "日语",
  "韩语",
  "泰语",
  "法语",
  "德语",
  "西班牙语",
  "俄语",
  "葡萄牙语",
  "意大利语",
  "臻彩",
  "中字",
  "简中",
  "繁中",
  "简繁中字",
  "中英双字",
  "内嵌",
  "内封",
  "杜比全景声",
  "杜比音效",
  "无水印",
  "完整版",
  "原声版",
  "解说版",
  "预告片",
  "未删减版",
  "加长版",
  "蓝光",
  "抢先版",
  "TC版",
  "抢先",
  "TC",
  "两季全",
  "全季",
  "全集",
  "DV",
  "压制",
  "HQ",
  "帧",
  "电影版",
  "豆瓣",
  "更新",
  "更新到",
  "推荐",
  "动作",
  "冒险",
  "爱情",
  "科幻",
  "悬疑",
  "惊悚",
  "恐怖",
  "喜剧",
  "悲剧",
  "剧情",
  "奇幻",
  "犯罪",
  "战争",
  "历史",
  "传记",
  "音乐",
  "歌舞",
  "家庭",
  "儿童",
  "体育",
  "灾难",
  "伦理",
  "短片",
  "微电影",
  "高清",
  "超清",
  "标清",
  "抢鲜看",
  "首播",
  "独播",
  "热播",
  "连载中",
  "最新",
  "经典",
  "热门",
  "获奖",
  "口碑",
  "好评",
  "高分",
  "豆瓣高分",
  "IMDb高分",
  "未分级",
  "限制级",
  "导演剪辑",
  "加长",
  "特别加长",
  "终极剪辑",
  "收藏",
  "豪华",
  "纪念",
  "限定",
  "重映",
  "修复",
  "数码修复",
  "重制",
  "蓝光修复",
  "重制高清",
  "高清重制",
  "重编",
  "重剪",
  "配音",
  "译制",
  "原声",
  "双语",
  "多语",
  "多声道",
  "环绕声",
  "全景声",
  "3D",
  "VR",
  "全景",
  "360度",
  "8K",
  "原画",
  "无损",
  "有损",
  "压缩",
  "未压缩",
  "高码率",
  "低码率",
  "重编码",
  "多字幕",
  "多音轨",
  "双音轨",
  "多版本",
  "合集",
  "套装",
  "系列",
  "完结版",
  "最终季",
  "最终章",
  "终章",
  "大结局",
  "特别篇",
  "番外篇",
  "OVA",
  "OAD",
  "SP",
  "剧场版",
  "电影版",
  "影版",
  "剧版",
  "动画版",
  "真人版",
  "改编版",
  "原创",
  "衍生",
  "番外",
  "续集",
  "前传",
  "后传",
  "重启",
  "翻拍",
  "重拍",
  "致敬",
  "纪念",
  "献礼",
  "贺岁",
  "暑期档",
  "国庆档",
  "贺岁档",
  "春节档",
  "情人节档",
  "中秋档",
  "档期",
  "上映",
  "定档",
  "首映",
  "公映",
  "上映时间",
  "上映日期",
  "票房",
  "票房冠军",
  "票房榜",
  "口碑榜",
  "评分榜",
  "排行榜",
  "榜单",
  "榜单第一",
  "热门榜",
  "热搜",
  "热议",
  "话题",
  "热议话题",
  "热门话题",
  "讨论度",
  "关注度",
  "热度",
  "热度榜",
  "热门推荐",
  "精选",
  "力荐",
  "强烈推荐",
  "必看",
  "不可错过",
  "经典之作",
  "神作",
  "佳作",
  "高分佳作",
  "高分神作",
  "烂片",
  "差评",
  "低分",
  "口碑爆棚",
  "口碑扑街",
  "口碑两极",
  "口碑分化",
  "争议",
  "热议不断",
  "备受关注",
  "万众期待",
  "期待已久",
  "万众瞩目",
  "年度最佳",
  "年度最差",
  "年度之作",
  "年度黑马",
  "年度惊喜",
  "年度失望",
  "压轴之作",
  "收官之作",
  "收官",
  "收官季",
  "收官战",
  "大结局前篇",
  "大结局后篇",
  "最终回",
  "最终话",
  "最终章前篇",
  "最终章后篇"
];
var ALL_TAGS = [...CORE_TAGS, ...OTHER_TAGS];
var ALL_TAGS_REGEX = new RegExp(ALL_TAGS.join("|"), "ig");
var CORE_TAGS_REGEX = new RegExp(CORE_TAGS.join("|"), "ig");
async function firstSuccessfulUrl(urls, headers, options = {}) {
  const urlList = (Array.isArray(urls) ? urls : [urls]).filter(Boolean).map((u) => String(u).trim()).filter((u) => u.length > 0);
  if (urlList.length === 0) {
    if (options?.sequential) throw new Error("未配置可用域名");
    return "";
  }
  const timeoutMs = Number(options?.timeoutMs) > 0 ? Number(options.timeoutMs) : 5e3;
  const methods = Array.isArray(options?.methods) && options.methods.length > 0 ? options.methods : ["HEAD", "GET"];
  const requestHeaders = {
    "User-Agent": IOS_UA,
    ...headers && typeof headers === "object" ? headers : {}
  };
  const tryUrl = async (url) => {
    if (options?.probe) return options.probe(url);
    let lastError;
    for (const method of methods) {
      try {
        const resp = await axios.request({
          url,
          method,
          headers: requestHeaders,
          proxy: false,
          timeout: timeoutMs,
          maxRedirects: 5,
          validateStatus: () => true
        });
        if (resp?.status >= 200 && resp.status < 400) return;
        lastError = new Error(`站点探测失败: HTTP ${resp?.status}`);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  };
  if (options?.sequential) {
    let lastError;
    for (const url of urlList) {
      try {
        await tryUrl(url);
        return url;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  }
  return await new Promise((resolve) => {
    let resolved = false;
    const done = (url) => {
      if (resolved) return;
      resolved = true;
      resolve(url);
    };
    const timer = setTimeout(() => done(urlList[0]), timeoutMs * methods.length + 200);
    urlList.forEach((url) => {
      tryUrl(url).then(() => {
        clearTimeout(timer);
        done(url);
      }, () => {
      });
    });
  });
}
function createSiteRequest(getUrls, headers, isValidPage) {
  const states = new WeakMap();
  return async (server, path) => {
    const target = new URL(path, "http://site.invalid");
    const configured = await getUrls(server);
    const urls = (Array.isArray(configured) ? configured : [configured]).filter((url) => typeof url === "string").map((url) => url.trim().replace(/\/+$/, ""));
    const key = JSON.stringify(urls);
    let state = states.get(server);
    if (!state || state.key !== key) {
      state = { key, url: "" };
      states.set(server, state);
    }
    let page;
    await firstSuccessfulUrl([...new Set([state.url, ...urls].filter(Boolean))], headers, {
      sequential: true,
      probe: async (origin) => {
        try {
          const pageUrl = new URL(origin + target.pathname + target.search).href;
          const resp = await req_default.get(pageUrl, {
            headers: { ...headers, Referer: `${origin}/` },
            timeout: 1e4,
            maxRedirects: 5
          });
          if (resp.status >= 400 || typeof resp.data !== "string" || !resp.data.trim()) {
            throw new Error(`站点页面请求失败: HTTP ${resp.status}`);
          }
          if (isValidPage && !isValidPage(resp.data)) throw new Error("站点返回无效页面");
          const resolved = new URL(resp.request?.res?.responseUrl || pageUrl);
          const prefix = resolved.pathname.endsWith(target.pathname) ? resolved.pathname.slice(0, -target.pathname.length) : "";
          const url = resolved.origin + prefix;
          state.url = url;
          page = { html: resp.data, url };
        } catch (error) {
          if (state.url === origin) state.url = "";
          throw error;
        }
      }
    });
    return page;
  };
}
var request = createSiteRequest(getCache, { "User-Agent": ua });
async function home(_inReq, _outResp) {
  const classes = [
    { type_id: "1", type_name: "电影" },
    { type_id: "2", type_name: "剧集" },
    { type_id: "3", type_name: "动漫" },
    { type_id: "5", type_name: "短剧" },
    { type_id: "4", type_name: "综艺" },
    { type_id: "21", type_name: "综合" }
  ];
  const filterObj = {};
  filterObj["1"] = [
    {
      key: "class",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "喜剧", v: "喜剧" },
        { n: "爱情", v: "爱情" },
        { n: "恐怖", v: "恐怖" },
        { n: "动作", v: "动作" },
        { n: "科幻", v: "科幻" },
        { n: "剧情", v: "剧情" },
        { n: "战争", v: "战争" },
        { n: "警匪", v: "警匪" },
        { n: "犯罪", v: "犯罪" },
        { n: "古装", v: "古装" },
        { n: "奇幻", v: "奇幻" },
        { n: "武侠", v: "武侠" },
        { n: "冒险", v: "冒险" },
        { n: "枪战", v: "枪战" },
        { n: "悬疑", v: "悬疑" },
        { n: "惊悚", v: "惊悚" },
        { n: "经典", v: "经典" },
        { n: "青春", v: "青春" },
        { n: "文艺", v: "文艺" },
        { n: "微电影", v: "微电影" },
        { n: "历史", v: "历史" }
      ]
    },
    {
      key: "area",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "中国大陆", v: "+中国大陆" },
        { n: "中国香港", v: "中国香港" },
        { n: "中国台湾", v: "中国台湾" },
        { n: "美国", v: "美国" },
        { n: "西班牙", v: "西班牙" },
        { n: "法国", v: "法国" },
        { n: "英国", v: "英国" },
        { n: "日本", v: "日本" },
        { n: "韩国", v: "韩国" },
        { n: "泰国", v: "泰国" },
        { n: "德国", v: "德国" },
        { n: "印度", v: "印度" },
        { n: "意大利", v: "意大利" },
        { n: "加拿大", v: "加拿大" },
        { n: "其他", v: "其他" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2018", v: "2018" },
        { n: "2017", v: "2017" },
        { n: "2016", v: "2016" },
        { n: "2015", v: "2015" },
        { n: "2014", v: "2014" },
        { n: "2013", v: "2013" },
        { n: "2012", v: "2012" },
        { n: "2011", v: "2011" },
        { n: "2010", v: "2010" },
        { n: "2009", v: "2009" },
        { n: "2008", v: "2008" },
        { n: "2007", v: "2007" },
        { n: "2006", v: "2006" },
        { n: "2005", v: "2005" },
        { n: "2004", v: "2004" },
        { n: "2003", v: "2003" },
        { n: "2002", v: "2002" },
        { n: "2001", v: "2001" },
        { n: "2000", v: "2000" }
      ]
    },
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  filterObj["2"] = [
    {
      key: "class",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "喜剧", v: "喜剧" },
        { n: "爱情", v: "爱情" },
        { n: "恐怖", v: "恐怖" },
        { n: "动作", v: "动作" },
        { n: "科幻", v: "科幻" },
        { n: "剧情", v: "剧情" },
        { n: "战争", v: "战争" },
        { n: "警匪", v: "警匪" },
        { n: "犯罪", v: "犯罪" },
        { n: "古装", v: "古装" },
        { n: "奇幻", v: "奇幻" },
        { n: "武侠", v: "武侠" },
        { n: "冒险", v: "冒险" },
        { n: "枪战", v: "枪战" },
        { n: "悬疑", v: "悬疑" },
        { n: "惊悚", v: "惊悚" },
        { n: "经典", v: "经典" },
        { n: "青春", v: "青春" },
        { n: "文艺", v: "文艺" },
        { n: "微电影", v: "微电影" },
        { n: "历史", v: "历史" }
      ]
    },
    {
      key: "area",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "中国大陆", v: "+中国大陆" },
        { n: "中国香港", v: "中国香港" },
        { n: "中国台湾", v: "中国台湾" },
        { n: "美国", v: "美国" },
        { n: "西班牙", v: "西班牙" },
        { n: "法国", v: "法国" },
        { n: "英国", v: "英国" },
        { n: "日本", v: "日本" },
        { n: "韩国", v: "韩国" },
        { n: "泰国", v: "泰国" },
        { n: "德国", v: "德国" },
        { n: "印度", v: "印度" },
        { n: "意大利", v: "意大利" },
        { n: "加拿大", v: "加拿大" },
        { n: "其他", v: "其他" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2018", v: "2018" },
        { n: "2017", v: "2017" },
        { n: "2016", v: "2016" },
        { n: "2015", v: "2015" },
        { n: "2014", v: "2014" },
        { n: "2013", v: "2013" },
        { n: "2012", v: "2012" },
        { n: "2011", v: "2011" },
        { n: "2010", v: "2010" },
        { n: "2009", v: "2009" },
        { n: "2008", v: "2008" },
        { n: "2007", v: "2007" },
        { n: "2006", v: "2006" },
        { n: "2005", v: "2005" },
        { n: "2004", v: "2004" },
        { n: "2003", v: "2003" },
        { n: "2002", v: "2002" },
        { n: "2001", v: "2001" },
        { n: "2000", v: "2000" }
      ]
    },
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  filterObj["3"] = [
    {
      key: "class",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "情感", v: "情感" },
        { n: "科幻", v: "科幻" },
        { n: "热血", v: "热血" },
        { n: "推理", v: "推理" },
        { n: "搞笑", v: "搞笑" },
        { n: "冒险", v: "冒险" },
        { n: "萝莉", v: "萝莉" },
        { n: "校园", v: "校园" },
        { n: "动作", v: "动作" },
        { n: "机战", v: "机战" },
        { n: "运动", v: "运动" },
        { n: "战争", v: "战争" },
        { n: "少年", v: "少年" },
        { n: "少女", v: "少女" },
        { n: "社会", v: "社会" },
        { n: "原创", v: "原创" },
        { n: "亲子", v: "亲子" },
        { n: "益智", v: "益智" },
        { n: "励志", v: "励志" },
        { n: "其他", v: "其他" }
      ]
    },
    {
      key: "area",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "中国大陆", v: "中国大陆" },
        { n: "日本", v: "日本" },
        { n: "美国", v: "美国" },
        { n: "英国", v: "英国" },
        { n: "西班牙", v: "西班牙" },
        { n: "法国", v: "法国" },
        { n: "其他", v: "其他" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2018", v: "2018" },
        { n: "2017", v: "2017" },
        { n: "2016", v: "2016" },
        { n: "2015", v: "2015" },
        { n: "2014", v: "2014" },
        { n: "2013", v: "2013" },
        { n: "2012", v: "2012" },
        { n: "2011", v: "2011" },
        { n: "2010", v: "2010" },
        { n: "2009", v: "2009" },
        { n: "2008", v: "2008" },
        { n: "2007", v: "2007" },
        { n: "2006", v: "2006" },
        { n: "2005", v: "2005" },
        { n: "2004", v: "2004" },
        { n: "2003", v: "2003" },
        { n: "2002", v: "2002" },
        { n: "2001", v: "2001" },
        { n: "2000", v: "2000" }
      ]
    },
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  filterObj["5"] = [
    {
      key: "class",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "男频", v: "+男频" },
        { n: "女频", v: "女频" },
        { n: "都市", v: "都市" },
        { n: "甜宠", v: "甜宠" },
        { n: "年代", v: "年代" },
        { n: "穿越", v: "穿越" },
        { n: "古装", v: "古装" },
        { n: "亲情", v: "亲情" },
        { n: "奇幻", v: "奇幻" },
        { n: "萌宝", v: "萌宝" },
        { n: "重生", v: "重生" },
        { n: "冒险", v: "冒险" },
        { n: "逆袭", v: "逆袭" },
        { n: "虐恋", v: "虐恋" },
        { n: "鉴宝", v: "鉴宝" },
        { n: "复仇", v: "复仇" },
        { n: "修仙", v: "修仙" }
      ]
    },
    {
      key: "area",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "中国大陆", v: "中国大陆" },
        { n: "日本", v: "日本" },
        { n: "美国", v: "美国" },
        { n: "英国", v: "英国" },
        { n: "西班牙", v: "西班牙" },
        { n: "法国", v: "法国" },
        { n: "其他", v: "其他" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2018", v: "2018" },
        { n: "2017", v: "2017" },
        { n: "2016", v: "2016" },
        { n: "2015", v: "2015" },
        { n: "2014", v: "2014" },
        { n: "2013", v: "2013" },
        { n: "2012", v: "2012" },
        { n: "2011", v: "2011" },
        { n: "2010", v: "2010" },
        { n: "2009", v: "2009" },
        { n: "2008", v: "2008" },
        { n: "2007", v: "2007" },
        { n: "2006", v: "2006" },
        { n: "2005", v: "2005" },
        { n: "2004", v: "2004" },
        { n: "2003", v: "2003" },
        { n: "2002", v: "2002" },
        { n: "2001", v: "2001" },
        { n: "2000", v: "2000" }
      ]
    },
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  filterObj["4"] = [
    {
      key: "class",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "选秀", v: "选秀" },
        { n: "情感", v: "情感" },
        { n: "访谈", v: "访谈" },
        { n: "播报", v: "播报" },
        { n: "旅游", v: "旅游" },
        { n: "音乐", v: "音乐" },
        { n: "美食", v: "美食" },
        { n: "纪实", v: "纪实" },
        { n: "曲艺", v: "曲艺" },
        { n: "生活", v: "生活" },
        { n: "游戏互动", v: "游戏互动" },
        { n: "财经", v: "财经" },
        { n: "求职", v: "求职" }
      ]
    },
    {
      key: "area",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "中国大陆", v: "中国大陆" },
        { n: "中国台湾", v: "中国台湾" },
        { n: "美国", v: "美国" },
        { n: "法国", v: "法国" },
        { n: "英国", v: "英国" },
        { n: "日本", v: "日本" },
        { n: "韩国", v: "韩国" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2018", v: "2018" },
        { n: "2017", v: "2017" },
        { n: "2016", v: "2016" },
        { n: "2015", v: "2015" },
        { n: "2014", v: "2014" },
        { n: "2013", v: "2013" },
        { n: "2012", v: "2012" },
        { n: "2011", v: "2011" },
        { n: "2010", v: "2010" },
        { n: "2009", v: "2009" },
        { n: "2008", v: "2008" },
        { n: "2007", v: "2007" },
        { n: "2006", v: "2006" },
        { n: "2005", v: "2005" },
        { n: "2004", v: "2004" },
        { n: "2003", v: "2003" },
        { n: "2002", v: "2002" },
        { n: "2001", v: "2001" },
        { n: "2000", v: "2000" }
      ]
    },
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  filterObj["21"] = [
    {
      key: "by",
      name: "",
      init: "time",
      value: [
        { n: "时间", v: "time" },
        { n: "人气", v: "hits" },
        { n: "评分", v: "score" }
      ]
    }
  ];
  return {
    class: classes,
    filters: filterObj
  };
}
async function category(inReq, _outResp) {
  const tid = inReq.body.id;
  const pg = inReq.body.page;
  const extend = inReq.body.filters || {};
  let page = pg || 1;
  if (page == 0) page = 1;
  let reqUrl = "/index.php/vod/show";
  if (extend.area) {
    reqUrl += `/area/${extend.area}`;
  }
  const by = extend.by || extend.sort;
  if (by) {
    reqUrl += `/by/${by}`;
  }
  if (extend.class) {
    reqUrl += `/class/${extend.class}`;
  }
  reqUrl += `/id/${tid}/page/${page}`;
  if (extend.year) {
    reqUrl += `/year/${extend.year}`;
  }
  reqUrl += `.html`;
  const { html } = await request(inReq.server, reqUrl);
  const $ = load(html);
  let items = $("#main .module-item");
  let videos = [];
  for (var item of items) {
    let href = $(item).find(".module-item-pic a").attr("href");
    let name = $(item).find(".module-item-pic img").attr("alt");
    let pic = $(item).find(".module-item-pic img").attr("data-src");
    let remark = $(item).find(".module-item-text").text();
    videos.push({
      vod_id: href,
      vod_name: name,
      vod_pic: pic,
      vod_remarks: remark
    });
  }
  const hasMore = $("#page > a:contains(下一页)").length > 0;
  const pgCount = hasMore ? parseInt(page) + 1 : parseInt(page);
  return {
    page: parseInt(page),
    pagecount: pgCount,
    limit: 72,
    total: 72 * pgCount,
    list: videos
  };
}
async function detail(inReq, _outResp) {
  const ids = !Array.isArray(inReq.body.id) ? [inReq.body.id] : inReq.body.id;
  const videos = [];
  for (const id of ids) {
    const { html } = await request(inReq.server, id);
    const $ = load(html);
    let vod = {
      vod_id: id,
      vod_name: $(".page-title").first().text().trim(),
      vod_pic: $(".mobile-play .lazyload").first().attr("data-src") || "",
      vod_remarks: $('.video-info-itemtitle:contains("备注")').next(".video-info-item").first().text().trim() || ""
    };
    let video_items = $(".video-info-itemtitle");
    for (const item of video_items) {
      let key = $(item).text();
      let vItems = $(item).next().find("a");
      let value = vItems.map((i, el) => {
        let text = $(el).text().trim();
        return text ? text : null;
      }).get().filter(Boolean).join(", ");
      if (key.includes("剧情")) {
        vod.vod_content = $(item).next().find("p").text().trim();
      } else if (key.includes("导演")) {
        vod.vod_director = value.trim();
      } else if (key.includes("主演")) {
        vod.vod_actor = value.trim();
      }
    }
    const shareUrls = $("div.module-row-info p").map((_, p) => $(p).text().trim()).get();
    const mainTypes = $(".video-info-aux a").map(
      (_, a) => String($(a).attr("href") || "").match(/\/vod\/type\/id\/(\d+)\.html(?:[?#]|$)/)?.[1]
    ).get();
    const isMovie = mainTypes.length === 1 && mainTypes[0] === "1";
    const vodFromUrl = await panDetail(shareUrls, inReq, {
      mediaType: isMovie ? "movie" : "unknown",
      title: vod.vod_name
    });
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
  const pg = inReq.body.page;
  const wd = inReq.body.wd;
  let page = pg || 1;
  if (page == 0) page = 1;
  const { html } = await request(inReq.server, `/index.php/vod/search/wd/${encodeURIComponent(wd)}.html`);
  const $ = load(html);
  const videos = $(".module-search-item").map((_, div) => {
    return {
      vod_id: $(div).find(".video-serial")[0].attribs.href,
      vod_name: $(div).find(".video-serial")[0].attribs.title,
      vod_pic: $(div).find(".module-item-pic > img")[0].attribs["data-src"],
      vod_remarks: $($(div).find(".video-serial")[0]).text()
    };
  }).get();
  return {
    page,
    pagecount: videos.length < 10 ? page : page + 1,
    list: videos
  };
}
var ouge_default = {
  meta: {
    key: "ouge",
    name: "欧歌",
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
  },
  check: getCache
};
module.exports = ouge_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
