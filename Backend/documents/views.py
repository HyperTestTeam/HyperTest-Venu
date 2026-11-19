from rest_framework import generics
from rest_framework.parsers import MultiPartParser, FormParser
from .models import ApplicantDocument
from .serializers import ApplicantDocumentSerializer


class ApplicantDocumentUploadView(generics.CreateAPIView):

    queryset = ApplicantDocument.objects.all()

    serializer_class = ApplicantDocumentSerializer

    parser_classes = [MultiPartParser, FormParser]