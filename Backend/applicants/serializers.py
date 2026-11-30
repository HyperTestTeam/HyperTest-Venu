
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

    def validate_email(self, value):
        email = value.strip().lower()

        existing_applicant = Applicant.objects.filter(
            email__iexact=email
        )

        if self.instance:
            existing_applicant = existing_applicant.exclude(
                id=self.instance.id
            )

        if existing_applicant.exists():
            raise serializers.ValidationError(
                "An account with this email already exists."
            )

        return email
