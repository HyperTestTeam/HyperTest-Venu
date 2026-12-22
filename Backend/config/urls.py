
from django.contrib import admin
from django.http import JsonResponse
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static


def health_check(_request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/v1/health/', health_check, name='health-check'),

    # Applicant Registration API
    path(
        'api/v1/applicants/',
        include('applicants.urls')
    ),

    # Notifications & Ecommerce Announcements API
    path(
        'api/v1/notifications/',
        include('applicants.notification_urls')
    ),

    # Document Upload API
    path(
        'api/v1/documents/',
        include('documents.urls')
    ),

    # Payments API
    path(
        'api/v1/payments/',
        include('payments.urls')
    ),

    # Registrations and Coupon Coins API
    path(
        'api/v1/registrations/',
        include('registrations.urls')
    ),
]


# Serve uploaded media files during local development
if settings.DEBUG:
    urlpatterns += static(
        settings.MEDIA_URL,
        document_root=settings.MEDIA_ROOT,
    )
