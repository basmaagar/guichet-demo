"""Browser tests for the demo portal (real browser, no mocks). Run from this folder:

    python test_portal.py            # uses Microsoft Edge (installed on Windows), else Chrome
    PORTAL_BROWSER=/usr/bin/google-chrome python test_portal.py     # any Chromium path

Needs: pip install playwright   (no browser download: it drives the browser you already have).
"""
import functools
import http.server
import io
import os
import re
import tempfile
import threading
import unittest
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
TODAY = "2026-12-16"
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"


def make_docx():
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("[Content_Types].xml", "<Types/>")
    return b.getvalue()


STEP1 = dict(nom="BENNANI", prenom="YOUSSEF", cin="AB123456", date_naissance="02/05/1994", sexe="M",
             adresse="12 RUE ATLAS, AGDAL, RABAT", ville_residence="Rabat", telephone="0600000000", email="youssef.test@example.com")
STEP2 = dict(statut="creation", raison_sociale_prevue="Savonnerie Argan Test SARL", forme_prevue="SARL",
             secteur="Agriculture et agroalimentaire", effectif="0")
STEP3 = dict(intitule="Atelier de savons artisanaux à base d'huile d'argan",
             description="Création d'un atelier de fabrication de savons et de cosmétiques naturels à base d'huile d'argan, vendus aux boutiques, aux hôtels et en ligne.",
             investissement="310000", montant="250000", apport="60000", duree="60", emplois="3", demarrage="01/03/2027",
             ville_projet="Salé", banque="Banque Atlas Démo")


class Server:
    def __enter__(self):
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(HERE))
        handler.log_message = lambda *a, **k: None
        self.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}/index.html"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        return self

    def __exit__(self, *a):
        self.httpd.shutdown()
        self.httpd.server_close()


def launch(p):
    spec = os.environ.get("PORTAL_BROWSER", "")
    if spec.startswith("/") or spec.endswith(".exe"):
        return p.chromium.launch(executable_path=spec)
    for channel in ([spec] if spec else ["msedge", "chrome"]):
        try:
            return p.chromium.launch(channel=channel)
        except Exception:
            continue
    for path in ("/usr/bin/google-chrome", "/usr/bin/chromium"):
        if os.path.exists(path):
            return p.chromium.launch(executable_path=path)
    raise RuntimeError("No Chromium-based browser found: set PORTAL_BROWSER")


def put(page, fid, val):
    box = page.locator(f'[data-field="{fid}"]')
    box.wait_for()
    if box.locator("select").count():
        box.locator("select").select_option(val)
    elif box.locator('input[type="radio"]').count():
        box.locator(f'input[value="{val}"]').check()
    elif box.locator("textarea").count():
        box.locator("textarea").fill(val)
    else:
        box.locator("input").fill(val)


def fill(page, data):
    for k, v in data.items():
        put(page, k, v)


class Base(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = Server().__enter__()
        cls.pw = sync_playwright().start()
        cls.browser = launch(cls.pw)
        cls.tmp = tempfile.TemporaryDirectory()
        cls.files = {}
        for name, data in (("Plan_affaires.pdf", PDF), ("Plan_affaires.docx", make_docx()), ("Plan avec espace.pdf", PDF), ("notes.txt", b"hello"),
                           ("faux.pdf", b"not a pdf at all"), ("vide.pdf", b""), ("gros.pdf", PDF + b"0" * (5 * 1024 * 1024 + 10))):
            p = Path(cls.tmp.name) / name
            p.write_bytes(data)
            cls.files[name] = str(p)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.srv.__exit__()
        cls.tmp.cleanup()

    def setUp(self):
        self.ctx = self.browser.new_context(locale="fr-FR")
        self.page = self.ctx.new_page()
        self.errors = []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("dialog", lambda d: (self.errors.append("dialog: " + d.message), d.dismiss()))

    def tearDown(self):
        self.ctx.close()
        self.assertEqual(self.errors, [], "JavaScript errors or dialogs in the page")

    def open(self, qs=""):
        self.page.goto(f"{self.srv.url}?today={TODAY}&{qs}")

    def login(self):
        p = self.page
        p.fill("#login-email", "demo@guichet-demo.example")
        p.fill("#login-code", "000000")
        p.click("button[type=submit]")

    def choose(self, prog="prog-a"):
        self.page.check(f"#prog-{prog}")
        self.page.click("button[type=submit]")

    def next(self):
        self.page.click("button[type=submit]")

    def to_step(self, n, qs="captcha=off", prog="prog-a"):
        self.open(qs)
        self.login()
        self.choose(prog)
        for i, data in enumerate((STEP1, STEP2, STEP3), 1):
            if i == n:
                return
            fill(self.page, data)
            self.next()
            self.page.wait_for_selector("h1")

    def to_documents(self, qs="captcha=off", prog="prog-a"):
        self.open(qs)
        self.login()
        self.choose(prog)
        for data in (STEP1, STEP2, STEP3):
            fill(self.page, data)
            if prog == "prog-b":
                pass
            self.next()
        self.page.check("#attest")
        self.page.check("#cond")
        self.page.check("#robot")
        self.next()
        self.page.wait_for_selector("input[type=file]")

    def err_text(self):
        return self.page.locator("#summary, .error").all_inner_texts()


class TestFlow(Base):
    def test_full_submission_program_a(self):
        self.to_documents()
        for slot in ("cin", "cv", "plan", "financement", "previsions"):
            self.page.set_input_files(f"#doc-{slot}", self.files["Plan_affaires.pdf" if slot != "cv" else "Plan_affaires.docx"])
        self.next()
        self.page.wait_for_selector("#submit")
        self.page.click("#submit")
        self.page.wait_for_selector("#reference")
        ref = self.page.inner_text("#reference")
        self.assertRegex(ref, r"^DEMO-2026-[0-9A-F]{8}$")
        body = self.page.inner_text("main")
        self.assertIn("BENNANI", body)
        self.assertIn("250 000 MAD".replace(" ", " "), body.replace(" ", " "))
        rec = self.page.evaluate("window.guichetDemo.lastReceipt()")
        self.assertTrue(rec["demo"])
        self.assertEqual(len(rec["files"]), 5)

    def test_same_data_gives_same_reference(self):
        refs = []
        for _ in range(2):
            self.setUp()
            self.to_documents()
            for slot in ("cin", "cv", "plan", "financement", "previsions"):
                self.page.set_input_files(f"#doc-{slot}", self.files["Plan_affaires.pdf"])
            self.next()
            self.page.click("#submit")
            self.page.wait_for_selector("#reference")
            refs.append(self.page.inner_text("#reference"))
            self.tearDown()
        self.assertEqual(refs[0], refs[1])

    def test_program_b_needs_the_bank_letter(self):
        self.open("captcha=off")
        self.login()
        self.choose("prog-b")
        s3 = dict(STEP3, banque_accord=STEP3["banque"])
        s3.pop("banque")
        for data in (STEP1, STEP2, s3):
            fill(self.page, data)
            self.next()
        self.page.check("#attest")
        self.page.check("#cond")
        self.page.check("#robot")
        self.next()
        for slot in ("cin", "cv", "plan", "financement", "previsions"):
            self.page.set_input_files(f"#doc-{slot}", self.files["Plan_affaires.pdf"])
        self.next()
        self.assertTrue(any("accord de principe" in t for t in self.err_text()))
        self.page.set_input_files("#doc-accord", self.files["Plan_affaires.pdf"])
        self.next()
        self.page.wait_for_selector("#submit")

    def test_reload_keeps_the_draft(self):
        self.to_step(2)
        self.page.reload()
        self.page.wait_for_selector("h1")
        self.assertIn("Entreprise", self.page.inner_text("h1"))
        self.page.goto(self.page.url.split("#")[0] + "#/etape/1")
        self.assertEqual(self.page.locator('[data-field="nom"] input').input_value(), "BENNANI")


class TestTraps(Base):
    def test_phone_with_spaces(self):
        self.to_step(1)
        fill(self.page, dict(STEP1, telephone="06 00 00 00 00"))
        self.next()
        self.assertTrue(any("sans espace" in t for t in self.err_text()))

    def test_date_format(self):
        self.to_step(1)
        fill(self.page, dict(STEP1, date_naissance="1994-05-02"))
        self.next()
        self.assertTrue(any("JJ/MM/AAAA" in t for t in self.err_text()))

    def test_cin_lowercase(self):
        self.to_step(1)
        fill(self.page, dict(STEP1, cin="ab123456"))
        self.next()
        self.assertTrue(any("CIN invalide" in t for t in self.err_text()))

    def test_conditional_fields_depend_on_status(self):
        self.to_step(2)
        self.assertEqual(self.page.locator('[data-field="rc"]').count(), 0)
        put(self.page, "statut", "sarl")
        for f in ("raison_sociale", "rc", "tribunal_rc", "ice", "date_creation"):
            self.assertEqual(self.page.locator(f'[data-field="{f}"]').count(), 1, f)
        put(self.page, "statut", "ae")
        self.assertEqual(self.page.locator('[data-field="numero_ae"]').count(), 1)
        self.assertEqual(self.page.locator('[data-field="ice"]').count(), 0)

    def test_amounts_must_be_plain_digits(self):
        self.to_step(3)
        fill(self.page, dict(STEP3, montant="250 000"))
        self.next()
        self.assertTrue(any("chiffres uniquement" in t for t in self.err_text()))

    def test_financing_plan_must_balance(self):
        self.to_step(3)
        fill(self.page, dict(STEP3, apport="50000"))
        self.next()
        self.assertTrue(any("équilibré" in t for t in self.err_text()))

    def test_program_ceiling(self):
        self.to_step(3)
        fill(self.page, dict(STEP3, investissement="1500000", montant="1300000", apport="200000"))
        self.next()
        self.assertTrue(any("plafond" in t for t in self.err_text()))

    def test_description_length(self):
        self.to_step(3)
        fill(self.page, dict(STEP3, description="x" * 1600))
        self.next()
        self.assertTrue(any("1500" in t for t in self.err_text()))

    def test_start_date_must_be_future(self):
        self.to_step(3)
        fill(self.page, dict(STEP3, demarrage="01/01/2026"))
        self.next()
        self.assertTrue(any("futur" in t for t in self.err_text()))

    def test_cannot_skip_steps(self):
        self.open("captcha=off")
        self.login()
        self.choose()
        self.page.goto(self.page.url.split("#")[0] + "#/documents")
        self.page.wait_for_selector("h1")
        self.assertIn("Identité", self.page.inner_text("h1"))

    def test_upload_rules(self):
        self.to_documents()
        up = lambda name, slot="plan": (self.page.set_input_files(f"#doc-{slot}", self.files[name]), self.page.wait_for_timeout(250), self.page.inner_text(f"#st-{slot}"))[2]
        self.assertIn("Nom de fichier invalide", up("Plan avec espace.pdf"))
        self.assertIn("Format refusé", up("notes.txt"))
        self.assertIn("pas un PDF valide", up("faux.pdf"))
        self.assertIn("vide", up("vide.pdf"))
        self.assertIn("trop volumineux", up("gros.pdf"))
        self.assertIn("Reçu", up("Plan_affaires.pdf"))
        self.assertIn("Reçu", up("Plan_affaires.docx", "cv"))

    def test_pdf_only_mode(self):
        self.to_documents("captcha=off&pdf_only=1")
        self.page.set_input_files("#doc-plan", self.files["Plan_affaires.docx"])
        self.page.wait_for_timeout(250)
        self.assertIn("PDF uniquement", self.page.inner_text("#st-plan"))

    def test_missing_required_documents_block(self):
        self.to_documents()
        self.next()
        self.assertTrue(any("Pièce manquante" in t for t in self.err_text()))

    def test_robot_check_needs_the_code(self):
        self.to_step(3, qs="")
        fill(self.page, STEP3)
        self.next()
        self.page.check("#attest")
        self.page.check("#cond")
        self.next()
        self.assertTrue(any("robot" in t for t in self.err_text()))
        self.page.click("#robot")
        self.page.wait_for_selector("canvas")
        self.page.fill("#robot-code", "WRONG")
        self.page.click(".challenge button")
        self.assertTrue(any("incorrect" in t for t in self.err_text()))

    def test_session_expires_and_draft_is_kept(self):
        self.to_step(2, qs="captcha=off&timeout=2")
        self.page.wait_for_timeout(4500)
        self.assertIn("Connexion", self.page.inner_text("h1"))
        self.assertIn("expiré", self.page.inner_text("main"))
        self.login()
        self.page.goto(self.page.url.split("#")[0] + "#/etape/1")
        self.assertEqual(self.page.locator('[data-field="nom"] input').input_value(), "BENNANI")

    def test_wrong_login(self):
        self.open()
        self.page.fill("#login-email", "x@y.z")
        self.page.fill("#login-code", "111111")
        self.page.click("button[type=submit]")
        self.assertIn("incorrects", self.page.inner_text("#login-err"))


class TestVariants(Base):
    def test_every_variant_still_completes(self):
        seen_labels = set()
        for v in range(0, 13):
            self.setUp()
            self.to_documents(f"captcha=off&variant={v}")
            seen_labels.add(self.page.evaluate("GD.labelFor('nom', %d)" % v))
            for slot in ("cin", "cv", "plan", "financement", "previsions"):
                self.page.set_input_files(f"#doc-{slot}", self.files["Plan_affaires.pdf"])
            self.next()
            self.page.click("#submit")
            self.page.wait_for_selector("#reference")
            self.assertRegex(self.page.inner_text("#reference"), r"^DEMO-2026-[0-9A-F]{8}$", f"variant {v}")
            self.tearDown()
        self.assertGreater(len(seen_labels), 1, "labels never change between variants")

    def test_variants_change_labels_and_order(self):
        orders = set()
        for v in (0, 1, 2, 3, 5):
            self.setUp()
            self.to_step(1, f"captcha=off&variant={v}")
            orders.add(tuple(self.page.locator("[data-field]").evaluate_all("els=>els.map(e=>e.dataset.field)")))
            self.tearDown()
        self.assertGreater(len(orders), 2)


if __name__ == "__main__":
    unittest.main(verbosity=2)
