# -*- coding: utf-8 -*-
"""
اتصال وب‌سایت پزشکآن به اپ (CRM) از طریق API عمومی اپ.

منبع حقیقت برای «مطب‌ها/پزشکان قابل نوبت‌دهی» و «نوبت‌های خالی» خود اپ است؛
وب‌سایت فقط می‌خواند، کش می‌کند و کاربر را برای ثبت نوبت به صفحهٔ نوبت سریع اپ می‌فرستد.
دیتابیس وب‌سایت (مقالات، لیدها و ...) کاملاً جدا از دیتابیس اپ است.

- تماس‌ها فقط GET و با timeout کوتاه‌اند؛ اگر اپ لحظه‌ای در دسترس نباشد، آخرین دادهٔ سالم برگردانده می‌شود.
- روی سرور به‌صورت داخلی (CRM_INTERNAL_URL=http://127.0.0.1:8000 + CRM_HOST_HEADER) صدا زده می‌شود.
"""

import json
import logging
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)

DIRECTORY_TTL = 300          # تازه‌سازی فهرست مطب‌ها هر ۵ دقیقه
SLOTS_TTL = 120              # تازه‌سازی نوبت‌های خالی هر ۲ دقیقه
STALE_TTL = 7 * 24 * 3600    # نگه‌داری آخرین دادهٔ سالم برای زمان قطعی اپ

# همان عنوان‌های تخصص اپ (smart-nobat-front/src/utils/specialtyConfig.js)
SPECIALTY_TITLES = {
    "physical_medicine": "متخصص طب فیزیکی و توانبخشی",
    "colorectal": "فوق‌تخصص جراحی کولورکتال",
    "cosmetic_surgery": "متخصص جراحی زیبایی و پلاستیک",
    "cardiology": "متخصص بیماری‌های قلب و عروق",
    "orthopedics": "متخصص جراحی استخوان و مفاصل (ارتوپدی)",
    "dermatology": "متخصص پوست و مو",
    "dentistry": "دندان‌پزشکی",
    "general": "پزشک عمومی",
}


def _cfg(name, default=""):
    return str(getattr(settings, name, default) or default).rstrip("/")


def public_app_url():
    return _cfg("CRM_PUBLIC_URL", "https://app.pezeshk-on.ir")


def quick_booking_url(slug):
    return f"{public_app_url()}/{urllib.parse.quote(slug, safe='')}/quick-booking"


def _get_json(path, extra_headers=None):
    base = _cfg("CRM_INTERNAL_URL", "https://app.pezeshk-on.ir")
    url = f"{base}{path}"
    headers = {"Accept": "application/json", "User-Agent": "pezeshkan-website/1.0"}
    host = _cfg("CRM_HOST_HEADER", "")
    if host:
        headers["Host"] = host
        # تماس داخلی http است؛ تا آدرس‌های ساخته‌شده در اپ (عکس پزشک و ...) https باشند
        headers["X-Forwarded-Proto"] = "https"
    token = _cfg("CRM_INTERNAL_TOKEN", "")
    if token:
        headers["X-Internal-Token"] = token
    if extra_headers:
        headers.update(extra_headers)
    req = urllib.request.Request(url, headers=headers, method="GET")
    timeout = float(getattr(settings, "CRM_TIMEOUT", 4) or 4)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        if resp.status != 200:
            raise RuntimeError(f"CRM {path} -> HTTP {resp.status}")
        return json.loads(resp.read().decode("utf-8"))


def _cached(key, ttl, loader):
    """دادهٔ تازه از کش؛ وگرنه از اپ؛ اگر اپ خطا داد، آخرین دادهٔ سالم (stale)."""
    hit = cache.get(key)
    if hit is not None:
        return hit
    try:
        data = loader()
        cache.set(key, data, ttl)
        cache.set(f"{key}:stale", data, STALE_TTL)
        return data
    except Exception as exc:  # شبکه/timeout/پاسخ نامعتبر
        logger.warning("CRM fetch failed for %s: %s", key, exc)
        stale = cache.get(f"{key}:stale")
        if stale is not None:
            # برای اینکه در قطعی هر درخواست دوباره منتظر timeout نماند
            cache.set(key, stale, 30)
            return stale
        return None


def get_clinic_directory():
    """فهرست مطب‌های فعال اپ (همان /api/v1/clinic/public/directory/). در قطعی کامل: []"""
    def load():
        data = _get_json("/api/v1/clinic/public/directory/")
        results = data.get("results") if isinstance(data, dict) else data
        if not isinstance(results, list):
            raise ValueError("unexpected directory payload")
        return [c for c in results if isinstance(c, dict) and c.get("slug")]

    excluded = set(getattr(settings, "CRM_EXCLUDE_SLUGS", []) or [])
    return [c for c in (_cached("crm:directory", DIRECTORY_TTL, load) or []) if c.get("slug") not in excluded]


def get_next_slots(slug, limit=6):
    """چند نوبت خالی بعدیِ یک مطب از اپ (ویزیت حضوری). در خطا: []"""
    slug = str(slug or "").strip()
    if not slug:
        return []

    def load():
        data = _get_json("/api/v1/patient/slots/quick/", {"X-Clinic-Slug": slug})
        slots = data.get("slots") if isinstance(data, dict) else None
        if not isinstance(slots, list):
            raise ValueError("unexpected slots payload")
        out = []
        for s in slots:
            if not isinstance(s, dict) or not s.get("date") or not s.get("time"):
                continue
            out.append({"date": str(s["date"]), "time": str(s["time"])})
        return out

    slots = _cached(f"crm:slots:{slug}", SLOTS_TTL, load) or []
    return slots[:limit]


def get_clinic_doctors(slug):
    """پروفایل عمومی پزشکان یک مطب از اپ: نام، تخصص، عکس، نظام پزشکی، بیوگرافی، سوابق. در خطا: []"""
    slug = str(slug or "").strip()
    if not slug:
        return []

    def load():
        data = _get_json("/api/v1/patient/doctors/", {"X-Clinic-Slug": slug})
        if not isinstance(data, list):
            raise ValueError("unexpected doctors payload")
        out = []
        for d in data:
            if not isinstance(d, dict):
                continue
            creds = d.get("credentials") if isinstance(d.get("credentials"), list) else []
            out.append({
                "id": str(d.get("id") or ""),
                "name": str(d.get("name") or ""),
                "specialty": specialty_title(d.get("specialty")),
                "avatar": absolute_app_url(d.get("avatar")),
                "mcNumber": str(d.get("medical_council_code") or ""),
                "bio": str(d.get("bio") or ""),
                "credentials": [
                    {"icon": str(c.get("icon") or ""), "label": str(c.get("label") or "")}
                    for c in creds if isinstance(c, dict) and c.get("label")
                ],
                "categories": [str(c) for c in (d.get("available_categories") or []) if c],
            })
        return out

    return _cached(f"crm:doctors:{slug}", 600, load) or []


def absolute_app_url(url):
    """مسیرهای نسبی اپ (مثل /media/...) روی دامنهٔ اپ‌اند نه وب‌سایت."""
    url = str(url or "").strip()
    if url.startswith("/") and not url.startswith("//"):
        return f"{public_app_url()}{url}"
    return url


def specialty_title(code):
    code = str(code or "").strip()
    return SPECIALTY_TITLES.get(code, code)


def doctors_for_site(enrich=None, with_slots=True):
    """
    مطب‌های اپ به قالبی که صفحه‌های وب‌سایت می‌شناسند (Doctor.to_dict).
    enrich: dict اسلاگ → دادهٔ تکمیلی وب‌سایت (عکس، عنوان، امتیاز ...) که مدیر محتوا در پنل وب‌سایت وارد کرده.
    """
    enrich = enrich or {}
    doctors = []
    for clinic in get_clinic_directory():
        doctors.append(build_doctor(clinic, enrich.get(clinic["slug"]) or {}, with_slots=with_slots))
    return doctors


def build_doctor(clinic, extra=None, with_slots=True, with_profile=True):
    """
    یک مطب اپ → کارت/پروفایل پزشک برای وب‌سایت.
    اولویت داده: اطلاعات خود اپ (که پزشک در پنلش ویرایش می‌کند)؛ داده‌ی وب‌سایت فقط جای خالی را پر می‌کند.
    """
    extra = extra or {}
    slug = clinic["slug"]
    slots = get_next_slots(slug) if with_slots else []
    team = get_clinic_doctors(slug) if with_profile else []
    lead = team[0] if team else {}
    title = specialty_title(clinic.get("specialty"))
    # برای مطب تک‌پزشک، پروفایل همان پزشک؛ برای کلینیک چندپزشکه پروفایل‌ها در «team» می‌آیند
    solo = len(team) <= 1
    return {
        "id": slug,
        "name": (lead.get("name") if solo else "") or clinic.get("doctor_name") or clinic.get("name") or "",
        "clinicName": clinic.get("name") or "",
        "clinicSlug": slug,
        "centerType": clinic.get("center_type") or "solo",
        "quickBookingUrl": quick_booking_url(slug),
        "profileUrl": f"/doctors/{urllib.parse.quote(slug, safe='')}",
        "title": (lead.get("specialty") if solo else "") or title or extra.get("title") or "",
        "mcNumber": (lead.get("mcNumber") if solo else "") or extra.get("mcNumber") or "",
        "bio": (lead.get("bio") if solo else "") or "",
        "credentials": (lead.get("credentials") if solo else []) or [],
        "team": team if not solo else [],
        "dept": title or extra.get("dept") or "",
        "pillarSlug": extra.get("pillarSlug") or "",
        "rating": extra.get("rating") if extra.get("reviewsCount") else None,
        "reviewsCount": extra.get("reviewsCount") or 0,
        # مطب تک‌پزشک: لوگوی مطب جای عکس پزشک نمی‌نشیند؛ بدون عکس، صفحه آیکن پزشک نشان می‌دهد
        "avatar": (lead.get("avatar") if solo else "") or extra.get("avatar") or ("" if solo else absolute_app_url(clinic.get("logo_url"))),
        "available": bool(slots),
        "workHours": extra.get("workHours") or "",
        "address": clinic.get("address") or extra.get("address") or "",
        "phone": clinic.get("phone") or extra.get("phone") or "",
        "nextSlots": slots,
        "timeSlots": [],
        "services": (lead.get("categories") if solo else []) or extra.get("services") or [],
        "source": "app",
    }


def get_doctor_by_slug(slug, enrich=None):
    for clinic in get_clinic_directory():
        if clinic.get("slug") == slug:
            return build_doctor(clinic, (enrich or {}).get(slug) or {})
    return None


# ══════════════════════════════════════════════════════════════
# پزشک‌محور (API عمومی جدید اپ): پزشک اسلاگ خودش را دارد و در چند مرکز فعالیت می‌کند.
#   /doctors/<اسلاگ پزشک>   /centers/<اسلاگ مرکز>
# همهٔ تابع‌ها در قطعی اپ None برمی‌گردانند تا صفحه‌ها به مسیر قدیمی (مطب‌محور) برگردند.
# ══════════════════════════════════════════════════════════════

PUBLIC_TTL = 120
REFERENCE_TTL = 3600


class NotFound(Exception):
    """اپ گفت پیدا نشد؛ redirect_to اگر اسلاگ قدیمی است."""
    def __init__(self, redirect_to=None):
        super().__init__(redirect_to or "not found")
        self.redirect_to = redirect_to


def _get_public(path, params=None):
    query = f"?{urllib.parse.urlencode(params)}" if params else ""
    try:
        return _get_json(f"/api/v1/clinic/public/{path}{query}")
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            try:
                body = json.loads(exc.read().decode("utf-8"))
            except Exception:
                body = {}
            raise NotFound(body.get("redirect_to"))
        raise


def _cached_public(key, ttl, path, params=None):
    """مثل _cached؛ ولی «پیدا نشد» را هم (کوتاه) کش می‌کند و از stale برای ۴۰۴ استفاده نمی‌کند."""
    hit = cache.get(key)
    if hit is not None:
        if isinstance(hit, dict) and hit.get("__not_found__"):
            raise NotFound(hit.get("redirect_to"))
        return hit
    try:
        data = _get_public(path, params)
    except NotFound as nf:
        cache.set(key, {"__not_found__": True, "redirect_to": nf.redirect_to}, 60)
        raise
    except Exception as exc:
        logger.warning("CRM public fetch failed for %s: %s", key, exc)
        stale = cache.get(f"{key}:stale")
        if stale is not None:
            cache.set(key, stale, 30)
        return stale
    cache.set(key, data, ttl)
    cache.set(f"{key}:stale", data, STALE_TTL)
    return data


def _excluded_slugs():
    """مراکزی که وب‌سایت نشان نمی‌دهد (مثل مطب دمو) — همان CRM_EXCLUDE_SLUGS فهرست قدیمی."""
    return set(getattr(settings, "CRM_EXCLUDE_SLUGS", []) or [])


def without_excluded(doctor):
    """مراکز مستثنا از پزشک حذف می‌شوند؛ اگر مرکزی نماند None (پزشک در سایت دیده نمی‌شود)."""
    if not doctor:
        return None
    excluded = _excluded_slugs()
    centers = [c for c in doctor.get("centers") or [] if c.get("slug") not in excluded]
    if doctor.get("centers") and not centers:
        return None
    return {**doctor, "centers": centers}


def _safe_slug(slug):
    return urllib.parse.quote(str(slug or "").strip().lower(), safe="")


def get_public_doctor(slug):
    """جزئیات پزشک یا None (قطعی). NotFound(redirect_to) اگر نیست/اسلاگ قدیمی است."""
    data = _cached_public(f"crm:pdoc:{_safe_slug(slug)}", PUBLIC_TTL, f"doctors/{_safe_slug(slug)}/")
    if data and without_excluded(data) is None:
        raise NotFound()
    return without_excluded(data)


def get_public_center(slug):
    if str(slug or "").strip().lower() in _excluded_slugs():
        raise NotFound()
    return _cached_public(f"crm:pcenter:{_safe_slug(slug)}", PUBLIC_TTL, f"centers/{_safe_slug(slug)}/")


def search_public_doctors(q="", specialty="", city="", province="", region="", limit=24, offset=0):
    params = {k: v for k, v in {
        "q": str(q or "").strip()[:80], "specialty": specialty, "city": city, "province": province,
        "region": region, "limit": limit, "offset": offset,
    }.items() if v not in ("", None)}
    key = "crm:psearch:" + urllib.parse.urlencode(sorted(params.items()))
    try:
        data = _cached_public(key[:240], PUBLIC_TTL, "doctors/", params)
    except NotFound:
        # این مسیر هیچ‌وقت ۴۰۴ واقعی نمی‌دهد؛ ۴۰۴ یعنی نسخهٔ اپ هنوز API جدید را ندارد ← فهرست قدیمی
        return None
    if data is None:
        return None
    rows = [r for r in (without_excluded(d) for d in data.get("results") or []) if r]
    hidden = len(data.get("results") or []) - len(rows)
    return {"count": max(0, int(data.get("count") or 0) - hidden), "results": rows}


def suggest(q):
    q = str(q or "").strip()[:60]
    if len(q) < 2:
        return {"specialties": [], "doctors": []}
    try:
        data = _cached_public(f"crm:psuggest:{urllib.parse.quote(q)}"[:240], 300, "suggest/", {"q": q}) or {}
    except NotFound:
        data = {}
    return {
        "specialties": data.get("specialties") or [],
        "doctors": [d for d in (without_excluded(x) for x in data.get("doctors") or []) if d],
    }


def get_specialties():
    try:
        return _cached_public("crm:pspecialties", REFERENCE_TTL, "specialties/") or {"results": [], "body_regions": {}}
    except NotFound:
        return {"results": [], "body_regions": {}}


def get_provinces():
    try:
        return (_cached_public("crm:pprovinces", REFERENCE_TTL, "provinces/") or {}).get("results", [])
    except NotFound:
        return []


def get_cities(province_id):
    if not str(province_id or "").isdigit():
        return []
    try:
        return (_cached_public(f"crm:pcities:{province_id}", REFERENCE_TTL, "cities/", {"province": province_id}) or {}).get("results", [])
    except NotFound:
        return []


def doctor_title(d):
    spec = d.get("specialty") or {}
    return spec.get("doctor_title") or spec.get("title") or specialty_title(d.get("specialty_text"))


def safe_http_url(value):
    """فقط لینک http(s)؛ هر چیز دیگر (مثل javascript:) خالی می‌شود."""
    value = str(value or "").strip()
    return value if value.lower().startswith(("https://", "http://")) else ""


def site_doctor(d):
    """
    کارت/پروفایل پزشک از API پزشک‌محور → همان قالبی که portal/doctors.html می‌شناسد
    (+ centers: محل‌های فعالیت، هر کدام با لینک رزرو همان پزشک در همان مرکز).
    """
    centers = []
    for c in d.get("centers") or []:
        centers.append({
            "slug": c.get("slug") or "",
            "name": c.get("name") or "",
            "centerType": c.get("center_type") or "solo",
            "city": c.get("city_name") or "",
            "province": c.get("province_name") or "",
            "address": c.get("address") or "",
            "phone": c.get("phone") or "",
            "bookingUrl": f"{public_app_url()}{c['booking_path']}" if c.get("booking_path") else quick_booking_url(c.get("slug") or ""),
            "centerUrl": f"/centers/{_safe_slug(c.get('slug'))}",
            "nextSlots": c.get("next_slots") or [],
            "mapGoogle": safe_http_url(c.get("map_google")),
            "mapNeshan": safe_http_url(c.get("map_neshan")),
            "mapBalad": safe_http_url(c.get("map_balad")),
        })
    first = centers[0] if centers else {}
    nxt = d.get("next_slot")
    slots = first.get("nextSlots") or ([nxt] if nxt else [])
    extras = [s.get("title") for s in (d.get("extra_specialties") or []) if s and s.get("title")]
    return {
        "id": d.get("slug") or "",
        "slug": d.get("slug") or "",
        "name": d.get("name") or "",
        "title": doctor_title(d) or "",
        "specialtyCode": (d.get("specialty") or {}).get("code") or "",
        "extraSpecialties": extras,
        "mcNumber": d.get("medical_council_code") or "",
        "bio": d.get("bio") or "",
        "credentials": d.get("credentials") or [],
        "avatar": absolute_app_url(d.get("avatar")),
        "profileUrl": f"/doctors/{_safe_slug(d.get('slug'))}",
        "quickBookingUrl": first.get("bookingUrl") or "",
        "clinicName": first.get("name") or "",
        "clinicSlug": first.get("slug") or "",
        "address": first.get("address") or "",
        "phone": first.get("phone") or d.get("secretary_phone") or "",
        "city": first.get("city") or "",
        "centers": centers,
        "nextSlots": slots,
        "available": bool(nxt or slots),
        "team": [],
        "services": [],
        "source": "app-provider",
    }


def site_doctor_card(d):
    """کارت فهرست/جستجو (centers فقط نام و شهر دارند)."""
    out = site_doctor(d)
    nxt = d.get("next_slot")
    out["nextSlots"] = [nxt] if nxt else []
    out["available"] = bool(nxt)
    out["cities"] = sorted({c.get("city_name") for c in d.get("centers") or [] if c.get("city_name")})
    return out


def site_center(c):
    """صفحهٔ مرکز از API پزشک‌محور → قالب portal/doctors.html (کلید center)."""
    doctors = []
    for d in c.get("doctors") or []:
        card = site_doctor_card(d)
        card["bookingUrl"] = f"{public_app_url()}{d['booking_path']}" if d.get("booking_path") else ""
        card["nextSlots"] = d.get("next_slots") or []
        card["available"] = bool(card["nextSlots"])
        doctors.append(card)
    return {
        "slug": c.get("slug") or "",
        "name": c.get("name") or "",
        "centerType": c.get("center_type") or "solo",
        "city": c.get("city_name") or "",
        "province": c.get("province_name") or "",
        "address": c.get("address") or "",
        "phone": c.get("phone") or "",
        "logo": absolute_app_url(c.get("logo_url")),
        "bookingUrl": f"{public_app_url()}{c['booking_path']}" if c.get("booking_path") else quick_booking_url(c.get("slug") or ""),
        "mapGoogle": safe_http_url(c.get("map_google")),
        "mapNeshan": safe_http_url(c.get("map_neshan")),
        "mapBalad": safe_http_url(c.get("map_balad")),
        "doctors": doctors,
    }


def flat_specialties():
    """[{code, title}] — والدها و بعد زیرشاخه‌ها (برای فیلتر و پیشنهاد)."""
    out = []
    for r in (get_specialties() or {}).get("results", []):
        out.append({"code": r.get("code"), "title": r.get("title"), "parent": ""})
        for ch in r.get("children") or []:
            out.append({"code": ch.get("code"), "title": ch.get("title"), "parent": r.get("code")})
    return [s for s in out if s.get("code")]
