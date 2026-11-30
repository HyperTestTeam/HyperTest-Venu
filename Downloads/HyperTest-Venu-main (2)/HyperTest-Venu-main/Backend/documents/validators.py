
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator


MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB


def validate_document_file(file):

    # Check file size
    if file.size > MAX_FILE_SIZE:
        raise ValidationError(
            "File size cannot exceed 5 MB."
        )

    # Check file extension
    extension_validator = FileExtensionValidator(
        allowed_extensions=['pdf', 'jpg', 'jpeg', 'png']
    )

    extension_validator(file)
