"""Run with: pytest. No network or API key needed; the website and the AI are replaced with fakes."""
import pytest

import server
import site_reader
from site_reader import UserError

PAGES = [("https://shop.example/", "We repair bikes."), ("https://shop.example/contact", "Open 9 to 5.")]


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test")
    monkeypatch.setattr(server, "read_site", lambda url: PAGES)
    server.profiles.clear()
    return server.app.test_client()


def fake_profile(*args):
    return {"name": "Shop", "industry": "Bikes", "about": "Repairs bikes.", "not_found": ["prices"],
            "services": [{"name": "Repair", "source_url": "https://invented.example/", "questions": ["Which bike?"], "checklist": []}],
            "facts": [{"topic": "Hours", "text": "9 to 5", "source_url": "https://shop.example/contact"},
                      {"topic": "Price", "text": "$10", "source_url": "https://invented.example/"}]}


def test_profile_drops_facts_without_a_real_source(client, monkeypatch):
    monkeypatch.setattr(server, "ask_model", fake_profile)
    p = client.post("/api/profile", json={"url": "shop.example"}).get_json()
    assert [f["topic"] for f in p["facts"]] == ["Hours"]
    assert p["services"][0]["source_url"] == ""


def test_chat_rejects_unknown_service_and_reports_completion(client, monkeypatch):
    monkeypatch.setattr(server, "ask_model", fake_profile)
    pid = client.post("/api/profile", json={"url": "shop.example"}).get_json()["id"]
    monkeypatch.setattr(server, "ask_model", lambda *a: {"reply": "Hi", "service": "Car wash", "contact_name": "Al",
                                                         "contact_details": "a@b.co", "reply_draft": "Dear Al"})
    out = client.post("/api/chat", json={"profile_id": pid, "messages": [{"role": "user", "content": "hello"}]}).get_json()
    assert out["service"] == "" and out["complete"] is True


def test_expired_profile_and_bad_input_give_clear_errors(client):
    assert client.post("/api/chat", json={"profile_id": "x"}).status_code == 400
    assert client.post("/api/chat", data="nonsense").status_code == 400


def test_no_key_means_demo_mode(client, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY")
    assert client.get("/api/status").get_json() == {"live": False}
    assert client.post("/api/profile", json={"url": "x"}).status_code == 503


def test_only_public_files_are_served(client):
    assert client.get("/").status_code == 200
    for name in ("/.env", "/server.py", "/../.env", "/.git/config"):
        assert client.get(name).status_code == 404


@pytest.mark.parametrize("ip", ["127.0.0.1", "10.0.0.5", "169.254.169.254", "192.168.1.1", "::1"])
def test_private_addresses_are_blocked(monkeypatch, ip):
    monkeypatch.setattr(site_reader.socket, "getaddrinfo", lambda *a, **k: [(0, 0, 0, "", (ip, 443))])
    with pytest.raises(UserError):
        site_reader.check_url("https://looks-normal.example/")


def test_reads_useful_same_site_links_only(monkeypatch):
    site = {"https://a.example/": '<a href="/services">Services</a><a href="https://b.example/services">x</a><a href="/blog">Blog</a>' + "word " * 100,
            "https://a.example/services": "<script>no</script>We fix roofs"}
    monkeypatch.setattr(site_reader, "fetch", lambda url: (url if url.endswith(("/", "services")) else url + "/", site[url if url in site else url + "/"]))
    pages = site_reader.read_site("a.example")
    assert [u for u, _ in pages] == ["https://a.example/", "https://a.example/services"]
    assert pages[1][1] == "We fix roofs"
