
from rest_framework import serializers
from .models import ApplicantBankDetails


class ApplicantBankDetailsSerializer(serializers.ModelSerializer):

    class Meta:
        model = ApplicantBankDetails

        fields = [
            'id',
            'applicant',
            'account_holder_name',
            'bank_name',
            'account_number',
            'ifsc_code',
            'created_at',
            'updated_at',
        ]

        read_only_fields = [
            'id',
            'created_at',
            'updated_at',
        ]

        extra_kwargs = {
            'account_number': {
                'write_only': True
            }
        }
