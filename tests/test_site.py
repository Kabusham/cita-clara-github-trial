import json
import os
from pathlib import Path
import unittest
from urllib.parse import parse_qs, unquote, urlparse

try:
    from playwright.sync_api import sync_playwright, expect
except ImportError:
    sync_playwright = None

ROOT = Path(__file__).resolve().parents[1] / "site"
BASE = "https://kabusham.github.io/cita-clara-github-trial/"
DIRECTORY = {"retrieved_at": "datos de prueba", "provinces": [
    {"name": "Zaragoza", "offices": [
        {"id": "test-a", "city": "Zaragoza", "name": "Oficina de prueba A", "procedures": ["Trámite de prueba A"]},
        {"id": "test-b", "city": "Zaragoza", "name": "Oficina de prueba B", "procedures": ["Trámite de prueba B"]},
        {"id": "test-c", "city": "Calatayud", "name": "Oficina de prueba C", "procedures": ["Trámite de prueba C"]}
    ]}
]}


@unittest.skipUnless(sync_playwright, "Playwright no está instalado localmente")
class SiteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        try:
            cls.browser = cls.pw.chromium.launch(headless=True, executable_path=os.getenv("CHROMIUM_PATH") or None)
        except Exception:
            cls.pw.stop()
            if os.getenv("CI"):
                raise
            raise unittest.SkipTest("Chromium no está instalado localmente")

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.context = self.browser.new_context()
        def route_handler(route):
            url = route.request.url
            if not url.startswith(BASE):
                route.abort()
                return
            path = url[len(BASE):].split("?")[0] or "index.html"
            if path == "oficinas-extranjeria.json":
                route.fulfill(content_type="application/json", body=json.dumps(DIRECTORY))
                return
            if path not in {"index.html", "app.js", "styles.css", "observations.mjs", "followups.mjs", "monitor.mjs"}:
                route.abort()
                return
            content_type = {"index.html": "text/html", "app.js": "text/javascript", "observations.mjs": "text/javascript", "followups.mjs": "text/javascript", "monitor.mjs": "text/javascript", "styles.css": "text/css"}[path]
            route.fulfill(content_type=content_type, body=(ROOT / path).read_text())
        self.context.route("**/*", route_handler)
        self.page = self.context.new_page()
        self.page.goto(BASE)
        self.unlock()
        self.page.locator("#province").select_option("Zaragoza")

    def tearDown(self):
        self.context.close()

    def unlock(self):
        self.page.locator("#passphrase").fill("clave privada de prueba")
        self.page.locator("#unlock").click()
        expect(self.page.locator("#workspace")).to_be_visible()

    def fill_client(self):
        self.page.locator("#client-name").fill("Persona Ficticia Prueba")
        self.page.locator("#document-type").select_option("Pasaporte")
        self.page.locator("#document-number").fill("TEST-PRIVATE-1234")
        self.page.locator("#client-phone").fill("+34000000000")
        self.page.locator("#client-email").fill("privado@example.invalid")
        self.page.locator("#client").fill("REFERENCIA-PRIVADA")
        self.page.locator("#client-consent").check()
        self.page.locator("#procedure").select_option(label="Trámite de prueba A")

    def test_province_defaults_to_all_offices_and_filters_by_city(self):
        expect(self.page.locator("#city")).to_have_value("*")
        expect(self.page.locator("#office")).to_have_value("*")
        expect(self.page.locator("#office option:checked")).to_have_text("Cualquier oficina (3)")
        self.page.locator("#city").select_option("Calatayud")
        expect(self.page.locator("#office option:checked")).to_have_text("Cualquier oficina (1)")
        expect(self.page.locator("#procedure option")).to_have_count(2)
        self.assertEqual(self.page.locator("#procedure option").last.text_content(), "Trámite de prueba C")

    def test_private_data_survives_unlock_without_leaking_to_issue(self):
        self.fill_client()
        self.page.locator('button[type="submit"]').click()
        expect(self.page.locator(".history-item")).to_have_count(1)
        expect(self.page.locator("#result")).to_contain_text("La búsqueda no se ha iniciado")
        link = self.page.locator("#history a").get_attribute("href")
        public_body = parse_qs(urlparse(link).query)["body"][0]
        stored = self.page.evaluate("localStorage.getItem('cita-clara-vault-v1')")
        for secret in ("Persona Ficticia Prueba", "TEST-PRIVATE-1234", "+34000000000", "privado@example.invalid", "REFERENCIA-PRIVADA"):
            self.assertNotIn(secret, unquote(link))
            self.assertNotIn(secret, stored)
        self.assertIn('"office_id": "*"', public_body)
        self.page.locator("#lock").click()
        self.assertEqual(self.page.locator("#history").text_content(), "")
        self.page.reload()
        self.unlock()
        expect(self.page.locator("#history")).to_contain_text("Persona Ficticia Prueba")
        expect(self.page.locator("#history")).to_contain_text("privado@example.invalid")
        self.page.locator("button[data-delete]").click()
        expect(self.page.locator(".history-item")).to_have_count(0)
        self.page.locator("#lock").click()
        self.unlock()
        expect(self.page.locator(".history-item")).to_have_count(0)

    def test_storage_failure_keeps_form_and_does_not_create_record(self):
        self.fill_client()
        self.page.evaluate("() => { Storage.prototype.setItem = function(){throw new DOMException('Test quota', 'QuotaExceededError')}; }")
        self.page.locator('button[type="submit"]').click()
        expect(self.page.locator("#result")).to_contain_text("No se pudo guardar")
        expect(self.page.locator("#client-name")).to_have_value("Persona Ficticia Prueba")
        expect(self.page.locator(".history-item")).to_have_count(0)
        expect(self.page.locator('button[type="submit"]')).to_be_enabled()

    def test_prepared_profile_is_explicit_and_never_part_of_public_issue(self):
        self.fill_client()
        self.page.locator("#document-type").select_option("NIE")
        self.page.locator("#document-number").fill("DEMO-NIE")
        self.page.locator("#client-nationality").fill("Marruecos")
        self.page.locator('button[type="submit"]').click()
        expect(self.page.locator("[data-prepare]")).to_be_visible()
        expect(self.page.locator("#prepared-profile")).to_be_hidden()
        self.page.locator("[data-prepare]").click()
        expect(self.page.locator("#prepared-profile")).to_be_visible()
        expect(self.page.locator("#prepared-nie")).to_have_text("DEMO-NIE")
        expect(self.page.locator("#prepared-nationality")).to_have_text("Marruecos")
        link=self.page.locator("#history a").get_attribute("href")
        self.assertNotIn("DEMO-NIE",unquote(link))
        self.assertNotIn("Marruecos",unquote(link))
        self.assertNotIn("Marruecos",self.page.evaluate("localStorage.getItem('cita-clara-vault-v1')"))
        self.page.locator("#lock").click()
        expect(self.page.locator("#prepared-profile")).to_be_hidden()
        expect(self.page.locator("#prepared-nie")).to_have_text("")

@unittest.skipUnless(sync_playwright, "Playwright no está instalado localmente")
class RealFollowupTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        try:
            cls.browser = cls.pw.chromium.launch(headless=True, executable_path=os.getenv("CHROMIUM_PATH") or None)
        except Exception:
            cls.pw.stop()
            if os.getenv("CI"):
                raise
            raise unittest.SkipTest("Chromium no está instalado localmente")
    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
    def setUp(self):
        self.context = self.browser.new_context()
        base = "http://127.0.0.1:8765/real-panel/"
        self.external_requests = []
        def route_handler(route):
            url = route.request.url
            if not url.startswith(base):
                if not url.startswith("http://127.0.0.1:8765/"):
                    self.external_requests.append(url)
                route.abort()
                return
            path = url[len(base):].split("?")[0] or "index.html"
            if path == "oficinas-extranjeria.json":
                route.fulfill(content_type="application/json", body=json.dumps(DIRECTORY))
            elif path in {"index.html","app.js","styles.css","observations.mjs","followups.mjs", "monitor.mjs"}:
                mime = "text/html" if path.endswith(".html") else "text/css" if path.endswith(".css") else "text/javascript"
                route.fulfill(content_type=mime, body=(ROOT / path).read_text())
            else:
                route.abort()
        self.context.route("**/*",route_handler)
        self.page = self.context.new_page()
        self.page.goto(base)
        self.unlock()
    def tearDown(self):
        self.context.close()
    def unlock(self):
        self.page.locator("#passphrase").fill("clave privada de prueba")
        self.page.locator("#unlock").click()
        expect(self.page.locator("#workspace")).to_be_visible()
    def create_record(self):
        p=self.page
        p.locator("#province").select_option("Zaragoza")
        p.locator("#client-name").fill("Persona ficticia de seguimiento")
        p.locator("#document-type").select_option("NIE")
        p.locator("#document-number").fill("X0000000T")
        p.locator("#client-nationality").fill("Marruecos")
        p.locator("#client-phone").fill("000000000")
        p.locator("#client-consent").check()
        p.locator("#procedure").select_option(label="Trámite de prueba A")
        p.locator("#save-request").click()
        expect(p.locator(".history-item")).to_have_count(1)
        return p.locator("#history [data-prepare]").get_attribute("data-prepare")
    def add_observation(self,record_id,state):
        self.page.evaluate("""([recordId,state])=>{
            const input=document.getElementById("incoming-result");
            input.value=JSON.stringify({id:crypto.randomUUID(),recordId,state,at:Date.now(),mode:"REAL"});
            input.dispatchEvent(new Event("input",{bubbles:true}));
        }""",[record_id,state])
        self.page.locator("#save-received").click()
        expect(self.page.locator("#received-preview")).to_contain_text("guardada y cifrada")
        expect(self.page.locator("#save-received")).to_be_hidden()
    def test_followup_manual_queue_persists_encrypted_and_respects_blockers(self):
        p=self.page
        rid=self.create_record()
        expect(p.locator("#follow-list")).to_contain_text("Activa el seguimiento")
        p.locator("#history [data-follow=start]").click()
        expect(p.locator("#follow-due")).to_have_text("1")
        expect(p.locator("#follow-list")).to_contain_text("Persona ficticia de seguimiento")
        p.locator("#follow-list [data-prepare]").click()
        expect(p.locator("#prepared-nie")).to_have_text("X0000000T")
        self.add_observation(rid,"CLAVE_SLOTS_INDICATED")
        expect(p.locator("#follow-waiting")).to_have_text("1")
        expect(p.locator("#follow-due")).to_have_text("0")
        expect(p.locator("#follow-list")).to_contain_text("Sin citas sin Cl@ve")
        self.add_observation(rid,"ACCESS_REJECTED")
        expect(p.locator("#follow-review")).to_have_text("1")
        expect(p.locator("#follow-list [data-prepare]")).to_have_count(0)
        p.locator("#follow-list [data-follow=start]").click()
        expect(p.locator("#follow-due")).to_have_text("1")
        p.locator("#follow-list [data-follow=pause]").click()
        expect(p.locator("#follow-list")).to_contain_text("Pausado")
        stored=p.evaluate("localStorage.getItem('cita-clara-real-vault-v1')")
        self.assertNotIn("followUp",stored)
        self.assertNotIn("Persona ficticia de seguimiento",stored)
        p.locator("#lock").click()
        expect(p.locator("#follow-list")).to_be_empty()
        p.reload()
        self.unlock()
        expect(p.locator("#follow-list")).to_contain_text("Pausado")
        self.assertEqual(self.external_requests,[])
