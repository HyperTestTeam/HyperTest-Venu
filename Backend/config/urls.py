
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

urlpatterns = [
    path('admin/', admin.site.urls),

    # Applicant Registration API
    path(
        'api/v1/applicants/',
        include('applicants.urls')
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

if settings.DEBUG:
    urlpatterns += static(
        settings.MEDIA_URL,
        document_root=settings.MEDIA_ROOT
    )
