"""Launch the *actual* Ledgerly Express app for HTTP API tests.

The isolated validation server supplies a fake request user in a test-only
entrypoint. No production authentication bypass or database mutation is used.
"""

from __future__ import annotations

import os
import shutil
import socket
import subprocess
import tempfile
import time
from pathlib import Path

import pytest
import requests

ROOT = Path(__file__).resolve().parents[2]


def pytest_addoption(parser: pytest.Parser) -> None:
    parser.addoption(
        "--require-api",
        action="store_true",
        help="Fail rather than skip HTTP tests when the Node test server cannot start.",
    )


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _unavailable(request: pytest.FixtureRequest, reason: str) -> None:
    if request.config.getoption("--require-api"):
        pytest.fail(reason, pytrace=False)
    pytest.skip(reason)


@pytest.fixture(scope="session")
def api_servers(request: pytest.FixtureRequest) -> dict[str, str]:
    pnpm = shutil.which("pnpm")
    if not pnpm or not (ROOT / "apps" / "api" / "node_modules").is_dir():
        _unavailable(request, "Install Node dependencies with 'pnpm install' before HTTP tests.")

    auth_port, validation_port = _free_port(), _free_port()
    while validation_port == auth_port:
        validation_port = _free_port()
    env = os.environ.copy()
    env.update(
        {
            "NODE_ENV": "test",
            "WEB_ORIGIN": "http://localhost:3000",
            "QA_AUTH_PORT": str(auth_port),
            "QA_VALIDATION_PORT": str(validation_port),
        }
    )
    urls = {
        "auth": f"http://127.0.0.1:{auth_port}",
        "validated": f"http://127.0.0.1:{validation_port}",
    }

    with tempfile.TemporaryDirectory(prefix="ledgerly-pytest-") as temp:
        log_path = Path(temp) / "api-server.log"
        with log_path.open("w+", encoding="utf-8") as log:
            process = subprocess.Popen(
                [pnpm, "--filter", "@expense-tracker/api", "exec", "tsx", "tests/support/pytest-server.ts"],
                cwd=ROOT,
                env=env,
                stdout=log,
                stderr=subprocess.STDOUT,
                text=True,
            )
            try:
                deadline = time.monotonic() + 45
                statuses: list[int] = []
                while time.monotonic() < deadline:
                    if process.poll() is not None:
                        break
                    try:
                        statuses = [
                            requests.get(url + "/health", timeout=0.5).status_code
                            for url in urls.values()
                        ]
                        if statuses == [200, 200]:
                            break
                    except requests.RequestException:
                        pass
                    time.sleep(0.25)
                else:
                    statuses = []
                if statuses != [200, 200]:
                    log.flush()
                    _unavailable(
                        request,
                        "Could not start the Ledgerly Node API harness. Logs:\n"
                        + log_path.read_text(encoding="utf-8", errors="replace")[-6000:],
                    )
                yield urls
            finally:
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)


@pytest.fixture
def auth_api(api_servers: dict[str, str]) -> str:
    return api_servers["auth"]


@pytest.fixture
def validated_api(api_servers: dict[str, str]) -> str:
    return api_servers["validated"]
