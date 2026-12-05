"""Static source-review gates; these do not replace the HTTP/integration tests."""

from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def test_production_routes_register_authentication_guard() -> None:
    app = read("apps/api/src/app.ts")
    assert "api.use(options.authenticate ?? createAuthenticate())" in app
    assert app.index("api.use(options.authenticate ?? createAuthenticate())") < app.index("api.use('/auth'")


@pytest.mark.parametrize("route", ["accounts", "categories", "transactions"])
def test_mutation_routes_validate_request_bodies(route: str) -> None:
    source = read(f"apps/api/src/modules/{route}/{route[:-1] if route != 'categories' else 'category'}.routes.ts")
    assert "validate({ body: create" in source
    assert "body: update" in source


def test_money_and_date_have_shared_validation_schemas() -> None:
    common = read("packages/contracts/src/common.ts")
    assert "POSITIVE_MONEY_PATTERN" in common
    assert "signedMoneySchema" in common
    assert "isoDateSchema" in common


def test_transfer_rules_cover_category_and_destination() -> None:
    transaction = read("packages/contracts/src/transaction.ts")
    assert "A destination account is required for a transfer." in transaction
    assert "Transfers cannot have a category." in transaction
    assert "Source and destination accounts must be different." in transaction


def test_existing_business_logic_unit_tests_are_retained() -> None:
    for name in ("app.test.ts", "account.service.test.ts", "transaction.service.test.ts"):
        assert (ROOT / "apps" / "api" / "tests" / name).exists()


def test_gitignore_protects_environment_and_reports() -> None:
    gitignore = read(".gitignore")
    for pattern in (".env", "reports/", ".pytest_cache/", "__pycache__/"):
        assert pattern in gitignore
