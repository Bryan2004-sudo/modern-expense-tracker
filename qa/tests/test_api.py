"""HTTP black-box checks against Ledgerly's real Express router/Zod schemas.

Tests using validated_api bypass Firebase *only in the test harness* and
exercise malformed inputs that Zod rejects before any database access.
Tests using auth_api execute the actual production authentication middleware.
"""

from __future__ import annotations

import uuid
from typing import Any

import pytest
import requests

SOURCE = "5c563303-3331-4df7-a55b-cd58dd199e5c"
DESTINATION = "fa1cb8ac-e103-47ce-b92a-f22faec4df6e"
CATEGORY = "8187d953-16b6-40ea-8bfc-b701105c2b0f"


def call(api: str, method: str, path: str, **kwargs: Any) -> requests.Response:
    return requests.request(method, api + path, timeout=4, **kwargs)


def assert_error(response: requests.Response, status: int, code: str) -> dict[str, Any]:
    assert response.status_code == status, response.text
    body = response.json()
    assert body["success"] is False
    assert body["error"]["code"] == code
    assert isinstance(body["error"]["message"], str)
    assert body["requestId"] == response.headers["x-request-id"]
    return body


def assert_validation_error(response: requests.Response, field: str | None = None) -> None:
    body = assert_error(response, 422, "VALIDATION_ERROR")
    assert body["error"]["details"], "Validation details should identify the error"
    if field is not None:
        assert field in {entry.get("field") for entry in body["error"]["details"]}


@pytest.mark.parametrize("server", ["auth", "validated"])
def test_health_response(api_servers: dict[str, str], server: str) -> None:
    response = call(api_servers[server], "GET", "/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["service"] == "expense-tracker-api"
    assert response.json()["requestId"] == response.headers["x-request-id"]


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/v1/auth/me"),
        ("GET", "/api/v1/accounts"),
        ("POST", "/api/v1/accounts"),
        ("GET", "/api/v1/categories"),
        ("GET", "/api/v1/transactions"),
        ("GET", "/api/v1/dashboard"),
    ],
)
def test_private_routes_require_firebase_token(auth_api: str, method: str, path: str) -> None:
    assert_error(call(auth_api, method, path), 401, "AUTHENTICATION_REQUIRED")


@pytest.mark.parametrize("value", ["", "Basic abc123", "Bearer "])
def test_invalid_auth_scheme_is_rejected(auth_api: str, value: str) -> None:
    response = call(auth_api, "GET", "/api/v1/auth/me", headers={"Authorization": value})
    assert response.status_code == 401, response.text
    # HTTP stacks may strip trailing spaces from Authorization: Bearer<space>.
    assert response.json()["error"]["code"] in {"AUTHENTICATION_REQUIRED", "INVALID_AUTH_TOKEN"}


def test_test_fixture_profile_is_not_database_dependent(validated_api: str) -> None:
    response = call(validated_api, "GET", "/api/v1/auth/me")
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["success"] is True
    assert body["data"]["email"] == "qa-fixture@example.com"
    assert body["data"]["baseCurrency"] == "PHP"
    assert body["requestId"] == response.headers["x-request-id"]


@pytest.mark.parametrize(
    "api_fixture,path",
    [("auth", "/not-a-real-endpoint"), ("validated", "/api/v1/not-a-real-endpoint")],
)
def test_unknown_routes_have_consistent_error(
    api_servers: dict[str, str], api_fixture: str, path: str
) -> None:
    assert_error(call(api_servers[api_fixture], "GET", path), 404, "ROUTE_NOT_FOUND")


def test_unknown_protected_route_does_not_bypass_auth(auth_api: str) -> None:
    assert_error(call(auth_api, "GET", "/api/v1/not-a-real-endpoint"), 401, "AUTHENTICATION_REQUIRED")


def test_correlation_id_is_echoed(validated_api: str) -> None:
    trace_id = str(uuid.uuid4())
    response = call(validated_api, "GET", "/health", headers={"X-Request-Id": trace_id})
    assert response.status_code == 200
    assert response.headers["x-request-id"] == trace_id
    assert response.json()["requestId"] == trace_id


def test_long_correlation_id_is_replaced(validated_api: str) -> None:
    response = call(validated_api, "GET", "/health", headers={"X-Request-Id": "x" * 110})
    assert response.status_code == 200
    assert response.headers["x-request-id"] != "x" * 110
    assert len(response.headers["x-request-id"]) <= 100


def test_helmet_and_express_hardening_headers(auth_api: str) -> None:
    response = call(auth_api, "GET", "/health")
    assert "x-powered-by" not in response.headers
    assert response.headers["x-content-type-options"] == "nosniff"


@pytest.mark.parametrize("origin,allowed", [("http://localhost:3000", True), ("https://untrusted.example", False)])
def test_cors_whitelisting(auth_api: str, origin: str, allowed: bool) -> None:
    response = call(
        auth_api,
        "OPTIONS",
        "/api/v1/accounts",
        headers={"Origin": origin, "Access-Control-Request-Method": "POST"},
    )
    assert response.status_code == 204, response.text
    actual = response.headers.get("access-control-allow-origin")
    # cors(origin=WEB_ORIGIN) emits the allowed origin even for an untrusted
    # request; the browser rejects it because the origin does not match.
    assert actual == "http://localhost:3000"
    if not allowed:
        assert actual != origin


@pytest.mark.parametrize(
    "payload,field",
    [
        ({"type": "CASH"}, "name"),
        ({"name": "  ", "type": "BANK"}, "name"),
        ({"name": "Primary", "type": "CRYPTO"}, "type"),
        ({"name": "Primary", "type": "BANK", "openingBalance": 10.5}, "openingBalance"),
        ({"name": "Primary", "type": "BANK", "openingBalance": "1.12345"}, "openingBalance"),
        ({"name": "Primary", "type": "BANK", "openingBalance": "1234567890123456"}, "openingBalance"),
    ],
)
def test_account_create_rejects_invalid_input(validated_api: str, payload: dict[str, Any], field: str) -> None:
    assert_validation_error(call(validated_api, "POST", "/api/v1/accounts", json=payload), field)


@pytest.mark.parametrize("resource", ["accounts", "categories", "transactions"])
def test_read_rejects_invalid_record_id(validated_api: str, resource: str) -> None:
    assert_validation_error(call(validated_api, "GET", f"/api/v1/{resource}/not-a-uuid"), "id")


@pytest.mark.parametrize("resource", ["accounts", "categories", "transactions"])
def test_empty_patch_is_rejected(validated_api: str, resource: str) -> None:
    assert_validation_error(call(validated_api, "PATCH", f"/api/v1/{resource}/{SOURCE}", json={}))


@pytest.mark.parametrize("value", ["nope", "1", "maybe"])
def test_account_list_validates_boolean_query(validated_api: str, value: str) -> None:
    assert_validation_error(call(validated_api, "GET", "/api/v1/accounts", params={"includeArchived": value}), "includeArchived")


@pytest.mark.parametrize("payload,field", [
    ({"name": "  ", "type": "EXPENSE"}, "name"),
    ({"name": "Rent", "type": "TRANSFER"}, "type"),
])
def test_category_create_validation(validated_api: str, payload: dict[str, Any], field: str) -> None:
    assert_validation_error(call(validated_api, "POST", "/api/v1/categories", json=payload), field)


@pytest.mark.parametrize("params,field", [
    ({"type": "TRANSFER"}, "type"),
    ({"includeArchived": "not-boolean"}, "includeArchived"),
])
def test_category_list_query_validation(validated_api: str, params: dict[str, str], field: str) -> None:
    assert_validation_error(call(validated_api, "GET", "/api/v1/categories", params=params), field)


@pytest.mark.parametrize(
    "override,field",
    [
        ({"amount": "0"}, "amount"),
        ({"amount": "-1"}, "amount"),
        ({"amount": "12.00001"}, "amount"),
        ({"amount": 12}, "amount"),
        ({"occurredOn": "2026-02-30"}, "occurredOn"),
        ({"occurredOn": "2026/10/12"}, "occurredOn"),
        ({"categoryId": None}, "categoryId"),
        ({"destinationAccountId": DESTINATION}, "destinationAccountId"),
        ({"notes": "n" * 501}, "notes"),
        ({"accountId": "wrong"}, "accountId"),
    ],
)
def test_expense_create_rejects_invalid_data(validated_api: str, override: dict[str, Any], field: str) -> None:
    payload = {
        "type": "EXPENSE",
        "amount": "125.50",
        "accountId": SOURCE,
        "categoryId": CATEGORY,
        "occurredOn": "2026-10-12",
    }
    payload.update(override)
    assert_validation_error(call(validated_api, "POST", "/api/v1/transactions", json=payload), field)


@pytest.mark.parametrize(
    "override,field",
    [
        ({"destinationAccountId": None}, "destinationAccountId"),
        ({"destinationAccountId": SOURCE}, "destinationAccountId"),
        ({"categoryId": CATEGORY}, "categoryId"),
    ],
)
def test_transfer_create_rejects_invalid_shape(validated_api: str, override: dict[str, Any], field: str) -> None:
    payload = {
        "type": "TRANSFER",
        "amount": "100.00",
        "accountId": SOURCE,
        "destinationAccountId": DESTINATION,
        "categoryId": None,
        "occurredOn": "2026-10-12",
    }
    payload.update(override)
    assert_validation_error(call(validated_api, "POST", "/api/v1/transactions", json=payload), field)


@pytest.mark.parametrize("params,field", [
    ({"page": "0"}, "page"),
    ({"pageSize": "101"}, "pageSize"),
    ({"sortBy": "name"}, "sortBy"),
    ({"type": "OTHER"}, "type"),
    ({"from": "2026-10-02", "to": "2026-10-01"}, "to"),
    ({"minAmount": "20", "maxAmount": "10"}, "maxAmount"),
    ({"categoryId": "oops"}, "categoryId"),
    ({"from": "2026-02-30"}, "from"),
])
def test_transaction_list_query_validation(validated_api: str, params: dict[str, str], field: str) -> None:
    assert_validation_error(call(validated_api, "GET", "/api/v1/transactions", params=params), field)
