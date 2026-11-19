from rest_framework import serializers
from .models import Applicant


class ApplicantSerializer(serializers.ModelSerializer):

    class Meta:
        model = Applicant

        fields = [
            'id',
            'full_name',
            'mobile_number',
            'email',
            'mobile_verified',
            'email_verified',
            'created_at',
            'updated_at',
        ]

        read_only_fields = [
            'id',
            'mobile_verified',
            'email_verified',
            'created_at',
            'updated_at',
        ]