
from rest_framework import serializers
from .models import ApplicantDocument


class ApplicantDocumentSerializer(serializers.ModelSerializer):

    class Meta:
        model = ApplicantDocument

        fields = [
            'id',
            'applicant',
            'document_type',
            'document_file',
            'status',
            'uploaded_at',
        ]

        read_only_fields = [
            'id',
            'status',
            'uploaded_at',
        ]
