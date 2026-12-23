import posixpath
import uuid

from django.apps import apps
from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.urls import reverse
from django.utils.deconstruct import deconstructible

PROFILE_IMAGE_PREFIX = "applicant_profiles/"
ALLOWED_IMAGE_FORMATS = {
    "PNG": (".png", "image/png"),
    "JPEG": (".jpg", "image/jpeg"),
}


def _resolve_ext_and_content_type(name, content=None):
    image = getattr(content, "image", None)
    actual_format = getattr(image, "format", None)
    if actual_format in ALLOWED_IMAGE_FORMATS:
        return ALLOWED_IMAGE_FORMATS[actual_format]

    ext = posixpath.splitext(str(name or ""))[1].lower()
    if ext == ".png":
        return (".png", "image/png")
    return (".jpg", "image/jpeg")


def normalize_profile_image_name(name):
    filename = posixpath.basename(str(name or "").replace("\\", "/"))
    if not filename or filename in (".", ".."):
        return ""
    return f"{PROFILE_IMAGE_PREFIX}{filename}"


@deconstructible
class DatabaseProfileImageStorage(Storage):
    """Stores applicant profile images in MySQL so they persist across deploys."""

    def _model(self):
        return apps.get_model("applicants", "ApplicantProfileImage")

    def get_available_name(self, name, max_length=None):
        ext, _ = _resolve_ext_and_content_type(name)
        return f"{PROFILE_IMAGE_PREFIX}{uuid.uuid4().hex}{ext}"

    def _save(self, name, content):
        ext, content_type = _resolve_ext_and_content_type(name, content)
        stem = posixpath.splitext(posixpath.basename(str(name or "")))[0]
        if not stem or len(stem) > 64:
            stem = uuid.uuid4().hex
        stored_name = f"{PROFILE_IMAGE_PREFIX}{stem}{ext}"

        if hasattr(content, "seek"):
            content.seek(0)
        raw_bytes = content.read()
        if isinstance(raw_bytes, str):
            raw_bytes = raw_bytes.encode("latin-1")
        data = bytes(raw_bytes)

        self._model().objects.update_or_create(
            name=stored_name,
            defaults={
                "content_type": content_type,
                "size": len(data),
                "data": data,
            },
        )
        return stored_name

    def _open(self, name, mode="rb"):
        normalized = normalize_profile_image_name(name)
        record = self._model().objects.filter(name=normalized).first()
        if record is None:
            raise FileNotFoundError(f"Profile image not found: {name}")
        return ContentFile(bytes(record.data), name=normalized)

    def exists(self, name):
        normalized = normalize_profile_image_name(name)
        if not normalized:
            return False
        return self._model().objects.filter(name=normalized).exists()

    def delete(self, name):
        normalized = normalize_profile_image_name(name)
        if not normalized:
            return
        self._model().objects.filter(name=normalized).delete()

    def size(self, name):
        normalized = normalize_profile_image_name(name)
        record = self._model().objects.filter(name=normalized).only("size").first()
        if record is None:
            raise FileNotFoundError(f"Profile image not found: {name}")
        return record.size

    def url(self, name):
        filename = posixpath.basename(str(name or "").replace("\\", "/"))
        return reverse("profile-image-detail", kwargs={"filename": filename})


profile_image_storage = DatabaseProfileImageStorage()
