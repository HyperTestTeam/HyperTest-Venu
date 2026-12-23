from pathlib import Path
from dotenv import load_dotenv
import os

BASE_DIR = Path(__file__).resolve().parent.parent

load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY")
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
BANK_ENCRYPTION_KEY = os.getenv("BANK_ENCRYPTION_KEY")

DEBUG = os.getenv("DEBUG", "True").lower() == "true"

ALLOWED_HOSTS = [
    host.strip()
    for host in os.getenv(
        "ALLOWED_HOSTS",
        "localhost,127.0.0.1,hypertest-venu.onrender.com"
    ).split(",")
]
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
CSRF_TRUSTED_ORIGINS = [
    "https://hyper-test-venu.vercel.app",
]

"""
Django settings for config project.
"""

# Application definition

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    'rest_framework',
    'rest_framework.authtoken',
    'corsheaders',

    'applicants',
    'documents',
    'payments',
    'registrations',
]


MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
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
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]


WSGI_APPLICATION = 'config.wsgi.application'


# Database

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.mysql',
        'NAME': os.getenv('DB_NAME'),
        'USER': os.getenv('DB_USER'),
        'PASSWORD': os.getenv('DB_PASSWORD'),
        'HOST': os.getenv('DB_HOST'),
        'PORT': os.getenv('DB_PORT'),
        'OPTIONS': {
            'charset': 'utf8mb4',
            'connect_timeout': int(os.getenv('DB_CONNECT_TIMEOUT') or 10),
        },
    },
}


# Password validation

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization

LANGUAGE_CODE = 'en-us'

TIME_ZONE = 'Asia/Kolkata'

USE_I18N = True

USE_TZ = True


# Static files

STATIC_URL = 'static/'


# Email Configuration (Gmail SMTP)

EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
EMAIL_HOST = os.getenv('EMAIL_HOST', 'smtp.gmail.com')
EMAIL_PORT = int(os.getenv('EMAIL_PORT', 587))
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER')
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD')
EMAIL_USE_TLS = os.getenv('EMAIL_USE_TLS', 'True').lower() == 'true'
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL',EMAIL_HOST_USER)


# CORS Configuration
CORS_ALLOW_ALL_ORIGINS = True


# Django REST Framework Configuration

REST_FRAMEWORK = {
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.AllowAny',
    ],
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'applicants.authentication.ExpiringSessionTokenAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
}

# Persistent Session & Token Expiry Configuration
SESSION_COOKIE_AGE = int(os.getenv("SESSION_COOKIE_AGE", 60 * 60 * 24 * 30))
SESSION_EXPIRE_AT_BROWSER_CLOSE = False
SESSION_SAVE_EVERY_REQUEST = False

AUTH_ACCESS_TOKEN_LIFETIME_MINUTES = int(
    os.getenv("AUTH_ACCESS_TOKEN_LIFETIME_MINUTES", 60)
)
AUTH_REFRESH_TOKEN_LIFETIME_DAYS = int(
    os.getenv("AUTH_REFRESH_TOKEN_LIFETIME_DAYS", 30)
)
AUTH_MAX_SESSIONS_PER_USER = int(
    os.getenv("AUTH_MAX_SESSIONS_PER_USER", 10)
)


# Media Files

MEDIA_URL = '/media/'

MEDIA_ROOT = BASE_DIR / 'media'

# Razorpay Configuration

RAZORPAY_KEY_ID = os.getenv("RAZORPAY_KEY_ID")
RAZORPAY_KEY_SECRET = os.getenv("RAZORPAY_KEY_SECRET")

# RazorpayX Payouts Configuration

RAZORPAYX_KEY_ID = os.getenv("RAZORPAYX_KEY_ID") or RAZORPAY_KEY_ID
RAZORPAYX_KEY_SECRET = os.getenv("RAZORPAYX_KEY_SECRET") or RAZORPAY_KEY_SECRET
RAZORPAYX_ACCOUNT_NUMBER = os.getenv("RAZORPAYX_ACCOUNT_NUMBER")
RAZORPAYX_CUSTOMER_IDENTIFIER = os.getenv("RAZORPAYX_CUSTOMER_IDENTIFIER")
RAZORPAYX_WEBHOOK_SECRET = os.getenv("RAZORPAYX_WEBHOOK_SECRET")
RAZORPAYX_API_TIMEOUT = int(os.getenv("RAZORPAYX_API_TIMEOUT") or 20)

# Email Configuration (Brevo REST API over HTTPS)

BREVO_API_KEY = os.getenv("BREVO_API_KEY")
BREVO_SENDER_EMAIL = os.getenv("BREVO_SENDER_EMAIL")
BREVO_SENDER_NAME = os.getenv("BREVO_SENDER_NAME", "ZayloPe")
BREVO_API_TIMEOUT = int(os.getenv("BREVO_API_TIMEOUT") or 15)

# Google OAuth Configuration

RAZORPAYX_WEBHOOK_SECRET = os.getenv( "RAZORPAYX_WEBHOOK_SECRET","")

# =========================================================
# AFFILIATE MEMBERS SYNC
# Used by Zaylo E-commerce backend
# =========================================================

AFFILIATE_SYNC_API_KEY = os.getenv(
    "AFFILIATE_SYNC_API_KEY",
    ""
)

# =========================================================
# E-COMMERCE ANNOUNCEMENTS SYNC
# Pulls or receives sent announcements from Ecommerce-final-main
# =========================================================

ECOMMERCE_API_URL = os.getenv(
    "ECOMMERCE_API_URL",
    "https://ecommerce-final-1-lemn.onrender.com",
).strip().rstrip("/")
ECOMMERCE_ADMIN_EMAIL = os.getenv("ECOMMERCE_ADMIN_EMAIL", "").strip()
ECOMMERCE_ADMIN_PASSWORD = os.getenv("ECOMMERCE_ADMIN_PASSWORD", "")
ECOMMERCE_SYNC_INTERVAL_SECONDS = int(os.getenv("ECOMMERCE_SYNC_INTERVAL_SECONDS") or 10)
ECOMMERCE_SYNC_ONLY_AFFILIATES = os.getenv("ECOMMERCE_SYNC_ONLY_AFFILIATES", "false").lower() == "true"

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")

# =========================================================
# PASSWORD RESET CONFIGURATION
# =========================================================

FRONTEND_URL = os.getenv(
    "FRONTEND_URL",
    "https://hyper-test-venu.vercel.app",
).strip().rstrip("/")

# Reset link expires after 30 minutes.
PASSWORD_RESET_TIMEOUT = 60 * 30
