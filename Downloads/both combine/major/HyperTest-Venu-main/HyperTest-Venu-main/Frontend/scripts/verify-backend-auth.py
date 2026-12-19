"""Run repository backend auth tests with isolated SQLite and outbound HTTP blocked.

Usage: <test-venv-python> scripts/verify-backend-auth.py [Django test labels...]
No configured application database, credentials, or persistent files are used.
"""
import importlib
import logging
import os
from pathlib import Path
import sys
import types
from unittest.mock import patch

sys.dont_write_bytecode = True
backend = Path(__file__).resolve().parents[2] / 'Backend'
sys.path.insert(0, str(backend))
for key, value in {
    'DJANGO_SECRET_KEY': 'isolated-auth-regression-test-key',
    'RAZORPAY_KEY_ID': 'test-key', 'RAZORPAY_KEY_SECRET': 'test-secret',
    'BREVO_API_KEY': '', 'EMAIL_HOST_PASSWORD': '',
}.items():
    os.environ[key] = value
logging.disable(logging.CRITICAL)
base = importlib.import_module('config.settings')
config = types.ModuleType('zaylope_auth_test_settings')
for name in dir(base):
    if name.isupper():
        setattr(config, name, getattr(base, name))
config.DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}}
config.SECRET_KEY = 'isolated-auth-regression-test-key'
config.PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']
config.EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
config.ALLOWED_HOSTS = ['testserver', 'localhost']
config.LOGGING_CONFIG = None
sys.modules[config.__name__] = config
os.environ['DJANGO_SETTINGS_MODULE'] = config.__name__
import django
from django.test.utils import get_runner
from django.conf import settings
print(f'Isolated backend tests: Django {django.get_version()}, in-memory SQLite, outbound HTTP blocked', flush=True)
with patch('requests.sessions.Session.request', side_effect=RuntimeError('Outbound HTTP is blocked during regression tests')):
    django.setup()
    from django.test import SimpleTestCase
    from django.contrib.auth import get_user_model
    from rest_framework.test import APITestCase
    from applicants.models import Applicant
    from payments.models import Payment
    from registrations.models import Membership

    class DeploymentCorsTests(SimpleTestCase):
        def test_localhost_and_production_origins_allow_authorization_without_cookies(self):
            for origin in ['http://localhost:5173', 'http://127.0.0.1:4173',
                           'https://zaylope.in', 'https://www.zaylope.in',
                           'https://hyper-test-venu.vercel.app',
                           'https://hyper-test-venu-git-main-team.vercel.app']:
                with self.subTest(origin=origin):
                    response = self.client.options('/api/v1/applicants/my-account/',
                        HTTP_ORIGIN=origin, HTTP_ACCESS_CONTROL_REQUEST_METHOD='GET',
                        HTTP_ACCESS_CONTROL_REQUEST_HEADERS='authorization')
                    self.assertEqual(response['Access-Control-Allow-Origin'], origin)
                    self.assertIn('authorization', response['Access-Control-Allow-Headers'].lower())
                    self.assertNotIn('Access-Control-Allow-Credentials', response)

        def test_unrelated_and_lookalike_origins_are_rejected(self):
            for origin in ['https://evil.example', 'https://zaylope.in.evil.example',
                           'https://hyper-test-venu-git-main-team.vercel.app.evil.example']:
                with self.subTest(origin=origin):
                    response = self.client.options('/api/v1/applicants/', HTTP_ORIGIN=origin,
                        HTTP_ACCESS_CONTROL_REQUEST_METHOD='POST')
                    self.assertNotIn('Access-Control-Allow-Origin', response)

    class AffiliateContractTests(APITestCase):
        def setUp(self):
            self.applicant = Applicant.objects.create(full_name='Contract Member', email='contract@example.test',
                mobile_number='9876543210', email_verified=True)
            payment = Payment.objects.create(applicant=self.applicant, amount='599.00', currency='INR', status='SUCCESSFUL')
            self.member = Membership.objects.create(applicant=self.applicant, payment=payment, status='ACTIVE')
            user = get_user_model().objects.create_user(username=self.applicant.email, email=self.applicant.email)
            self.client.force_authenticate(user=user)
            self.url = '/api/v1/registrations/affiliate/links/'
            self.body = {'productId': 'ZYL100001', 'uniqueId': 'AbCdEf123456',
                'affiliateUrl': f'https://zaylope.in/r/{self.member.membership_id}/AbCdEf123456?product=ZYL100001'}

        def test_save_response_and_history_match_frontend_contract(self):
            response = self.client.post(self.url, self.body, format='json')
            self.assertEqual(response.status_code, 201)
            self.assertTrue(response.data['success'])
            self.assertTrue(response.data['created'])
            link = response.data['link']
            self.assertEqual(link['product_id'], self.body['productId'])
            self.assertEqual(link['membership_id'], self.member.membership_id)
            self.assertEqual(link['unique_id'], self.body['uniqueId'])
            self.assertEqual(link['affiliate_url'], self.body['affiliateUrl'])
            repeat = self.client.post(self.url, self.body, format='json')
            self.assertEqual(repeat.status_code, 200)
            self.assertFalse(repeat.data['created'])
            self.assertEqual(repeat.data['link']['id'], link['id'])
            history = self.client.get(self.url)
            self.assertEqual(len(history.data['links']), 1)

        def test_wrong_member_url_and_missing_credentials_fail_closed(self):
            body = {**self.body, 'affiliateUrl': self.body['affiliateUrl'].replace(self.member.membership_id, 'ZP-MEM-999999')}
            self.assertEqual(self.client.post(self.url, body, format='json').status_code, 400)
            self.client.force_authenticate(user=None)
            self.assertEqual(self.client.post(self.url, self.body, format='json').status_code, 401)

    runner = get_runner(settings)(verbosity=2, interactive=False)
    labels = sys.argv[1:] or ['applicants']
    failures = runner.run_tests([*labels, '__main__.DeploymentCorsTests', '__main__.AffiliateContractTests'])
sys.exit(bool(failures))
