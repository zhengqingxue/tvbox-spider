// @name 豆瓣
// @author
// @description OmniBox 影视源（key: douban）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/豆瓣[影视].js

/**
 * 豆瓣（key: douban）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/豆瓣.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：DOUBAN_URLS=地址1,地址2（覆盖站点默认地址）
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
var charStr = "abacdefghjklmnopqrstuvwxyzABCDEFGHJKLMNOPQRSTUVWXYZ0123456789";
function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function randStr(len, withNum, onlyNum) {
  var _str = "";
  let containsNum = withNum === void 0 ? true : withNum;
  for (var i = 0; i < len; i++) {
    let idx = onlyNum ? rand(charStr.length - 10, charStr.length - 1) : rand(0, containsNum ? charStr.length - 1 : charStr.length - 11);
    _str += charStr[idx];
  }
  return _str;
}
const dayjs = (() => { const m = __requireShim("dayjs"); return m && m.default ? m.default : m; })();
const CryptoJS = (() => { const m = __requireShim("crypto-js"); return m && m.default ? m.default : m; })();
var domain = "https://frodo.douban.com";
var device = {};
var buildDeviceUa = (deviceId) => `Rexxar-Core/0.1.3 api-client/1 com.douban.frodo/7.9.0(216) Android/28 product/Xiaomi11 rom/android network/wifi udid/${deviceId} platform/mobile com.douban.frodo/7.9.0(216) Rexxar/1.2.151 platform/mobile 1.2.151`;
async function ensureDevice(inReq) {
  if (device.id && device.ua) return device;
  const deviceKey = inReq.server.prefix + "/device";
  device = await inReq.server.db.getObjectDefault(deviceKey, {});
  if (!device.id) {
    device.id = randStr(40).toLowerCase();
    device.ua = buildDeviceUa(device.id);
    await inReq.server.db.push(deviceKey, device);
  } else if (!device.ua) {
    device.ua = buildDeviceUa(device.id);
    await inReq.server.db.push(deviceKey, device);
  }
  return device;
}
function sig(link) {
  link += `&udid=${device.id}&uuid=${device.id}&&rom=android&apikey=0dad551ec0f84ed02907ff5c42e8ec70&s=rexxar_new&channel=Yingyongbao_Market&timezone=Asia/Shanghai&device_id=${device.id}&os_rom=android&apple=c52fbb99b908be4d026954cc4374f16d&mooncake=0f607264fc6318a92b9e13c65db7cd3c&sugar=0`;
  const u = new URL(link);
  const ts = dayjs().unix().toString();
  let sha1 = CryptoJS.HmacSHA1("GET&" + encodeURIComponent(u.pathname) + "&" + ts, "bf7dddc7c9cfe6f7");
  let signa = CryptoJS.enc.Base64.stringify(sha1);
  return link + "&_sig=" + encodeURIComponent(signa) + "&_ts=" + ts;
}
async function request(reqUrl, ua) {
  const resp = await req_default.get(reqUrl, {
    headers: {
      "User-Agent": ua || device.ua
    }
  });
  return resp.data;
}
async function init(inReq, _outResp) {
  await ensureDevice(inReq);
  return {};
}
async function home(_inReq, _outResp) {
  let classes = [
    {
      type_id: "t1",
      type_name: "热播"
    },
    {
      type_id: "t2",
      type_name: "片库"
    },
    {
      type_id: "t250",
      type_name: "Top250"
    },
    {
      type_id: "t3",
      type_name: "榜单",
      ratio: 1
    },
    {
      type_id: "t4",
      type_name: "片单",
      ratio: 1
    }
  ];
  let filterObj = {};
  filterObj["t1"] = [
    {
      key: "u",
      name: "",
      init: "movie/hot_gaia",
      value: [
        { n: "电影", v: "movie/hot_gaia" },
        { n: "电视剧", v: "subject_collection/tv_hot/items" },
        { n: "国产剧", v: "subject_collection/tv_domestic/items" },
        { n: "美剧", v: "subject_collection/tv_american/items" },
        { n: "日剧", v: "subject_collection/tv_japanese/items" },
        { n: "韩剧", v: "subject_collection/tv_korean/items" },
        { n: "动漫", v: "subject_collection/tv_animation/items" },
        { n: "综艺", v: "subject_collection/show_hot/items" }
      ]
    }
  ];
  filterObj["t4"] = [
    {
      key: "type",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "电影", v: "movie" },
        { n: "电视剧", v: "tv" }
      ]
    },
    {
      key: "cate",
      name: "",
      init: "all",
      value: [
        { n: "全部", v: "all" },
        { n: "豆瓣片单", v: "official" },
        { n: "精选", v: "selected" },
        { n: "经典", v: "classical" },
        { n: "获奖", v: "prize" },
        { n: "高分", v: "high_score" },
        { n: "榜单", v: "movie_list" },
        { n: "冷门佳片", v: "dark_horse" },
        { n: "主题", v: "topic" },
        { n: "导演", v: "director" },
        { n: "演员", v: "actor" },
        { n: "系列", v: "series" }
      ]
    }
  ];
  filterObj["t2"] = [
    {
      key: "form",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "电影", v: "电影" },
        { n: "电视剧", v: "电视剧" },
        { n: "动漫", v: "动画" },
        { n: "综艺", v: "综艺" },
        { n: "纪录片", v: "纪录片" },
        { n: "短片", v: "短片" }
      ]
    },
    {
      key: "genre",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "剧情", v: "剧情" },
        { n: "喜剧", v: "喜剧" },
        { n: "动作", v: "动作" },
        { n: "科幻", v: "科幻" },
        { n: "爱情", v: "爱情" },
        { n: "悬疑", v: "悬疑" },
        { n: "犯罪", v: "犯罪" },
        { n: "战争", v: "战争" },
        { n: "恐怖", v: "恐怖" },
        { n: "家庭", v: "家庭" },
        { n: "古装", v: "古装" },
        { n: "武侠", v: "武侠" },
        { n: "青春", v: "青春" },
        { n: "同性", v: "同性" },
        { n: "音乐", v: "音乐" },
        { n: "歌舞", v: "歌舞" },
        { n: "历史", v: "历史" },
        { n: "冒险", v: "冒险" },
        { n: "奇幻", v: "奇幻" },
        { n: "传记", v: "传记" },
        { n: "运动", v: "运动" },
        { n: "西部", v: "西部" },
        { n: "灾难", v: "灾难" }
      ]
    },
    {
      key: "region",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "中国大陆", v: "中国大陆" },
        { n: "中国香港", v: "中国香港" },
        { n: "中国台湾", v: "中国台湾" },
        { n: "美国", v: "美国" },
        { n: "英国", v: "英国" },
        { n: "日本", v: "日本" },
        { n: "韩国", v: "韩国" },
        { n: "印度", v: "印度" },
        { n: "法国", v: "法国" },
        { n: "德国", v: "德国" },
        { n: "西班牙", v: "西班牙" },
        { n: "泰国", v: "泰国" },
        { n: "意大利", v: "意大利" },
        { n: "加拿大", v: "加拿大" },
        { n: "澳大利亚", v: "澳大利亚" },
        { n: "俄罗斯", v: "俄罗斯" },
        { n: "瑞典", v: "瑞典" },
        { n: "丹麦", v: "丹麦" },
        { n: "巴西", v: "巴西" },
        { n: "墨西哥", v: "墨西哥" }
      ]
    },
    {
      key: "year",
      name: "",
      init: "",
      value: [
        { n: "全部", v: "" },
        { n: "2026", v: "2026" },
        { n: "2025", v: "2025" },
        { n: "2024", v: "2024" },
        { n: "2023", v: "2023" },
        { n: "2022", v: "2022" },
        { n: "2021", v: "2021" },
        { n: "2020", v: "2020" },
        { n: "2019", v: "2019" },
        { n: "2010年代", v: "2010年代" },
        { n: "2000年代", v: "2000年代" },
        { n: "90年代", v: "90年代" },
        { n: "80年代", v: "80年代" },
        { n: "70年代", v: "70年代" },
        { n: "60年代", v: "60年代" },
        { n: "更早", v: "更早" }
      ]
    },
    {
      key: "sort",
      name: "",
      init: "U",
      value: [
        { n: "热度", v: "U" },
        { n: "评分", v: "S" },
        { n: "时间", v: "R" }
      ]
    }
  ];
  return {
    class: classes,
    filters: filterObj
  };
}
async function category(inReq, _outResp) {
  await ensureDevice(inReq);
  const tid = inReq.body.id;
  const pg = inReq.body.page;
  const extend = inReq.body.filters;
  let page = pg || 1;
  if (page == 0) page = 1;
  if (tid == "t1") {
    const link = sig(`${domain}/api/v2/${extend.u || "movie/hot_gaia"}?area=全部&sort=recommend&playable=0&loc_id=0&start=${(page - 1) * 30}&count=30`);
    const data = await request(link);
    let videos = [];
    for (const vod of data.items || data.subject_collection_items) {
      let score = (vod.rating ? vod.rating.value || "" : "").toString();
      videos.push({
        vod_id: vod.id,
        vod_name: vod.title,
        vod_pic: vod.pic.normal || vod.pic.large,
        vod_remarks: score.length > 0 ? "评分:" + score : ""
      });
    }
    return {
      page: parseInt(page),
      pagecount: Math.ceil(data.total / 30),
      list: videos
    };
  } else if (tid == "t250") {
    const link = sig(`${domain}/api/v2/subject_collection/movie_top250/items?area=全部&sort=recommend&playable=0&loc_id=0&start=${(page - 1) * 30}&count=30`);
    const data = await request(link);
    let videos = [];
    for (const vod of data.items || data.subject_collection_items) {
      let score = (vod.rating ? vod.rating.value || "" : "").toString();
      videos.push({
        vod_id: vod.id,
        vod_name: vod.title,
        vod_pic: vod.pic.normal || vod.pic.large,
        vod_remarks: score.length > 0 ? "评分:" + score : ""
      });
    }
    return {
      page: parseInt(page),
      pagecount: Math.ceil(data.total / 30),
      list: videos
    };
  } else if (tid == "t2") {
    const form = extend.form || "";
    const genre = extend.genre || "";
    const region = extend.region || "";
    const year = extend.year || "";
    const sort = extend.sort || "U";
    let effForm = form;
    let effGenre = genre;
    let effKind = "movie";
    if (effForm === "动画") {
      effForm = "电视剧";
      if (!effGenre) effGenre = "动画";
    }
    if (effForm === "电视剧" || effForm === "综艺") {
      effKind = "tv";
    }
    const selectedCategories = {};
    if (effGenre) selectedCategories["类型"] = effGenre;
    if (effForm) selectedCategories["形式"] = effForm;
    if (region) selectedCategories["地区"] = region;
    const tags = [];
    if (form) tags.push(form);
    if (genre) tags.push(genre);
    if (region) tags.push(region);
    if (year) tags.push(year);
    const params = new URLSearchParams({
      refresh: "0",
      start: ((page - 1) * 30).toString(),
      count: "30",
      selected_categories: JSON.stringify(selectedCategories),
      uncollect: "false",
      score_range: "0,10"
    });
    if (sort) params.append("sort", sort);
    if (tags.length > 0) params.append("tags", tags.join(","));
    const url = `https://m.douban.com/rexxar/api/v2/${effKind}/recommend?${params.toString()}`;
    const resp = await req_default.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": "https://m.douban.com/"
      }
    });
    const data = resp.data;
    const items = data && data.items ? data.items : [];
    let videos = [];
    for (const it of items) {
      if (it && (it.type === "movie" || it.type === "tv")) {
        let score = "";
        if (it.rating && typeof it.rating.value !== "undefined") {
          const rv = it.rating.value;
          score = typeof rv === "number" ? rv.toFixed(1) : rv.toString();
        }
        videos.push({
          vod_id: it.id || "",
          vod_name: it.title || "",
          vod_pic: it.pic && (it.pic.normal || it.pic.large) || "",
          vod_remarks: score ? "评分:" + score : ""
        });
      }
    }
    return {
      page: parseInt(page),
      pagecount: page < 10 ? page + 1 : page,
      // 移动端API不返回total，估算页数
      list: videos
    };
  } else if (tid == "t3") {
    let link = sig(`${domain}/api/v2/movie/category_ranks?count=30&category=recent_hot`);
    let data = await request(link);
    let videos = [];
    for (const vod of data.selected_collections) {
      videos.push({
        vod_id: "cr_" + vod.id,
        vod_name: vod.short_name || vod.title,
        vod_pic: vod.cover_url,
        vod_remarks: "",
        cate: {}
      });
    }
    link = sig(`${domain}/api/v2/tv/category_ranks?count=30&category=recent_hot`);
    data = await request(link);
    for (const vod of data.selected_collections) {
      videos.push({
        vod_id: "cr_" + vod.id,
        vod_name: vod.short_name || vod.title,
        vod_pic: vod.cover_url,
        vod_remarks: "",
        cate: {}
      });
    }
    return {
      page: 1,
      pagecount: 1,
      list: videos
    };
  } else if (tid == "t4") {
    const link = sig(`${domain}/api/v2/skynet/new_playlists?subject_type=${extend["type"] || ""}&category=${extend["cate"] || "all"}&loc_id=0&start=${(page - 1) * 30}&count=30`);
    const data = await request(link);
    let videos = [];
    for (const vod of data.data[0].items) {
      videos.push({
        vod_id: vod.owner ? "dl_" + vod.id : "cr_" + vod.id,
        vod_name: vod.title,
        vod_pic: vod.cover_url,
        vod_remarks: "",
        cate: {}
      });
    }
    return {
      page: parseInt(page),
      pagecount: Math.ceil(data.total / 30),
      list: videos
    };
  } else if (tid.startsWith("cr_")) {
    const link = sig(`${domain}/api/v2/subject_collection/${tid.substring(3)}/items?start=${(page - 1) * 30}&count=30&updated_at=&items_only=1`);
    const data = await request(link);
    let videos = [];
    for (const vod of data.subject_collection_items) {
      let score = (vod.rating ? vod.rating.value || "" : "").toString();
      videos.push({
        vod_id: vod.id,
        vod_name: vod.title,
        vod_pic: vod.pic.normal || vod.pic.large,
        vod_remarks: score.length > 0 ? "评分:" + score : ""
      });
    }
    return {
      page: parseInt(page),
      pagecount: Math.ceil(data.total / 30),
      list: videos
    };
  } else if (tid.startsWith("dl_")) {
    const link = sig(`${domain}/api/v2/doulist/${tid.substring(3)}/posts?start=${(page - 1) * 30}&count=30&updated_at=&items_only=1`);
    const data = await request(link);
    let videos = [];
    for (const it of data.items) {
      const vod = it.content.subject;
      if (!vod) continue;
      let score = (vod.rating ? vod.rating.value || "" : "").toString();
      videos.push({
        vod_id: vod.id,
        vod_name: vod.title,
        vod_pic: vod.pic.normal || vod.pic.large,
        vod_remarks: score.length > 0 ? "评分:" + score : ""
      });
    }
    return {
      page: parseInt(page),
      pagecount: Math.ceil(data.total / 30),
      list: videos
    };
  }
}
async function detail(_inReq, _outResp) {
  return {};
}
async function play(_inReq, _outResp) {
  return {};
}
async function search(_inReq, _outResp) {
  return {};
}
async function test(inReq, outResp) {
  try {
    const printErr = function(json) {
      if (json.statusCode && json.statusCode == 500) {
        console.error(json);
      }
    };
    const prefix = inReq.server.prefix;
    const dataResult = {};
    let resp = await inReq.server.inject().post(`${prefix}/init`);
    dataResult.init = resp.json();
    printErr(resp.json());
    resp = await inReq.server.inject().post(`${prefix}/home`);
    dataResult.home = resp.json();
    printErr(resp.json());
    if (dataResult.home.class.length > 0) {
      resp = await inReq.server.inject().post(`${prefix}/category`).payload({
        id: dataResult.home.class[0].type_id,
        page: 1,
        filter: true,
        filters: {}
      });
      dataResult.category = resp.json();
      printErr(resp.json());
      if (dataResult.category.list.length > 0) {
        resp = await inReq.server.inject().post(`${prefix}/detail`).payload({
          id: dataResult.category.list[0].vod_id
          // dataResult.category.list.map((v) => v.vod_id),
        });
        dataResult.detail = resp.json();
        printErr(resp.json());
        if (dataResult.detail.list && dataResult.detail.list.length > 0) {
          dataResult.play = [];
          for (const vod of dataResult.detail.list) {
            const flags = vod.vod_play_from.split("$$$");
            const ids = vod.vod_play_url.split("$$$");
            for (let j = 0; j < flags.length; j++) {
              const flag = flags[j];
              const urls = ids[j].split("#");
              for (let i = 0; i < urls.length && i < 2; i++) {
                resp = await inReq.server.inject().post(`${prefix}/play`).payload({
                  flag,
                  id: urls[i].split("$")[1]
                });
                dataResult.play.push(resp.json());
              }
            }
          }
        }
      }
    }
    resp = await inReq.server.inject().post(`${prefix}/search`).payload({
      wd: "爱",
      page: 1
    });
    dataResult.search = resp.json();
    printErr(resp.json());
    return dataResult;
  } catch (err) {
    console.error(err);
    outResp.code(500);
    return { err: err.message, tip: "check debug console output" };
  }
}
var douban_default = {
  meta: {
    key: "douban",
    name: "豆瓣",
    type: 3,
    indexs: 1
  },
  api: async (fastify) => {
    fastify.post("/init", init);
    fastify.post("/home", home);
    fastify.post("/category", category);
    fastify.post("/detail", detail);
    fastify.post("/play", play);
    fastify.post("/search", search);
    fastify.get("/test", test);
  }
};
module.exports = douban_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
