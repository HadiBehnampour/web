# -*- coding: utf-8 -*-
"""
Django Settings for Pezeshkan Medical Ecosystem
Production-Grade Enterprise Clinical Architecture
"""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# 1. Load .env file if present
ENV_PATH = BASE_DIR / ".env"
if ENV_PATH.exists():
    try:
        with open(ENV_PATH, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip("'\"")
                if k and k not in os.environ:
                    os.environ[k] = v
    except Exception as e:
        print(f"[Warning] Could not load .env: {e}")

# 2. Security & Environment
ENVIRONMENT = os.environ.get("ENVIRONMENT", "development").lower()
IS_PRODUCTION = ENVIRONMENT == "production"
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if IS_PRODUCTION:
        from django.core.exceptions import ImproperlyConfigured
        raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set in production.")
    SECRET_KEY = "dev-only-insecure-key-not-for-production"
debug_env = os.environ.get("DEBUG", "").strip().lower()
if debug_env in ("false", "0", "no", "off"):
    DEBUG = False
elif debug_env in ("true", "1", "yes", "on"):
    DEBUG = True
else:
    DEBUG = not IS_PRODUCTION

ALLOWED_HOSTS_RAW = os.environ.get(
    "ALLOWED_HOSTS",
    "pezeshk-on.ir,www.pezeshk-on.ir" if IS_PRODUCTION else "*",
)
ALLOWED_HOSTS = [h.strip() for h in ALLOWED_HOSTS_RAW.split(",") if h.strip()]
if "*" not in ALLOWED_HOSTS and DEBUG:
    ALLOWED_HOSTS.extend(["localhost", "127.0.0.1", "0.0.0.0"])

# ورود مدیر محتوا: نام کاربری/رمز فقط از env؛ بدون رمز پیش‌فرض داخل کد
ADMIN_USERNAME = os.environ.get("ADMIN_USERNAME", "")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")
APPOINTMENT_SYSTEM_URL = os.environ.get("APPOINTMENT_SYSTEM_URL", "").strip().rstrip("/")

# دامنهٔ عمومی وب‌سایت (canonical، sitemap، فید)
SITE_URL = os.environ.get("SITE_URL", "https://pezeshk-on.ir").strip().rstrip("/")

# اتصال به اپ (CRM): آدرس عمومی برای لینک‌ها، و آدرس داخلی برای خواندن API از سمت سرور
CRM_PUBLIC_URL = os.environ.get("CRM_PUBLIC_URL", "https://app.pezeshk-on.ir").strip().rstrip("/")
CRM_INTERNAL_URL = os.environ.get("CRM_INTERNAL_URL", CRM_PUBLIC_URL).strip().rstrip("/")
# محافظ: روی سرور production آدرس عمومی اپ (لینک‌هایی که بازدیدکننده می‌بیند) نباید لوکال باشد
# (مثلاً .env لوکال اشتباهاً کپی شده باشد). CRM_INTERNAL_URL روی همان سرور عمداً 127.0.0.1 است.
if IS_PRODUCTION and any(h in CRM_PUBLIC_URL for h in ("localhost", "127.0.0.1", "0.0.0.0")):
    from django.core.exceptions import ImproperlyConfigured
    raise ImproperlyConfigured("CRM_PUBLIC_URL نباید در production به localhost اشاره کند.")
CRM_HOST_HEADER = os.environ.get("CRM_HOST_HEADER", "").strip()
CRM_TIMEOUT = float(os.environ.get("CRM_TIMEOUT", "4") or 4)
# توکن مشترک با INTERNAL_API_TOKEN اپ: درخواست‌های سایت از سقف درخواست API عمومی اپ معاف می‌شوند
CRM_INTERNAL_TOKEN = os.environ.get("CRM_INTERNAL_TOKEN", "").strip()
# مطب‌هایی از اپ که در فهرست عمومی وب‌سایت نمایش داده نشوند (مثلاً مطب دمو/آزمایشی)، جداشده با کاما
CRM_EXCLUDE_SLUGS = [s.strip() for s in os.environ.get("CRM_EXCLUDE_SLUGS", "").split(",") if s.strip()]

# 3. Application Definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'corsheaders',
    'apps.pezeshkan_core',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'apps.pezeshkan_core.middleware.RedirectAndSecurityMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [
            BASE_DIR,
            BASE_DIR / 'mag',
            BASE_DIR / 'portal',
        ],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'
ASGI_APPLICATION = 'config.asgi.application'

# 4. Database Configuration: PostgreSQL with seamless fallback to SQLite3
POSTGRES_DB = os.environ.get("POSTGRES_DB")
POSTGRES_USER = os.environ.get("POSTGRES_USER")
POSTGRES_PASSWORD = os.environ.get("POSTGRES_PASSWORD", "")
POSTGRES_HOST = os.environ.get("POSTGRES_HOST", "localhost")
POSTGRES_PORT = os.environ.get("POSTGRES_PORT", "5432")
DATABASE_URL = os.environ.get("DATABASE_URL", "")

if DATABASE_URL.startswith("postgres://") or DATABASE_URL.startswith("postgresql://"):
    import urllib.parse
    parsed = urllib.parse.urlparse(DATABASE_URL)
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': parsed.path.lstrip('/'),
            'USER': parsed.username,
            'PASSWORD': parsed.password or '',
            'HOST': parsed.hostname or 'localhost',
            'PORT': parsed.port or 5432,
            'CONN_MAX_AGE': 600,
        }
    }
elif POSTGRES_DB and POSTGRES_USER:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': POSTGRES_DB,
            'USER': POSTGRES_USER,
            'PASSWORD': POSTGRES_PASSWORD,
            'HOST': POSTGRES_HOST,
            'PORT': POSTGRES_PORT,
            'CONN_MAX_AGE': 600,
        }
    }
else:
    # Zero-config high-performance SQLite fallback
    DATA_DIR = BASE_DIR / 'data'
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': DATA_DIR / 'pezeshkan.sqlite3',
            'OPTIONS': {
                'timeout': 30,
            },
        }
    }

# 4.1. High-Performance In-Memory Cache for Concurrency
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        'LOCATION': 'pezeshkan-high-concurrency-cache',
        'TIMEOUT': 60,
        'OPTIONS': {
            'MAX_ENTRIES': 10000,
            'CULL_FREQUENCY': 3,
        }
    }
}
# روی سرور (چند worker): کش مشترک فایلی تا محدودیت ارسال فرم و آخرین داده‌ی سالم اپ بین همه مشترک باشد
if IS_PRODUCTION:
    CACHES['default'] = {
        'BACKEND': 'django.core.cache.backends.filebased.FileBasedCache',
        'LOCATION': str(BASE_DIR / 'data' / 'cache'),
        'TIMEOUT': 60,
        'OPTIONS': {'MAX_ENTRIES': 5000},
    }

# 5. Password Hashing (Argon2id + PBKDF2)
PASSWORD_HASHERS = [
    'django.contrib.auth.hashers.PBKDF2PasswordHasher',
    'django.contrib.auth.hashers.Argon2PasswordHasher',
    'django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher',
    'django.contrib.auth.hashers.BCryptSHA256PasswordHasher',
]

# 6. Internationalization
LANGUAGE_CODE = 'fa-ir'
TIME_ZONE = 'Asia/Tehran'
USE_I18N = True
USE_TZ = True

# 7. Static and Media files
STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STATICFILES_DIRS = [
    BASE_DIR / 'assets',
    BASE_DIR / 'fonts',
]

MEDIA_URL = '/uploads/'
MEDIA_ROOT = BASE_DIR / 'mag' / 'uploads'
MEDIA_ROOT.mkdir(parents=True, exist_ok=True)

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# 8. CORS & CSRF
# فقط دامنه‌های خود پزشکآن؛ فید عمومی خبرنامه CORS خودش را جدا تنظیم می‌کند
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = [
    o.strip() for o in os.environ.get(
        "CORS_ALLOWED_ORIGINS",
        "https://pezeshk-on.ir,https://www.pezeshk-on.ir,https://app.pezeshk-on.ir",
    ).split(",") if o.strip()
]
CORS_ALLOW_CREDENTIALS = True

DEFAULT_CSRF_TRUSTED_ORIGINS = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:8000',
    'http://127.0.0.1:8000',
    'https://pezeshk-on.ir',
    'https://www.pezeshk-on.ir',
    'https://app.pezeshk-on.ir',
    'https://*.pezeshk-on.ir',
]
csrf_env = os.environ.get("CSRF_TRUSTED_ORIGINS", "")
if csrf_env:
    CSRF_TRUSTED_ORIGINS = [o.strip() for o in csrf_env.split(",") if o.strip()]
else:
    CSRF_TRUSTED_ORIGINS = DEFAULT_CSRF_TRUSTED_ORIGINS

CSRF_COOKIE_HTTPONLY = False
CSRF_COOKIE_SAMESITE = 'Lax'
SESSION_COOKIE_SAMESITE = 'Lax'
SESSION_COOKIE_HTTPONLY = True

# پشت nginx/آروان با HTTPS
SECURE_COOKIES = os.environ.get("SECURE_COOKIES", "true" if IS_PRODUCTION else "false").lower() in ("1", "true", "yes", "on")
SESSION_COOKIE_SECURE = SECURE_COOKIES
CSRF_COOKIE_SECURE = SECURE_COOKIES
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
USE_X_FORWARDED_HOST = False

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {'console': {'class': 'logging.StreamHandler'}},
    'loggers': {
        'django.request': {'handlers': ['console'], 'level': 'ERROR', 'propagate': False},
        'apps.pezeshkan_core': {'handlers': ['console'], 'level': 'WARNING', 'propagate': False},
    },
}
DATA_UPLOAD_MAX_MEMORY_SIZE = 25 * 1024 * 1024  # 25 MB max payload for clinical media
FILE_UPLOAD_MAX_MEMORY_SIZE = 25 * 1024 * 1024
