# -*- coding: utf-8 -*-
# @name 🦋 2048成人短剧
# @downloadURL https://raw.githubusercontent.com/wxnlq/OmniBox-Spider/refs/heads/main/影视/瑟瑟/2048成人短剧[瑟瑟].py
<<<<<<< HEAD
# @version 1.0.1
# @indexs 0
=======
# @version 1.0.2
# @fix 2026-11-30: 封面图 CDN（*.ymkizv84.work）对图片前 100 字节做了 XOR 加密（站点前端用 header-xor-image-v1 在浏览器里解密），OmniBox 拿到加密字节无法解码、封面破图。已实测 resource.2oeuwvpc.work 同路径返回未加密原图，封面域名统一改写到该域名。另按 OmniBox 模板补上 home 的 list，并删掉未使用的 format_play_url（引用了未定义的 API_M3U8_PROXY）。
>>>>>>> 36e966daf77217b88ab7895f7f6d9e43d72ceae7

import json
import uuid
from urllib.parse import (
    parse_qsl,
    quote,
    unquote,
    urlencode,
    urljoin,
    urlsplit,
    urlunsplit,
)

from spider_runner import OmniBox, run


SITE_URL = "https://2048crdj01.com"
SITE_URL_FALLBACKS = (
    "https://2048crdj01.com",
    "https://2048yc.com",
    "https://jgdj07.com",
    "https://jgdj08.com",
    "https://2048jd.com",
    "https://2048dj2.com",
)
ACTIVE_SITE_URL = SITE_URL
ACTIVE_TOKEN = None
API_CATEGORIES = "/redreels/app/contents"
API_VIDEOS = "/redreels/app/contents"
API_SHORT_DRAMAS = "/redreels/app/home/sections/FEATURED_ORIGINAL"
API_SHORT_DRAMA_DETAIL = "/redreels/app/dramas/"
API_SEARCH = "/redreels/app/search/contents"
SHORT_DRAMA_TID = "featured"
PRIMARY_CATEGORY_ID = "881508170300000001"
SECONDARY_CATEGORY_IDS = (
    "2095851907834683392",
    "2095851979499048960",
)
# 封面图 CDN 说明：API 返回的封面在 *.ymkizv84.work 等域名上，图片前 100 字节经 XOR 加密
# （站点前端 header-xor-image-v1 在浏览器端解密），OmniBox 无法直接解码。
# 实测 resource.2oeuwvpc.work / fsbd.oqzwn9fg.work 同路径返回未加密原图，封面统一改写到前者。
COVER_PLAIN_HOST = "resource.2oeuwvpc.work"
COVER_ENCRYPTED_HOST_SUFFIXES = (".ymkizv84.work", ".kaq1q3ms.work", ".ingqicww.work")

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Referer": f"{SITE_URL}/",
    "Origin": SITE_URL,
    "Accept": "application/json, text/plain, */*",
}


def build_url(path, params=None, base_url=None):
    url = urljoin(base_url or ACTIVE_SITE_URL, path)
    if not params:
        return url

    parts = urlsplit(url)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    query.update(
        (key, str(value))
        for key, value in params.items()
        if value is not None and value != ""
    )
    return urlunsplit(
        (parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment)
    )


async def guest_login(base_url):
    global ACTIVE_TOKEN
    device_id = f"h5-{uuid.uuid4()}"
    login_url = f"{base_url}/api/hongguo/redreels/app/auth/login"
    payload = json.dumps({
        "grantType": "guest",
        "deviceIdentifier": device_id,
        "platform": "H5_MOBILE",
        "appVersion": "1.0.0",
        "deviceName": HEADERS["User-Agent"][:80],
        "channelCode": "",
        "clientId": "hongguo-h5",
    }, ensure_ascii=False)
    await OmniBox.log("info", f"[2048成人短剧][guest-login] {login_url}")
    response = await OmniBox.request(login_url, {
        "method": "POST",
        "headers": {
            **HEADERS,
            "Referer": f"{base_url}/",
            "Origin": base_url,
            "Content-Type": "application/json;charset=UTF-8",
        },
        "body": payload,
    })
    status = response.get("statusCode")
    body = str(response.get("body") or "")
    if status != 200:
        raise RuntimeError(f"游客登录失败 HTTP {status}: {body[:300]}")
    result = json.loads(body)
    data = result.get("data") or {}
    token = data.get("accessToken")
    if result.get("code") != 200 or not token:
        raise RuntimeError(f"游客登录失败: {result.get('msg') or result}")
    ACTIVE_TOKEN = token
    return token


async def request_json(path, params=None, method="GET", body=None):
    global ACTIVE_SITE_URL, ACTIVE_TOKEN
    last_error = None

    for base_url in dict.fromkeys((ACTIVE_SITE_URL, *SITE_URL_FALLBACKS)):
        try:
            if not ACTIVE_TOKEN or base_url != ACTIVE_SITE_URL:
                await guest_login(base_url)

            url = build_url(f"/api/hongguo{path}", params, base_url)
            for attempt in range(2):
                request_headers = {
                    **HEADERS,
                    "Referer": f"{base_url}/",
                    "Origin": base_url,
                    "Authorization": f"Bearer {ACTIVE_TOKEN}",
                }
                if body is not None:
                    request_headers["Content-Type"] = "application/json;charset=UTF-8"

                await OmniBox.log("info", f"[2048成人短剧][request] {url}")
                response = await OmniBox.request(url, {
                    "method": method,
                    "headers": request_headers,
                    **({"body": body} if body is not None else {}),
                })
                status = response.get("statusCode")
                raw = str(response.get("body") or "").strip()

                if status != 200:
                    last_error = RuntimeError(f"HTTP {status} @ {base_url}: {raw[:300]}")
                    break
                if not raw:
                    last_error = RuntimeError(f"空响应 @ {base_url}")
                    break

                payload = json.loads(raw)
                code = payload.get("code") if isinstance(payload, dict) else None
                if code in (401, 403):
                    if attempt == 0:
                        ACTIVE_TOKEN = await guest_login(base_url)
                        continue
                    last_error = RuntimeError(f"认证失败 @ {base_url}: {payload.get('msg')}")
                    break
                if code not in (None, 200):
                    last_error = RuntimeError(
                        f"接口错误 @ {base_url}: code={code}, msg={payload.get('msg') or payload.get('message')}"
                    )
                    break

                ACTIVE_SITE_URL = base_url
                return payload

        except json.JSONDecodeError:
            last_error = RuntimeError(f"接口未返回 JSON @ {base_url}: {raw[:120]}")
        except Exception as error:
            last_error = error

    raise RuntimeError(
        "无法连接新版 2048 接口。"
        + (f" 最后错误：{last_error}" if last_error else "")
    )


def response_data(response, action):
    if isinstance(response, dict) and response.get("code") not in (None, 200):
        raise RuntimeError(
            f"{action}失败: {response.get('message') or 'code=' + str(response.get('code'))}"
        )
    if isinstance(response, dict):
        return response.get("data")
    return response


def plain_cover_url(url):
    """把 XOR 加密 CDN 的封面域名改写到返回未加密原图的域名，路径不变。"""
    if not url:
        return url
    parts = urlsplit(url)
    host = parts.hostname or ""
    if host.endswith(COVER_ENCRYPTED_HOST_SUFFIXES):
        netloc = COVER_PLAIN_HOST + (f":{parts.port}" if parts.port else "")
        return urlunsplit(
            (parts.scheme or "https", netloc, parts.path, parts.query, parts.fragment)
        )
    return url


def get_cover_url(item):
    if not isinstance(item, dict):
        return ""
    for key in (
        "coverUrl", "coverURL", "posterUrl", "poster",
        "imageUrl", "image", "vod_pic", "verticalCoverUrl",
        "horizontalCoverUrl", "thumbnailUrl", "thumb",
        "backgroundUrl", "coverImageUrl", "posterImageUrl",
    ):
        value = item.get(key)
        if isinstance(value, dict):
            value = (
                value.get("url") or value.get("src") or
                value.get("coverUrl") or value.get("path")
            )
        if value:
            result = str(value).strip()
            if result.startswith("//"):
                return plain_cover_url("https:" + result)
            if result.startswith(("http://", "https://")):
                return plain_cover_url(result)
            if result.startswith("/"):
                return urljoin(ACTIVE_SITE_URL, result)
    return ""


def format_cover(path):
    if not path:
        return ""
    path = str(path).strip()
    if path.startswith("//"):
        return plain_cover_url("https:" + path)
    if path.startswith(("http://", "https://")):
        return plain_cover_url(path)
    if path.startswith("/"):
        return urljoin(ACTIVE_SITE_URL, path)
    if path.startswith("hr-ai/"):
        return f"https://{COVER_PLAIN_HOST}/" + path
    if "/hr-ai/images/" in path:
        base = f"https://{COVER_PLAIN_HOST}"
        return base + ("/" + path if not path.startswith("/") else path)
    return urljoin(ACTIVE_SITE_URL + "/", path)


def format_duration(seconds):
    try:
        total_seconds = int(seconds or 0)
    except (TypeError, ValueError):
        return ""
    if total_seconds <= 0:
        return ""

    total_minutes, remainder = divmod(total_seconds, 60)
    hours, minutes = divmod(total_minutes, 60)
    if hours:
        return f"{hours:02d}:{minutes:02d}:{remainder:02d}"
    return f"{total_minutes:02d}:{remainder:02d}"


def make_video_id(kind, item):
    title = quote(str(item.get("title") or ""), safe="")
    cover = quote(get_cover_url(item), safe="")
    if kind == "drama":
        content_id = item.get("dramaId") or item.get("contentId")
        return f"drama@@{content_id}@@{title}@@{cover}"

    content_id = item.get("videoId") or item.get("contentId")
    video_url = quote(str(item.get("videoUrl") or ""), safe="")
    return f"video@@{content_id}@@{video_url}@@{title}@@{cover}"


def format_video(item, kind=None):
    if kind is None:
        kind = "video" if item.get("directPlay") or item.get("contentType") == "SINGLE_VIDEO" else "drama"

    title = str(item.get("title") or item.get("vod_name") or "")
    category_name = str(item.get("primaryCategoryName") or item.get("secondaryCategoryName") or "")
    if kind == "drama":
        episode_count = item.get("episodeCount") or item.get("totalEpisodes") or ""
        score = item.get("score")
        remarks = ""
        if score:
            remarks = f"评分:{score}"
        if episode_count:
            remarks = f"{remarks} | 共{episode_count}集" if remarks else f"共{episode_count}集"
    else:
        remarks = str(item.get("episodeLabel") or category_name)

    vod_id = make_video_id(kind, item)
    return {
        "vod_id": vod_id,
        "vod_name": title,
        "vod_pic": format_cover(get_cover_url(item)),
        "type_name": category_name,
        "vod_remarks": remarks,
    }


def parse_video_id(video_id):
    parts = str(video_id).split("@@")
    try:
        if parts[0] == "drama" and len(parts) == 4:
            return {
                "kind": "drama",
                "id": parts[1],
                "title": unquote(parts[2]),
                "cover": unquote(parts[3]),
            }
        if parts[0] == "video" and len(parts) == 5:
            return {
                "kind": "video",
                "id": parts[1],
                "video_url": unquote(parts[2]),
                "title": unquote(parts[3]),
                "cover": unquote(parts[4]),
            }
    except (IndexError, ValueError):
        return None
    return None


def positive_page(value):
    try:
        return max(1, int(value or 1))
    except (TypeError, ValueError):
        return 1


async def home(params, context):
    await OmniBox.log("info", "获取首页分类")
    classes = [
        {"type_id": SHORT_DRAMA_TID, "type_name": "🔥 AI短剧"},
        {"type_id": "latest", "type_name": "最新短剧"},
        {"type_id": "2048", "type_name": "2048精选"},
        {"type_id": "精品", "type_name": "精品短剧"},
    ]
    # 按 OmniBox 模板，home 需同时返回推荐列表（取精选原创第一页）
    items = []
    try:
        response = await request_json(API_SHORT_DRAMAS, {"pageNum": 1, "pageSize": 20})
        data = response_data(response, "获取首页推荐")
        if isinstance(data, dict):
            items = [format_video(item) for item in (data.get("rows") or [])]
    except Exception as error:
        await OmniBox.log("warn", f"首页推荐列表获取失败，仅返回分类: {error}")
    return {"class": classes, "list": items}


async def category(params, context):
    category_id = str(params.get("categoryId") or SHORT_DRAMA_TID)
    if not category_id:
        raise ValueError("分类ID不能为空")
    page = positive_page(params.get("page"))

    if category_id == SHORT_DRAMA_TID:
        path = API_SHORT_DRAMAS
        query = {"pageNum": page, "pageSize": 20}
    elif category_id == "latest":
        path = API_VIDEOS
        query = {"pageNum": page, "pageSize": 20, "primaryCategoryId": PRIMARY_CATEGORY_ID, "sort": "LATEST"}
    elif category_id == "2048":
        path = API_VIDEOS
        query = {"pageNum": page, "pageSize": 20, "secondaryCategoryId": SECONDARY_CATEGORY_IDS[0], "sort": "COMPREHENSIVE"}
    elif category_id == "精品":
        path = API_VIDEOS
        query = {"pageNum": page, "pageSize": 20, "secondaryCategoryId": SECONDARY_CATEGORY_IDS[1], "sort": "COMPREHENSIVE"}
    else:
        path = API_VIDEOS
        query = {"pageNum": page, "pageSize": 20, "primaryCategoryId": PRIMARY_CATEGORY_ID, "sort": "COMPREHENSIVE"}

    response = await request_json(path, query)
    data = response_data(response, "获取分类列表")
    if not isinstance(data, dict):
        raise RuntimeError("分类列表响应格式无效")

    items = data.get("rows") or []
    total = int(data.get("total") or len(items) or 0)
    page_size = int(data.get("pageSize") or 20)
    pagecount = max(1, (total + page_size - 1) // page_size)
    return {
        "page": page,
        "pagecount": pagecount,
        "total": total,
        "list": [format_video(item) for item in items],
    }


async def detail(params, context):
    video_id = str(params.get("videoId") or "")
    if not video_id:
        raise ValueError("videoId 不能为空")

    video = parse_video_id(video_id)
    if not video:
        raise ValueError(f"无法识别的视频ID: {video_id}")

    title = video.get("title") or "视频详情"
    cover = video.get("cover") or ""
    source_name = "专线播放"
    episodes = []

    if video["kind"] == "drama":
        detail_path = f"{API_SHORT_DRAMA_DETAIL}{quote(video['id'], safe='')}"
        detail_response = await request_json(detail_path)
        drama = response_data(detail_response, "获取短剧详情")
        if not isinstance(drama, dict):
            raise RuntimeError("短剧详情响应格式无效")

        title = str(drama.get("title") or title)
        cover = get_cover_url(drama) or cover
        source_name = "AI短剧专线"

        episode_path = f"/redreels/app/dramas/{quote(video['id'], safe='')}/episodes"
        episode_response = await request_json(episode_path)
        episode_items = response_data(episode_response, "获取剧集列表")
        if not isinstance(episode_items, list):
            raise RuntimeError("剧集列表响应格式无效")

        for episode in episode_items:
            episode_id = episode.get("episodeId")
            if episode_id:
                episode_no = episode.get("episodeNumber") or episode.get("episodeNo") or 1
                episodes.append({
                    "name": f"第{episode_no}集",
                    "playId": str(episode_id),
                })
    elif video.get("video_url"):
        episodes.append({"name": "正片", "playId": video.get("video_url")})

    return {
        "list": [{
            "vod_id": video_id,
            "vod_name": title,
            "vod_pic": format_cover(cover),
            "vod_play_sources": [{"name": source_name, "episodes": episodes}],
        }]
    }


async def search(params, context):
    keyword = str(params.get("keyword") or params.get("wd") or "").strip()
    if not keyword:
        return {"page": 1, "pagecount": 0, "total": 0, "list": []}

    page = positive_page(params.get("page"))
    response = await request_json(
        API_SEARCH,
        {"pageNum": page, "pageSize": 20, "keyword": keyword},
    )
    data = response_data(response, "搜索视频")
    if not isinstance(data, dict):
        raise RuntimeError("搜索响应格式无效")

    items = data.get("rows") or []
    total = int(data.get("total") or len(items) or 0)
    page_size = int(data.get("pageSize") or 20)
    pagecount = max(1, (total + page_size - 1) // page_size) if total else 0
    return {
        "page": page,
        "pagecount": pagecount,
        "total": total,
        "list": [format_video(item) for item in items],
    }


async def play(params, context):
    play_id = str(params.get("playId") or "")
    if not play_id:
        raise ValueError("playId 不能为空")

    if play_id.startswith(("http://", "https://")):
        url = play_id
    else:
        playback_path = f"/redreels/app/dramas/episodes/{quote(play_id, safe='')}/playback"
        response = await request_json(playback_path)
        data = response_data(response, "获取播放地址")
        if not isinstance(data, dict):
            raise RuntimeError("播放地址响应格式无效")
        url = data.get("playUrl") or data.get("videoUrl") or ""

    if not url:
        raise RuntimeError("未获取到播放地址")
    return {
        "urls": [{"name": "播放", "url": str(url)}],
        "flag": params.get("flag") or "play",
        "header": HEADERS,
        "parse": 0,
    }


if __name__ == "__main__":
    run(
        {
            "home": home,
            "category": category,
            "detail": detail,
            "search": search,
            "play": play,
        }
    )
