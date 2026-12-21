// @name 苹果
// @author
// @description OmniBox 影视源（key: xiaopingguo）
// @dependencies: axios, cheerio
// @version 1.0.0
// @downloadURL https://gh-proxy.org/https://github.com/wxnlq/OmniBox-Spider/raw/refs/heads/main/影视/移植/苹果[影视].js

/**
 * 苹果（key: xiaopingguo）
 * OmniBox JavaScript 源：新建 JavaScript 类型源后整文件贴入。
 * 由 tools/gen-omnibox-from-vendor.js 从 vendor/spiders/苹果.js 生成，改站请改 vendor 原文件后重新生成。
 * 可选环境变量：XIAOPINGGUO_URLS=地址1,地址2（覆盖站点默认地址）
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
const axios = (() => { const m = __requireShim("axios"); return m && m.default ? m.default : m; })();
var APP_NAME = "小苹果影视";
var PACKAGE_NAME = "com.hhkxxl.xcydzkj";
var VERSION = "1.0.0.8";
var VERSION_CODE = "1008";
var SITE_URLS = [
  "https://xpgandroid01-1372779881.cos.ap-guangzhou.myqcloud.com/app_xpg_android.txt",
  "https://xpgandroid02-1372779881.cos.ap-hongkong.myqcloud.com/app_xpg_android.txt",
  "https://xpgandroid03-1372779881.cos.ap-beijing.myqcloud.com/app_xpg_android.txt",
  "https://xpgandroid04-1372779881.cos.ap-shanghai.myqcloud.com/app_xpg_android.txt",
  "https://xpgandroid05-1372779881-1372779881.cos.ap-chengdu.myqcloud.com/app_xpg_android.txt"
];
var BOOTSTRAP_PUBLIC_KEY = "MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCr8SzZhjYy+rsya1K09t8d2K50pWFoBkgUqMpKOiW+3IEVKd4eTdvg9RSOjQ82kypL6R9BnsmrS1V8s4PVDwjQbUtYhTPPC9Hz16qY7rpD6m0d2vr09/UpWQ5uOy9PR0QTrsioveZ+DIe9jc3C+zBCu/kZSY/R8stwJoiitki3gwIDAQAB";
var SIGN_KEY = "OC1A06E197EF10CF3F6058CA7A803B5E";
var CERTIFICATE = "3074B8EEC7FB7633C8E922DA21F22167######11A46E0A4C09009FBBEEA1ABAB26D03B98C8DB13";
var DERIVE_KEY = "11GK2we32144LO&hilUITB)FMd1khdaF";
var FAKE_PUBLIC_FIELD = 2;
var UA = "okhttp/3.12.11";
var PAGE_SIZE = 20;
var HOST_TTL = 10 * 60 * 1e3;
var KEY_TTL = 30 * 60 * 1e3;
var HOME_TTL = 5 * 60 * 1e3;
var CATEGORY_TTL = 60 * 1e3;
var RESULT_CACHE_LIMIT = 64;
var MAX_RESPONSE = 4 * 1024 * 1024;
var FILTER_FIELDS = [
  { key: "class", property: "movieClass", param: "vodClass", name: "类型" },
  { key: "area", property: "area", param: "vodArea", name: "地区" },
  { key: "lang", property: "lang", param: "vodLang", name: "语言" },
  { key: "year", property: "year", param: "vodYear", name: "年份" },
  { key: "extend_sort", property: "extendSort", param: "vodOrderBy", name: "排序" }
];
function aesEncrypt(value, key) {
  const cipher = crypto.createCipheriv("aes-" + Buffer.byteLength(key) * 8 + "-ecb", Buffer.from(key), null);
  return Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]).toString("base64");
}
function aesDecrypt(value, key) {
  const cipher = crypto.createDecipheriv("aes-" + Buffer.byteLength(key) * 8 + "-ecb", Buffer.from(key), null);
  return Buffer.concat([cipher.update(Buffer.from(value, "base64")), cipher.final()]).toString("utf8");
}
var encodedSafeCode = Buffer.from(aesEncrypt(CERTIFICATE + "~~~~~~" + PACKAGE_NAME + ">>>+++" + VERSION_CODE, DERIVE_KEY)).toString("base64");
var DATA_KEY = (encodedSafeCode.slice(0, 16) + encodedSafeCode.slice(-16)).toUpperCase();
function randomString(length) {
  const alphabet = "1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  let value = "";
  while (value.length < length - 1) {
    const letter = alphabet[crypto.randomInt(alphabet.length)];
    if (!value.includes(letter)) value += letter;
  }
  return value + "=";
}
function rsaEncrypt(value, publicKey) {
  const key = crypto.createPublicKey({ key: Buffer.from(publicKey, "base64"), format: "der", type: "spki" });
  return crypto.publicEncrypt({ key, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(String(value))).toString("base64");
}
function varint(value) {
  let number = BigInt(value);
  if (number < 0n) throw new Error("小苹果 Protobuf 整数不能为负数");
  const bytes = [];
  while (number >= 128n) {
    bytes.push(Number(number & 127n) | 128);
    number >>= 7n;
  }
  bytes.push(Number(number));
  return Buffer.from(bytes);
}
function encodeFields(fields) {
  return Buffer.concat(fields.map(([id, value]) => {
    if (typeof value === "number" || typeof value === "bigint") {
      return Buffer.concat([varint(id * 8), varint(value)]);
    }
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(String(value));
    return Buffer.concat([varint(id * 8 + 2), varint(bytes.length), bytes]);
  }));
}
function parseFields(value) {
  const bytes = Buffer.from(value || []), fields = new Map();
  let offset = 0;
  const read = () => {
    let number = 0n;
    for (let count = 0; count < 10 && offset < bytes.length; count++) {
      const byte = bytes[offset++];
      if (count === 9 && byte > 1) break;
      number |= BigInt(byte & 127) << BigInt(count * 7);
      if (!(byte & 128)) return number <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(number) : number;
    }
    throw new Error("小苹果 Protobuf varint 截断或溢出");
  };
  while (offset < bytes.length) {
    const tag = Number(read()), id = Math.floor(tag / 8), wire = tag % 8;
    if (!Number.isSafeInteger(tag) || id < 1 || id > 536870911) throw new Error("小苹果 Protobuf 字段无效");
    let data;
    if (wire === 0) data = read();
    else {
      const length = wire === 2 ? Number(read()) : wire === 1 ? 8 : wire === 5 ? 4 : -1;
      if (length < 0) throw new Error("小苹果 Protobuf wire type 无效");
      if (!Number.isSafeInteger(length) || offset + length > bytes.length) throw new Error("小苹果 Protobuf 字段截断");
      data = bytes.subarray(offset, offset + length);
      offset += length;
    }
    if (!fields.has(id)) fields.set(id, []);
    fields.get(id).push(data);
  }
  return fields;
}
var first = (fields, id) => fields.get(id)?.[0];
var stringField = (fields, id) => Buffer.isBuffer(first(fields, id)) ? first(fields, id).toString("utf8") : "";
var integerField = (fields, id) => typeof first(fields, id) === "number" || typeof first(fields, id) === "bigint" ? first(fields, id) : 0;
var text = (value) => String(value ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").trim();
var positiveId = (value) => /^[1-9]\d*$/.test(String(value ?? "").trim()) ? String(value).trim() : "";
var pageNumber = (body) => Math.max(1, Number.parseInt(body?.page ?? body?.pg, 10) || 1);
var formEncode = (value) => new URLSearchParams([["v", String(value)]]).toString().slice(2);
function apiError(code) {
  const error = new Error("小苹果接口返回 " + code);
  error.code = code;
  return error;
}
function unwrapProto(data) {
  const fields = parseFields(data);
  const code = Number(integerField(fields, 1));
  if (code !== 200) throw apiError(code);
  const result = first(fields, 3);
  if (result !== void 0 && !Buffer.isBuffer(result)) throw new Error("小苹果接口数据格式无效");
  return result || Buffer.alloc(0);
}
function unwrapJson(response) {
  if (Number(response?.code) !== 200) throw apiError(Number(response?.code) || "无效状态");
  if (typeof response.data !== "string") return response.data;
  try {
    return JSON.parse(response.data);
  } catch (_) {
  }
  try {
    return JSON.parse(aesDecrypt(aesDecrypt(response.data, DATA_KEY), SIGN_KEY));
  } catch (_) {
    throw new Error("小苹果接口数据解密或 JSON 格式无效");
  }
}
function secureRequest(params) {
  const query = Object.entries(params).filter(([, value]) => value !== void 0 && value !== null && String(value) !== "").map(([name, value]) => name + "=" + String(value).replace(/[&\r\n\0]/g, " ")).join("&");
  const timestamp = Date.now(), random = randomString(8);
  const encrypted = random + aesEncrypt(query + timestamp, DATA_KEY);
  return encodeFields([[1, encrypted.slice(0, 20)], [2, encrypted.slice(20)], [3, randomString(20)], [4, timestamp], [5, random]]);
}
function createClient() {
  const device = crypto.randomBytes(8).toString("hex").toUpperCase();
  const state = { host: "", hostExpires: 0, hostPending: null, publicKey: "", keyHost: "", keyExpires: 0, keyPending: null, revision: 0 };
  const sessionChanged = () => Object.assign(new Error("小苹果初始化状态已变化"), { code: "XPG_SESSION_CHANGED" });
  const baseParams = () => ({
    country: "CN",
    vName: VERSION,
    vApp: VERSION_CODE,
    pkg: PACKAGE_NAME,
    uuid: device,
    udid: device,
    androidID: device,
    appName: formEncode(APP_NAME),
    plat: "android",
    vOs: "11",
    _vOsCode: 30,
    cpu: "arm64-v8a",
    tenantId: "*",
    chid: "10000",
    young: 0,
    v: 1,
    device: 0
  });
  function invalidate(host, revision, onlyKey = false) {
    if (revision !== state.revision || host && host !== state.host) return;
    state.revision++;
    state.publicKey = "";
    state.keyHost = "";
    state.keyExpires = 0;
    state.keyPending = null;
    if (!onlyKey) {
      state.host = "";
      state.hostExpires = 0;
      state.hostPending = null;
    }
  }
  async function getHost() {
    if (state.host && Date.now() < state.hostExpires) return state.host;
    if (state.hostPending) return state.hostPending;
    const revision = state.revision;
    const pending = (async () => {
      for (const entry of SITE_URLS) {
        try {
          const { data } = await axios.get(entry, { headers: { "User-Agent": UA }, timeout: 5e3, maxContentLength: 64 * 1024 });
          if (data?.enabled === false) continue;
          const url = new URL(String(data?.domain || "").trim());
          if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) continue;
          if (state.revision !== revision) throw sessionChanged();
          if (state.host !== url.origin) {
            state.revision++;
            state.publicKey = "";
            state.keyExpires = 0;
          }
          state.host = url.origin;
          state.hostExpires = Date.now() + HOST_TTL;
          return state.host;
        } catch (error) {
          if (error.code === "XPG_SESSION_CHANGED") throw error;
        }
      }
      throw new Error("小苹果域名发现失败，所有发布入口均不可用");
    })().finally(() => {
      if (state.hostPending === pending) state.hostPending = null;
    });
    state.hostPending = pending;
    return pending;
  }
  async function getPublicKey(host) {
    if (state.publicKey && state.keyHost === host && Date.now() < state.keyExpires) return state.publicKey;
    if (state.keyPending?.host === host) return state.keyPending.promise;
    const revision = state.revision;
    const pending = (async () => {
      const timestamp = Date.now(), random = randomString(16);
      const request2 = encodeFields([
        [1, timestamp],
        [2, rsaEncrypt("" + timestamp + random, BOOTSTRAP_PUBLIC_KEY)],
        [3, randomString(16)],
        [4, random],
        [5, randomString(16)]
      ]);
      const { data } = await axios.post(host + "/api/v5/find/app/zone", request2, {
        headers: { "User-Agent": UA, "Content-Type": "application/x-protobuf", publicParams: JSON.stringify(baseParams()) },
        responseType: "arraybuffer",
        timeout: 12e3,
        maxContentLength: MAX_RESPONSE
      });
      const fields = parseFields(unwrapProto(data));
      const publicKey = [1, 2, 3, 4, 5].filter((id) => id !== FAKE_PUBLIC_FIELD).map((id) => stringField(fields, id)).join("");
      try {
        crypto.createPublicKey({ key: Buffer.from(publicKey, "base64"), format: "der", type: "spki" });
      } catch (_) {
        throw new Error("小苹果公钥响应无效");
      }
      if (state.host !== host || state.revision !== revision) throw sessionChanged();
      state.publicKey = publicKey;
      state.keyHost = host;
      state.keyExpires = Date.now() + KEY_TTL;
      return publicKey;
    })().finally(() => {
      if (state.keyPending?.promise === pending) state.keyPending = null;
    });
    state.keyPending = { host, promise: pending };
    return pending;
  }
  function headers(publicKey, json = false) {
    const timestamp = Date.now(), random = randomString(16);
    const encrypted = aesEncrypt("" + timestamp + random, SIGN_KEY);
    return {
      "User-Agent": UA,
      "Content-Type": json ? "application/json" : "application/x-protobuf",
      Accept: json ? "application/json" : "application/x-protobuf",
      publicParams: JSON.stringify({
        ...baseParams(),
        timestamp,
        random_str: random,
        sig: rsaEncrypt("" + timestamp + random + VERSION_CODE, publicKey),
        sig2: encrypted.slice(0, 8),
        sig3: encrypted.slice(8)
      })
    };
  }
  async function withSession(action) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let host, revision = state.revision;
      try {
        host = await getHost();
        revision = state.revision;
        const publicKey = await getPublicKey(host);
        if (state.host !== host || state.revision !== revision) throw sessionChanged();
        return await action(host, publicKey, revision);
      } catch (error) {
        const code = error.response?.status || error.code;
        const auth = code === 401 || code === 403;
        const changed = code === "XPG_SESSION_CHANGED";
        const retryable = changed || auth || Number(code) >= 500 || ["ECONNRESET", "ETIMEDOUT", "ECONNABORTED", "EAI_AGAIN", "ENOTFOUND", "ERR_NETWORK"].includes(code);
        if (!attempt && retryable) {
          if (!changed) invalidate(host, revision, auth);
          continue;
        }
        if (error.message?.startsWith("小苹果")) throw error;
        throw new Error("小苹果接口请求失败（" + (code || "protocol") + "）");
      }
    }
  }
  function request(path, params, json = false) {
    return withSession(async (host, publicKey, revision) => {
      const options = { headers: headers(publicKey, json), timeout: 12e3, maxContentLength: MAX_RESPONSE };
      const response = json ? await axios.get(host + path, options) : await axios.post(host + path, secureRequest(params), { ...options, responseType: "arraybuffer" });
      if (state.host !== host || state.revision !== revision) throw sessionChanged();
      return json ? unwrapJson(response.data) : unwrapProto(response.data);
    });
  }
  return {
    init: () => withSession(async () => ({})),
    getJson: (path) => request(path, null, true),
    postProto: (path, params) => request(path, params),
    revision: () => state.revision
  };
}
function cover(fields) {
  const data = first(fields, 2);
  if (!Buffer.isBuffer(data)) return "";
  const image = parseFields(data);
  return stringField(image, 2) || stringField(image, 1);
}
function parseDrama(data) {
  const fields = parseFields(data);
  return {
    vod_id: positiveId(integerField(fields, 3)),
    vod_name: text(stringField(fields, 5)),
    vod_pic: cover(fields),
    vod_remarks: text(stringField(fields, 13)),
    vod_area: text(stringField(fields, 1)),
    vod_year: String(integerField(fields, 14) || ""),
    vod_actor: text(stringField(fields, 12)),
    vod_director: text(stringField(fields, 7)),
    vod_class: text(stringField(fields, 15)),
    vod_content: text(stringField(fields, 4))
  };
}
function pageResult(data, page) {
  const fields = parseFields(data);
  const list = (fields.get(1) || []).map(parseDrama).filter((vod) => vod.vod_id && vod.vod_name);
  const total = Number(integerField(fields, 16));
  return {
    page,
    pagecount: total > 0 ? Math.ceil(total / PAGE_SIZE) : list.length >= PAGE_SIZE ? page + 1 : page,
    limit: PAGE_SIZE,
    total: total > 0 ? total : (page - 1) * PAGE_SIZE + list.length,
    list
  };
}
function jsonDrama(vod) {
  return {
    vod_id: positiveId(vod?.id),
    vod_name: text(vod?.name),
    vod_pic: text(vod?.coverImage?.thumbnailPath || vod?.coverImage?.path),
    vod_remarks: text(vod?.remark),
    vod_area: text(vod?.area),
    vod_year: String(vod?.year || ""),
    vod_actor: text(vod?.actor),
    vod_director: text(vod?.director),
    vod_content: text(vod?.intro || vod?.brief)
  };
}
function buildFilters(data) {
  return FILTER_FIELDS.filter((field) => typeof data?.[field.property] === "string" && data[field.property].trim()).map((field) => ({ key: field.key, name: field.name, init: "", value: [
    { n: "全部", v: "" },
    ...[...new Set(data[field.property].split(",").map(text).filter(Boolean))].map((value) => ({ n: value, v: value }))
  ] }));
}
function parseDetail(data) {
  const fields = parseFields(data);
  const vod = {
    vod_id: positiveId(integerField(fields, 4)),
    vod_name: text(stringField(fields, 9)),
    vod_pic: cover(fields),
    type_name: text(stringField(fields, 13)),
    vod_area: text(stringField(fields, 1)),
    vod_year: String(integerField(fields, 18) || ""),
    vod_actor: text(stringField(fields, 25)),
    vod_director: text(stringField(fields, 12)),
    vod_remarks: text(stringField(fields, 26)),
    vod_content: text(stringField(fields, 6) || stringField(fields, 7))
  };
  const groups = new Map(), usedNames = new Set();
  for (const entry of fields.get(29) || []) {
    const video = parseFields(entry), path = stringField(video, 4);
    if (!path) continue;
    const source = stringField(video, 9), sourceCn = text(stringField(video, 10)) || source || APP_NAME;
    const groupKey = source || sourceCn;
    if (!groups.has(groupKey)) {
      const label = sourceCn.replace(/[$#]/g, "_");
      let name = label, suffix = 2;
      while (usedNames.has(name)) name = label + " (" + suffix++ + ")";
      usedNames.add(name);
      groups.set(groupKey, { name, episodes: [], paths: new Set() });
    }
    const group = groups.get(groupKey);
    if (group.paths.has(path)) continue;
    group.paths.add(path);
    const episode = Number(integerField(video, 13)), season = Number(integerField(video, 12));
    let title = text(stringField(video, 2) || stringField(video, 3));
    if (/^\d+$/.test(title)) title = "第" + title.padStart(2, "0") + "集";
    if (!title) title = "第" + String(episode || group.episodes.length + 1).padStart(2, "0") + "集";
    const id = Buffer.from(JSON.stringify({ vodPlayFrom: source, playUrl: path })).toString("base64url");
    group.episodes.push({ title: title.replace(/[$#]/g, "_"), id, season, episode });
  }
  for (const group of groups.values()) {
    group.episodes.sort((left, right) => left.season - right.season || (left.episode && right.episode ? left.episode - right.episode : 0));
  }
  vod.vod_play_from = [...groups.values()].map((group) => group.name).join("$$$");
  vod.vod_play_url = [...groups.values()].map((group) => group.episodes.map((episode) => episode.title + "$" + episode.id).join("#")).join("$$$");
  return vod;
}
async function resolvePlay(client, body) {
  let payload;
  try {
    const id = String(body?.id || "");
    if (!id || id.length > 32768 || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error();
    payload = JSON.parse(Buffer.from(id, "base64url").toString("utf8"));
    if (typeof payload?.playUrl !== "string" || !payload.playUrl || typeof payload?.vodPlayFrom !== "string") throw new Error();
  } catch (_) {
    return { parse: 0, url: "", msg: "无效播放 ID" };
  }
  const data = await client.postProto("/api/proto/v5/videoUsableUrl", {
    vodPlayFrom: formEncode(payload.vodPlayFrom),
    playUrl: formEncode(payload.playUrl)
  });
  const fields = parseFields(data), url = stringField(fields, 1);
  try {
    if (!["http:", "https:"].includes(new URL(url).protocol)) throw new Error();
  } catch (_) {
    return { parse: 0, url: "", msg: "当前线路未返回播放地址" };
  }
  const header = { "User-Agent": UA };
  for (const entry of fields.get(6) || []) {
    const item = parseFields(entry), name = stringField(item, 1);
    if (name) {
      if (name.toLowerCase() === "user-agent") delete header["User-Agent"];
      header[name] = stringField(item, 2);
    }
  }
  return { parse: 0, jx: 0, url, header };
}
async function register(fastify) {
  const client = createClient();
  const results = new Map(), resultPending = new Map();
  function cachedResult(key) {
    const entry = results.get(key);
    if (!entry || entry.revision !== client.revision() || Date.now() >= entry.expires) {
      results.delete(key);
      return;
    }
    results.delete(key);
    results.set(key, entry);
    return entry;
  }
  async function getCachedResult(key, ttl, load) {
    await client.init();
    const cached = cachedResult(key);
    if (cached) return cached.value;
    const revision = client.revision(), existing = resultPending.get(key);
    if (existing?.revision === revision) return existing.promise;
    const entry = { revision };
    const pending = load().then((value) => {
      if (client.revision() === revision && resultPending.get(key) === entry) {
        results.delete(key);
        results.set(key, { revision, value, expires: Date.now() + ttl });
        while (results.size > RESULT_CACHE_LIMIT) results.delete(results.keys().next().value);
      }
      return value;
    }).finally(() => {
      if (resultPending.get(key) === entry) resultPending.delete(key);
    });
    entry.promise = pending;
    resultPending.set(key, entry);
    return pending;
  }
  function getFilters(id) {
    return getCachedResult("filters:" + id, HOME_TTL, async () => buildFilters(await client.getJson("/api/ex/v3/drama/typeExtend?cate=" + id)));
  }
  let metadata = null, metadataExpires = 0, metadataRevision = -1, metadataPending = null;
  async function getMetadata() {
    await client.init();
    if (metadata && Date.now() < metadataExpires && metadataRevision === client.revision()) return metadata;
    if (metadataPending) return metadataPending;
    const pending = (async () => {
      const tags = await client.getJson("/api/ex/v3/security/tag/list");
      if (!Array.isArray(tags)) throw new Error("小苹果首页分类数据格式无效");
      const classes = [...new Map(tags.filter((tag) => Number(tag?.state) === 1 && Number(tag?.mode) === 1 && positiveId(tag?.typeId) && text(tag?.name)).map((tag) => [String(tag.typeId), { type_id: String(tag.typeId), type_name: text(tag.name) }])).values()];
      const recommendations = tags.filter((tag) => Number(tag?.state) === 1 && Number(tag?.mode) === 2).flatMap((tag) => (Array.isArray(tag.sections) ? tag.sections : []).flatMap((section) => Array.isArray(section?.vodList) ? section.vodList : [])).map(jsonDrama).filter((vod) => vod.vod_id && vod.vod_name);
      const list = [...new Map(recommendations.map((vod) => [vod.vod_id, vod])).values()].slice(0, PAGE_SIZE);
      metadata = { class: classes, list };
      metadataExpires = Date.now() + HOME_TTL;
      metadataRevision = client.revision();
      return metadata;
    })().finally(() => {
      if (metadataPending === pending) metadataPending = null;
    });
    metadataPending = pending;
    return pending;
  }
  fastify.post("/init", client.init);
  fastify.post("/home", async (request) => {
    const data = await getMetadata(), filters = {};
    if (request.body?.deferFilters === true) {
      const filtersPending = [];
      for (const item of data.class) {
        const cached = cachedResult("filters:" + item.type_id);
        if (cached) {
          if (cached.value.length) filters[item.type_id] = cached.value;
        } else {
          filters[item.type_id] = [{ key: "class", name: "类型", init: "", value: [{ n: "全部", v: "" }] }];
          filtersPending.push(item.type_id);
        }
      }
      return { ...data, filters, filters_pending: filtersPending };
    }
    await Promise.all(data.class.map(async (item) => {
      try {
        const values = await getFilters(item.type_id);
        if (values.length) filters[item.type_id] = values;
      } catch (_) {
      }
    }));
    return { ...data, filters };
  });
  fastify.post("/homeVod", async () => ({ list: (await getMetadata()).list }));
  fastify.post("/filters", async (request) => {
    const id = positiveId(request.body?.id ?? request.body?.tid);
    if (!id || !(await getMetadata()).class.some((item) => item.type_id === id)) return { filters: [] };
    return { filters: await getFilters(id) };
  });
  fastify.post("/category", async (request) => {
    const body = request.body || {}, page = pageNumber(body), id = positiveId(body.id ?? body.tid);
    if (!id) return { page, pagecount: page, limit: PAGE_SIZE, total: 0, list: [] };
    const filters = body.filters || body.extend || {};
    const params = { pagesize: String(PAGE_SIZE), typeId1: id, page: String(page) };
    for (const field of FILTER_FIELDS) if (filters[field.key]) params[field.param] = String(filters[field.key]);
    return getCachedResult("category:" + JSON.stringify(params), CATEGORY_TTL, async () => pageResult(await client.postProto("/api/proto/v5/drama/category", params), page));
  });
  fastify.post("/search", async (request) => {
    const body = request.body || {}, page = pageNumber(body), keyword = text(body.wd ?? body.keyword);
    if (!keyword) return { page, pagecount: page, limit: PAGE_SIZE, total: 0, list: [] };
    return pageResult(await client.postProto("/api/proto/v5/drama/search", { searchKeys: keyword, page: String(page), pagesize: String(PAGE_SIZE) }), page);
  });
  fastify.post("/detail", async (request) => {
    const ids = [...new Set((Array.isArray(request.body?.id) ? request.body.id : [request.body?.id]).map(positiveId).filter(Boolean))];
    const list = await Promise.all(ids.map(async (id) => parseDetail(await client.postProto("/api/proto/v5/drama/getDetail", { id }))));
    return { list: list.filter((vod) => vod.vod_id && vod.vod_name) };
  });
  fastify.post("/play", (request) => resolvePlay(client, request.body));
}
var xiaopingguo_default = {
  meta: { key: "xiaopingguo", name: "苹果", type: 3 },
  api: register
};
module.exports = xiaopingguo_default;
  return module.exports;
})();

module.exports = __wrapSite(__site);
runner.run(module.exports);
