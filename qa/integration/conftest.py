"""Integration fixtures. Only disposable local services are supported."""
import os
from uuid import uuid4

import pytest
import requests

API = "http://127.0.0.1:4041/api/v1"
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts"
DATABASE = "postgresql://ledgerly_qa:ledgerly_qa@127.0.0.1:5432/ledgerly_qa"


def pytest_addoption(parser):
    parser.addoption("--require-integration", action="store_true", help="Fail if disposable integration services are not enabled.")


@pytest.fixture(scope="session")
def services(request):
    if os.getenv("QA_RUN_INTEGRATION") != "1":
        reason = "Disposable PostgreSQL and Firebase emulator not enabled; run qa/integration/run.sh."
        if request.config.getoption("--require-integration"):
            pytest.fail(reason, pytrace=False)
        pytest.skip(reason)
    assert os.getenv("DATABASE_URL") == DATABASE, "Refusing non-QA database"
    assert os.getenv("FIREBASE_AUTH_EMULATOR_HOST") == "127.0.0.1:9099"
    assert os.getenv("FIREBASE_PROJECT_ID") == "demo-ledgerly-qa"
    assert os.getenv("NODE_ENV") == "test"
    import psycopg
    with psycopg.connect(DATABASE, connect_timeout=5) as conn:
        assert conn.execute("SELECT current_database()").fetchone()[0] == "ledgerly_qa"
    assert requests.get("http://127.0.0.1:4041/health", timeout=5).status_code == 200


@pytest.fixture
def db(services):
    import psycopg
    with psycopg.connect(DATABASE, connect_timeout=5, autocommit=True) as conn:
        yield conn


class Client:
    def __init__(self, token, email, uid):
        self.token, self.email, self.uid = token, email, uid

    def request(self, method, path, expected=200, **kwargs):
        response = requests.request(method, API + path, headers={"Authorization": "Bearer " + self.token}, timeout=15, **kwargs)
        assert response.status_code == expected, f"{method} {path}: expected {expected}, got {response.status_code}; request ID {response.headers.get('X-Request-Id')}"
        body = response.json()
        assert body["success"] is (expected < 400)
        return body

    def get(self, path, **kwargs):
        return self.request("GET", path, **kwargs)["data"]

    def create(self, path, payload):
        return self.request("POST", path, 201, json=payload)["data"]


@pytest.fixture
def signup(services):
    def create(email=None):
        email = email or f"qa-{uuid4().hex}@example.test"
        password = "QA-Only-" + uuid4().hex
        response = requests.post(AUTH + ":signUp", params={"key": "qa-only"}, json={"email": email, "password": password, "returnSecureToken": True}, timeout=10)
        assert response.status_code == 200, f"Emulator sign-up failed: HTTP {response.status_code}"
        data = response.json()
        return Client(data["idToken"], email, data["localId"]), password
    return create


@pytest.fixture
def user(signup):
    client, _ = signup()
    return client


@pytest.fixture
def pair(signup):
    return signup()[0], signup()[0]
