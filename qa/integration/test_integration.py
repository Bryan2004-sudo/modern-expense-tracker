"""Real Express API + Prisma/PostgreSQL + Firebase Auth emulator regression tests."""
import base64
import json
from decimal import Decimal
from uuid import uuid4

import pytest
import requests

API = "http://127.0.0.1:4041/api/v1"
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts"


def account(client, name="Wallet", opening="100.00"):
    return client.create("/accounts", {"name": name, "type": "CASH", "openingBalance": opening})


def category(client, name="QA expense", kind="EXPENSE"):
    return client.create("/categories", {"name": name, "type": kind})


def expense_payload(a, c, amount="12.34"):
    return {"type": "EXPENSE", "amount": amount, "accountId": a["id"], "categoryId": c["id"], "occurredOn": "2026-01-15", "notes": "QA fixture"}


def assert_error(body, code):
    assert body["error"]["code"] == code


def test_firebase_signup_and_repeat_login(signup, db):
    user, password = signup()
    first = user.get("/auth/me")
    response = requests.post(AUTH + ":signInWithPassword", params={"key": "qa-only"}, json={"email": user.email, "password": password, "returnSecureToken": True}, timeout=10)
    assert response.status_code == 200
    user.token = response.json()["idToken"]
    assert user.get("/auth/me")["id"] == first["id"]
    assert first["email"] == user.email
    assert db.execute("SELECT count(*) FROM users WHERE firebase_uid=%s", (user.uid,)).fetchone()[0] == 1
    assert db.execute("SELECT count(*) FROM categories WHERE user_id=%s AND source='DEFAULT'", (first["id"],)).fetchone()[0] == 14


@pytest.mark.parametrize("header", [None, "Basic invalid", "Bearer not-a-jwt"])
def test_invalid_authentication(services, header):
    headers = {"Authorization": header} if header else {}
    response = requests.get(API + "/auth/me", headers=headers, timeout=10)
    assert response.status_code == 401
    assert response.json()["success"] is False


def test_wrong_project_rejected(user):
    # Modify the audience solely to exercise the API's early project check.
    header, payload, signature = user.token.split(".")
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    claims["aud"] = "demo-other-project"
    changed = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
    response = requests.get(API + "/auth/me", headers={"Authorization": f"Bearer {header}.{changed}.{signature}"}, timeout=10)
    assert response.status_code == 401
    assert_error(response.json(), "FIREBASE_PROJECT_MISMATCH")


def test_account_crud_persists(user, db):
    me = user.get("/auth/me")
    a = account(user)
    row = db.execute("SELECT user_id::text, opening_balance FROM accounts WHERE id=%s", (a["id"],)).fetchone()
    assert row == (me["id"], Decimal("100.0000"))
    updated = user.request("PATCH", f"/accounts/{a['id']}", json={"name": "Renamed"})["data"]
    assert updated["name"] == "Renamed"
    assert db.execute("SELECT name FROM accounts WHERE id=%s", (a["id"],)).fetchone() == ("Renamed",)
    assert user.get(f"/accounts/{a['id']}")["name"] == "Renamed"
    assert user.request("DELETE", f"/accounts/{a['id']}")["data"]["disposition"] == "deleted"
    assert db.execute("SELECT count(*) FROM accounts WHERE id=%s", (a["id"],)).fetchone()[0] == 0


def test_duplicate_name_is_scoped_to_owner(pair):
    a, b = pair
    account(a, "My Wallet")
    assert_error(a.request("POST", "/accounts", 409, json={"name": " my wallet ", "type": "CASH"}), "DUPLICATE_ACCOUNT_NAME")
    assert account(b, "My Wallet")["name"] == "My Wallet"


def test_default_categories_are_per_user(pair):
    a, b = pair
    first, second = a.get("/categories"), b.get("/categories")
    assert len(first) == len(second) == 14
    assert {c["id"] for c in first}.isdisjoint(c["id"] for c in second)


@pytest.mark.parametrize("resource", ["accounts", "categories", "transactions"])
@pytest.mark.parametrize("method", ["GET", "PATCH", "DELETE"])
def test_cross_user_resource_access_denied(pair, resource, method):
    owner, other = pair
    a = account(owner)
    c = category(owner)
    t = owner.create("/transactions", expense_payload(a, c))
    target = {"accounts": a, "categories": c, "transactions": t}[resource]
    patch = {"accounts": {"name": "Unauthorized"}, "categories": {"name": "Unauthorized"}, "transactions": {"notes": "Unauthorized"}}[resource]
    options = {"json": patch} if method == "PATCH" else {}
    before = owner.get(f"/{resource}/{target['id']}")
    body = other.request(method, f"/{resource}/{target['id']}", 404, **options)
    assert_error(body, {"accounts": "ACCOUNT_NOT_FOUND", "categories": "CATEGORY_NOT_FOUND", "transactions": "TRANSACTION_NOT_FOUND"}[resource])
    assert owner.get(f"/{resource}/{target['id']}") == before


def test_list_and_dashboard_isolation(pair):
    a, b = pair
    wallet = account(a)
    c = category(a)
    t = a.create("/transactions", expense_payload(wallet, c))
    assert wallet["id"] not in {x["id"] for x in b.get("/accounts")}
    assert c["id"] not in {x["id"] for x in b.get("/categories")}
    listing = b.request("GET", "/transactions")
    assert listing["data"] == [] and listing["meta"]["totalItems"] == 0
    summary = b.get("/dashboard")
    assert summary["totalBalance"] == summary["totalExpense"] == "0.0000"
    assert summary["recentTransactions"] == []
    assert t["id"] in {x["id"] for x in a.get("/transactions")}


@pytest.mark.parametrize("foreign_ref", ["source", "category", "destination"])
def test_cross_user_transaction_references_denied(pair, foreign_ref):
    a, b = pair
    own, foreign = account(a), account(b)
    own_cat, foreign_cat = category(a), category(b)
    if foreign_ref == "source":
        payload, code = expense_payload(foreign, own_cat), "ACCOUNT_NOT_FOUND"
    elif foreign_ref == "category":
        payload, code = expense_payload(own, foreign_cat), "CATEGORY_NOT_FOUND"
    else:
        payload, code = {"type": "TRANSFER", "amount": "10", "accountId": own["id"], "destinationAccountId": foreign["id"], "occurredOn": "2026-01-15"}, "ACCOUNT_NOT_FOUND"
    assert_error(a.request("POST", "/transactions", 404, json=payload), code)
    assert a.get("/transactions") == []
    assert b.get("/transactions") == []
    assert a.get(f"/accounts/{own['id']}")["balance"] == "100.0000"
    assert b.get(f"/accounts/{foreign['id']}")["balance"] == "100.0000"


def test_income_expense_transfer_and_recalculation(user, db):
    wallet, bank = account(user, "Wallet", "100"), account(user, "Bank", "50")
    c, salary = category(user), category(user, "QA salary", "INCOME")
    user.create("/transactions", {**expense_payload(wallet, salary, "20.10"), "type": "INCOME"})
    expense = user.create("/transactions", expense_payload(wallet, c, "10.05"))
    transfer = user.create("/transactions", {"type": "TRANSFER", "amount": "25.00", "accountId": wallet["id"], "destinationAccountId": bank["id"], "occurredOn": "2026-01-15"})
    summary = user.get("/dashboard")
    assert {x["id"]: x["balance"] for x in summary["accountBalances"]} == {wallet["id"]: "85.0500", bank["id"]: "75.0000"}
    assert (summary["totalBalance"], summary["totalIncome"], summary["totalExpense"], summary["netCashFlow"]) == ("160.0500", "20.1000", "10.0500", "10.0500")
    assert db.execute("SELECT amount FROM transactions WHERE id=%s", (expense["id"],)).fetchone() == (Decimal("10.0500"),)
    user.request("PATCH", f"/transactions/{expense['id']}", json={"amount": "5.05"})
    assert user.get("/dashboard")["totalBalance"] == "165.0500"
    user.request("DELETE", f"/transactions/{transfer['id']}")
    assert db.execute("SELECT count(*) FROM transactions WHERE id=%s", (transfer["id"],)).fetchone()[0] == 0
    assert user.get(f"/accounts/{wallet['id']}")["balance"] == "115.0500"
    assert user.get(f"/accounts/{bank['id']}")["balance"] == "50.0000"
    assert user.get("/dashboard")["totalBalance"] == "165.0500"


def test_account_archive_preserves_history(user):
    a, c = account(user), category(user)
    t = user.create("/transactions", expense_payload(a, c))
    assert user.request("DELETE", f"/accounts/{a['id']}")["data"]["disposition"] == "archived"
    assert user.get("/accounts") == []
    assert user.get("/accounts", params={"includeArchived": "true"})[0]["isArchived"] is True
    assert user.get(f"/transactions/{t['id']}")["id"] == t["id"]
    assert_error(user.request("POST", "/transactions", 409, json=expense_payload(a, c)), "ACCOUNT_ARCHIVED")


@pytest.mark.parametrize("mutation, constraint", [("negative", "transactions_amount_positive"), ("shape", "transactions_shape_valid")])
def test_postgres_check_constraints(user, db, mutation, constraint):
    import psycopg
    me = user.get("/auth/me")
    a, c = account(user), category(user)
    row_id = str(uuid4())
    amount = -1 if mutation == "negative" else 1
    cat_id = None if mutation == "shape" else c["id"]
    with pytest.raises(psycopg.errors.CheckViolation) as error:
        db.execute("INSERT INTO transactions (id,user_id,account_id,category_id,type,amount,occurred_on,updated_at) VALUES (%s,%s,%s,%s,'EXPENSE',%s,'2026-01-15',now())", (row_id, me["id"], a["id"], cat_id, amount))
    assert error.value.diag.constraint_name == constraint
    assert db.execute("SELECT count(*) FROM transactions WHERE id=%s", (row_id,)).fetchone()[0] == 0


def _assert_identity_collision_rejected(signup, db, verified):
    # Synthetic users and local emulator only; never use production credentials.
    email = f"qa-link-{uuid4().hex}@example.test"
    original_uid, original_id = "old-" + uuid4().hex, str(uuid4())
    db.execute("INSERT INTO users (id,firebase_uid,email,base_currency,updated_at) VALUES (%s,%s,%s,'PHP',now())", (original_id, original_uid, email))
    newcomer, password = signup(email)
    if verified:
        sent = requests.post(AUTH + ":sendOobCode", params={"key": "qa-only"}, json={"requestType": "VERIFY_EMAIL", "idToken": newcomer.token}, timeout=10)
        assert sent.status_code == 200, "Emulator could not send verification code"
        codes = requests.get("http://127.0.0.1:9099/emulator/v1/projects/demo-ledgerly-qa/oobCodes", timeout=10)
        assert codes.status_code == 200
        matching = [item for item in codes.json()["oobCodes"] if item["email"] == email and item["requestType"] == "VERIFY_EMAIL"]
        assert len(matching) == 1, "Expected one pending verification code"
        confirmed = requests.post(AUTH + ":update", params={"key": "qa-only"}, json={"oobCode": matching[0]["oobCode"]}, timeout=10)
        assert confirmed.status_code == 200, "Emulator could not confirm email"
        signed_in = requests.post(AUTH + ":signInWithPassword", params={"key": "qa-only"}, json={"email": email, "password": password, "returnSecureToken": True}, timeout=10)
        assert signed_in.status_code == 200
        newcomer.token = signed_in.json()["idToken"]
    payload = newcomer.token.split(".")[1]
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    assert claims.get("email_verified") is verified, "Unexpected email verification state"
    assert claims.get("sub") == newcomer.uid and newcomer.uid != original_uid
    response = requests.get(API + "/auth/me", headers={"Authorization": "Bearer " + newcomer.token}, timeout=15)
    row = db.execute("SELECT firebase_uid FROM users WHERE id=%s", (original_id,)).fetchone()
    assert row == (original_uid,), "Security regression: identity changed ownership of existing financial profile"
    assert response.status_code == 409, "A different UID must not authorize access to the existing profile"
    assert response.json()["success"] is False
    assert_error(response.json(), "IDENTITY_CONFLICT")
    assert db.execute("SELECT count(*) FROM users WHERE email=%s", (email,)).fetchone()[0] == 1
    assert db.execute("SELECT count(*) FROM users WHERE firebase_uid=%s", (newcomer.uid,)).fetchone()[0] == 0


def test_unverified_email_cannot_relink_existing_financial_profile(signup, db):
    _assert_identity_collision_rejected(signup, db, verified=False)


def test_verified_email_cannot_relink_existing_financial_profile(signup, db):
    _assert_identity_collision_rejected(signup, db, verified=True)
