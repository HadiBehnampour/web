# -*- coding: utf-8 -*-
"""
Pezeshkan Medical Ecosystem - Enterprise Middleware Layer
Includes Dynamic SEO Redirect Engine & Clinical Security Headers
Built on Django's canonical MiddlewareMixin for seamless sync & async execution.
"""

import re
import time
import concurrent.futures
from django.conf import settings
from django.db import models
from django.http import HttpResponsePermanentRedirect, HttpResponseRedirect, HttpResponse
from django.utils import timezone
from django.utils.deprecation import MiddlewareMixin

# Bounded executor for logging hits without crashing under high concurrency
_HIT_EXECUTOR = concurrent.futures.ThreadPoolExecutor(max_workers=4, thread_name_prefix="RedirectLogger")
_REDIRECTS_CACHE = None
_REDIRECTS_CACHE_TIME = 0


def _record_redirect_hit(redirect_id):
    def _worker():
        try:
            from apps.pezeshkan_core.models import Redirect
            Redirect.objects.filter(id=redirect_id).update(
                hit_count=models.F('hit_count') + 1,
                last_hit=timezone.now()
            )
        except Exception:
            pass
    try:
        _HIT_EXECUTOR.submit(_worker)
    except Exception:
        pass


def get_active_redirects():
    global _REDIRECTS_CACHE, _REDIRECTS_CACHE_TIME
    now = time.time()
    if _REDIRECTS_CACHE is not None and (now - _REDIRECTS_CACHE_TIME) < 60:
        return _REDIRECTS_CACHE
    try:
        from apps.pezeshkan_core.models import Redirect
        _REDIRECTS_CACHE = list(Redirect.objects.filter(is_active=True))
        _REDIRECTS_CACHE_TIME = now
    except Exception:
        _REDIRECTS_CACHE = []
    return _REDIRECTS_CACHE


class RedirectAndSecurityMiddleware(MiddlewareMixin):
    """
    Handles dynamic SEO redirects, appointment booking aliases, and security headers.
    High-concurrency optimized with in-memory caching and bounded thread pool.
    Fully compatible with sync views, async views, WSGI, and ASGI via MiddlewareMixin.
    """
    # مسیرهای API که بازدیدکنندهٔ عمومی مجاز است در آن‌ها بنویسد (فرم‌ها)؛ هر نوشتن دیگری فقط برای مدیر
    PUBLIC_WRITE_PATHS = {
        '/api/login', '/api/logout',
        '/api/v1/leads/start', '/api/start-lead',
        '/api/subscribers', '/api/contact',
        '/api/appointments',  # پاسخ 410 می‌دهد (نوبت‌دهی در اپ)
    }
    ADMIN_ONLY_PATHS = {
        '/api/v1/newsletter/seed-sample',
    }
    SAFE_METHODS = ('GET', 'HEAD', 'OPTIONS')

    def _guard_api(self, request):
        path = request.path.rstrip('/') or '/'
        if not path.startswith('/api/'):
            return None
        needs_admin = (
            path.startswith('/api/admin')
            or path in self.ADMIN_ONLY_PATHS
            or (request.method not in self.SAFE_METHODS and path not in self.PUBLIC_WRITE_PATHS)
        )
        if not needs_admin:
            return None
        from apps.pezeshkan_core.views import is_admin
        if is_admin(request):
            return None
        from django.http import JsonResponse
        return JsonResponse({"success": False, "error": "دسترسی غیرمجاز"}, status=403)

    def process_request(self, request):
        denied = self._guard_api(request)
        if denied is not None:
            return denied

        path = request.path
        raw_query = request.META.get('QUERY_STRING', '')

        # 1. Appointment System Aliases (Always 301 Redirect)
        if path.rstrip('/') in ('/nobat', '/nobat-dehi', '/reserve', '/booking', '/appointment'):
            target = getattr(settings, 'APPOINTMENT_SYSTEM_URL', '') or '/appointments'
            if raw_query:
                target += f"?{raw_query}"
            return HttpResponsePermanentRedirect(target)

        # 2. Dynamic SEO Redirects (Skip for static, media, admin, and api)
        if not path.startswith(('/static/', '/uploads/', '/api/', '/admin/')):
            try:
                active_rules = get_active_redirects()
                clean_path = path.rstrip('/') or '/'
                for rule in active_rules:
                    rule_source = rule.source.strip()
                    rule_clean = rule_source.rstrip('/') or '/'

                    matched = False
                    target_url = None
                    if rule.match_type == 'exact' and clean_path == rule_clean:
                        matched = True
                        target_url = rule.target
                    elif rule.match_type == 'prefix' and clean_path.startswith(rule_clean):
                        matched = True
                        suffix = clean_path[len(rule_clean):]
                        target_url = rule.target.rstrip('/') + suffix
                    elif rule.match_type == 'regex':
                        try:
                            if re.search(rule_source, path):
                                matched = True
                                target_url = re.sub(rule_source, rule.target, path)
                        except Exception:
                            continue

                    if matched and target_url and target_url.rstrip('/') != clean_path:
                        _record_redirect_hit(rule.id)
                        if rule.preserve_query and raw_query:
                            sep = '&' if '?' in target_url else '?'
                            target_url = f"{target_url}{sep}{raw_query}"

                        if rule.status_code == 301:
                            return HttpResponsePermanentRedirect(target_url)
                        elif rule.status_code == 302:
                            return HttpResponseRedirect(target_url)
                        elif rule.status_code == 410:
                            return HttpResponse("410 Gone - This resource has been permanently removed.", status=410)
            except Exception:
                pass

        return None

    def process_response(self, request, response):
        response['X-Content-Type-Options'] = 'nosniff'
        response['X-Frame-Options'] = 'SAMEORIGIN'
        response['Referrer-Policy'] = 'strict-origin-when-cross-origin'
        response['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=()'

        # HTML و API همیشه تازه؛ فایل‌های ثابت (فونت، تصویر، css/js) کش کوتاه برای سرعت
        ctype = response.get('Content-Type', '') or ''
        is_asset = response.status_code == 200 and request.method == 'GET' and not request.path.startswith('/api/') and not ctype.startswith('text/html') and not ctype.startswith('application/json')
        if is_asset:
            response['Cache-Control'] = 'public, max-age=3600'
        else:
            response['Cache-Control'] = 'no-cache, no-store, must-revalidate, max-age=0'
            response['Pragma'] = 'no-cache'
            response['Expires'] = '0'

        # آدرس اپ در همهٔ صفحه‌های HTML (هر مسیری که تولیدشان کند) از CRM_PUBLIC_URL بیاید
        if ctype.startswith('text/html') and not getattr(response, 'streaming', False):
            try:
                from apps.pezeshkan_core.views import apply_app_url
                body = response.content.decode('utf-8')
                new_body = apply_app_url(body)
                if new_body != body:
                    response.content = new_body.encode('utf-8')
                    # CommonMiddleware طول قبلی را گذاشته؛ با طول اشتباه مرورگر منتظر بایت‌های باقی‌مانده می‌ماند
                    if response.has_header('Content-Length'):
                        response['Content-Length'] = str(len(response.content))
            except Exception:
                pass

        # Intercept any leaked Django technical 404 debug screen and replace with clean Pezeshkan 404
        if response.status_code == 404:
            content = getattr(response, 'content', b'')
            if b'Using the URLconf defined in' in content or b'Page not found (404)' in content:
                from apps.pezeshkan_core.views import custom_404_view
                return custom_404_view(request)

        return response
