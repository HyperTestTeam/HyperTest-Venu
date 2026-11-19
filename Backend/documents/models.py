
from django.db import models
from applicants.models import Applicant
from .validators import validate_document_file


class ApplicantDocument(models.Model):

    DOCUMENT_STATUS = [
        ('PENDING', 'Pending'),
        ('SUBMITTED', 'Submitted'),
        ('VERIFIED', 'Verified'),
        ('REJECTED', 'Rejected'),
    ]

    applicant = models.ForeignKey(
        Applicant,
        on_delete=models.CASCADE,
        related_name='documents'
    )

    document_type = models.CharField(max_length=100)

    document_file = models.FileField(
        upload_to='applicant_documents/',
        validators=[validate_document_file]
    )

    status = models.CharField(
        max_length=20,
        choices=DOCUMENT_STATUS,
        default='PENDING'
    )

    uploaded_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.applicant.full_name} - {self.document_type}"
