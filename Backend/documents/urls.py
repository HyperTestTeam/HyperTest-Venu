from django.urls import path
from .views import ApplicantDocumentUploadView

urlpatterns = [
    path(
        '',
        ApplicantDocumentUploadView.as_view(),
        name='document-upload'
    ),
]