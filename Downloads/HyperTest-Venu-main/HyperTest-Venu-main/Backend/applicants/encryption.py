from cryptography.fernet import Fernet
from django.conf import settings


def get_encryption_cipher():

    key = settings.BANK_ENCRYPTION_KEY

    if not key:
        raise ValueError(
            "BANK_ENCRYPTION_KEY is missing from environment settings."
        )

    return Fernet(key.encode())


def encrypt_account_number(account_number):

    cipher = get_encryption_cipher()

    encrypted_value = cipher.encrypt(
        account_number.encode()
    )

    return encrypted_value.decode()


def decrypt_account_number(encrypted_account_number):

    cipher = get_encryption_cipher()

    decrypted_value = cipher.decrypt(
        encrypted_account_number.encode()
    )

    return decrypted_value.decode()