"""Import this before anything that opens connections.

Python from python.org has no root certificates, and aiohttp loads them once, at import.
"""

import os

import certifi

os.environ.setdefault("SSL_CERT_FILE", certifi.where())
