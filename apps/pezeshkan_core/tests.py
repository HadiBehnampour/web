# -*- coding: utf-8 -*-
"""تست‌های اتصال وب‌سایت به اپ: آدرس اپ فقط از CRM_PUBLIC_URL می‌آید."""
from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase, override_settings

from apps.pezeshkan_core.middleware import RedirectAndSecurityMiddleware

from apps.pezeshkan_core import views
from apps.pezeshkan_core.models import Doctor

PROD = "https://app.pezeshk-on.ir"
LOCAL = "http://localhost:5173"


class AppUrlTests(SimpleTestCase):
    @override_settings(CRM_PUBLIC_URL=PROD)
    def test_production_default_is_untouched(self):
        text = f'<a href="{PROD}/demo">demo</a>'
        self.assertEqual(views.apply_app_url(text), text)

    @override_settings(CRM_PUBLIC_URL=LOCAL)
    def test_local_url_replaces_every_occurrence(self):
        out = views.apply_app_url(f'<a href="{PROD}/demo"></a><a href="{PROD}/auth"></a>')
        self.assertNotIn(PROD, out)
        self.assertEqual(out.count(f"{LOCAL}/"), 2)

    @override_settings(CRM_PUBLIC_URL=LOCAL)
    def test_doctor_quick_booking_url_uses_setting(self):
        doc = Doctor(clinic_slug="dr-test")
        self.assertEqual(doc.quick_booking_url, f"{LOCAL}/dr-test/quick-booking")

    @override_settings(CRM_PUBLIC_URL=PROD)
    def test_doctor_quick_booking_url_default(self):
        doc = Doctor(clinic_slug="dr-test")
        self.assertEqual(doc.quick_booking_url, f"{PROD}/dr-test/quick-booking")


    @override_settings(CRM_PUBLIC_URL=LOCAL)
    def test_middleware_rewrites_any_html_response(self):
        mw = RedirectAndSecurityMiddleware(lambda r: None)
        resp = HttpResponse(f'<a href="{PROD}/demo">x</a>', content_type="text/html; charset=utf-8")
        out = mw.process_response(RequestFactory().get("/doctors"), resp)
        self.assertIn(f"{LOCAL}/demo", out.content.decode("utf-8"))
        self.assertNotIn(PROD, out.content.decode("utf-8"))
