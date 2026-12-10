import json
from pathlib import Path
import tempfile
import unittest
from contextlib import redirect_stderr
from datetime import date
from io import StringIO

from radar_ics import index_events, main, merge_calendar, parse_calendar

BASE = Path(__file__).resolve().parents[1] / "radar-poa.ics"
AS_OF = date(2026, 12, 2)


def item(**changes):
    return {
        "key": "encontro-publico",
        "title": "Encontro público",
        "date": "2026-12-02",
        "start": "15:00",
        "location": "Centro Cultural",
        "url": "https://www.portoalegre.rs.gov.br/agenda",
        "description": "Sessão aberta ao público.",
        **changes,
    }


def events(data):
    lines, root = parse_calendar(data)
    by_uid, by_key, _ = index_events(root)
    return lines, root, by_uid, by_key


class RadarTest(unittest.TestCase):
    def setUp(self):
        self.base = BASE.read_bytes()

    def test_preserva_calendario_real_e_reexecucao(self):
        self.assertEqual(merge_calendar(self.base, [], AS_OF), self.base)
        output = merge_calendar(self.base, [item()], AS_OF)
        old_lines, old_root, old_events, _ = events(self.base)
        lines, root, new_events, _ = events(output)
        self.assertEqual(len(new_events), len(old_events) + 1)
        for uid, before in old_events.items():
            after = new_events[uid]
            self.assertEqual(old_lines[before.first:before.last], lines[after.first:after.last])
        old_tz = next(c for c in old_root.children if c.name == "VTIMEZONE")
        tz = next(c for c in root.children if c.name == "VTIMEZONE")
        self.assertEqual(old_lines[old_tz.first:old_tz.last], lines[tz.first:tz.last])
        self.assertEqual(merge_calendar(output, [item()], AS_OF), output)

    def test_folding_escaped_text_and_all_day(self):
        event = item(title="🎭" * 35 + r", sessão; às 15h \ grátis", end_date="2026-12-04")
        del event["start"]
        output = merge_calendar(self.base, [event], AS_OF)
        lines, _, by_uid, keys = events(output)
        added = by_uid[keys[event["key"]]]
        for line in lines[added.first:added.last]:
            self.assertLessEqual(len(line), 75)
            line.decode("utf-8")
        self.assertNotIn(b"\n", output.replace(b"\r\n", b""))
        self.assertTrue(added.get("SUMMARY").value.endswith(r"\, sessão\; às 15h \\ grátis"))
        self.assertEqual(added.get("DTSTART").header, "DTSTART;VALUE=DATE")
        self.assertEqual(added.get("DTEND").value, "20261204")

    def test_janela_e_fim_desconhecido(self):
        output = merge_calendar(self.base, [
            item(key="anterior", date="2026-12-01"),
            item(key="primeiro"),
            item(key="ultimo", date="2026-12-08"),
            item(key="posterior", date="2026-12-09"),
        ], AS_OF)
        _, _, by_uid, keys = events(output)
        self.assertEqual(set(keys), {"primeiro", "ultimo"})
        self.assertIsNone(by_uid[keys["primeiro"]].get("DTEND"))

    def test_atualiza_uid_legado_e_reagenda_pela_key(self):
        _, _, original, _ = events(self.base)
        uid = next(iter(original))
        old = original[uid]
        updated = merge_calendar(self.base, [item(uid=uid, start="16:00")], AS_OF)
        changed = item(date="2026-12-03", start="17:00", end="00:30", end_date="2026-12-04")
        output = merge_calendar(updated, [changed], AS_OF)
        _, _, by_uid, keys = events(output)
        self.assertEqual(set(original), set(by_uid))
        self.assertEqual(keys[changed["key"]], uid)
        self.assertEqual(by_uid[uid].get("DTSTART").value, "20261203T170000")
        self.assertEqual(by_uid[uid].get("DTEND").value, "20261204T003000")
        self.assertEqual(by_uid[uid].get("SEQUENCE").value, "2")
        self.assertNotEqual(by_uid[uid].get("DTSTAMP").value, old.get("DTSTAMP").value)

    def test_uid_novo_independe_da_data_e_hora(self):
        first = merge_calendar(self.base, [item()], AS_OF)
        moved = item(date="2026-12-04", start="18:00")
        updated = merge_calendar(first, [moved], AS_OF)
        independent = merge_calendar(self.base, [moved], AS_OF)
        _, _, previous, keys = events(first)
        uid = keys[moved["key"]]
        self.assertEqual(events(updated)[3], events(independent)[3])
        self.assertEqual(set(events(updated)[2]), set(previous))
        self.assertEqual(events(updated)[2][uid].get("SEQUENCE").value, "1")

    def test_identidade_ambigua_no_calendario_base(self):
        _, _, original, _ = events(self.base)
        legacy = next(iter(original.values()))
        lines, _, _, _ = events(self.base)
        duplicate = b"\r\n".join(lines[legacy.first:legacy.last]).replace(
            legacy.get("UID").value.encode(), b"outro-uid"
        )
        base = self.base.replace(b"END:VCALENDAR", duplicate + b"\r\nEND:VCALENDAR")
        matching = item(title="Mostra SOMOS: abertura com Flores de 70 + conversa", start="19:30")
        with self.assertRaisesRegex(ValueError, "ambíguo"):
            merge_calendar(base, [matching], AS_OF)

    def test_identidade_legada_e_conflito_com_uid_explicito(self):
        _, _, original, _ = events(self.base)
        matching = item(title="  BRENDA BILLMANN: As Linhas que Teci ", start="20:00")
        output = merge_calendar(self.base, [matching], AS_OF)
        _, _, by_uid, keys = events(output)
        self.assertEqual(set(by_uid), set(original))
        self.assertIn("Brenda", original[keys[matching["key"]]].get("SUMMARY").value)
        with self.assertRaises(ValueError):
            merge_calendar(self.base, [dict(matching, uid=next(iter(original)))], AS_OF)

    def test_rejeita_duplicatas_privacidade_injecao_e_datas(self):
        for payload in (
            [item(), item(key="duplicata")],
            [item(), item(start="17:00")],
            [item(private_notes="reservado")],
            [item(description="Contato: pessoal@dominio.com")],
            [item(url="http://127.0.0.1/evento")],
            [item(url="https://user:senha@dominio.com/evento")],
            [item(url="https://dominio.com/evento?token=123")],
            [item(url="https://dominio.com/%0d%0aUID:injetado")],
            [item(title="Evento\r\nUID:injetado")],
            [item(date="2026-02-30")],
            [item(end="14:59")],
            [item(uid="desconhecido")],
        ):
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                merge_calendar(self.base, payload, AS_OF)
        uid = next(iter(events(self.base)[2]))
        duplicate = self.base.replace(b"END:VCALENDAR", (
            f"BEGIN:VEVENT\r\nUID:{uid}\r\nEND:VEVENT\r\nEND:VCALENDAR".encode()
        ))
        with self.assertRaises(ValueError):
            merge_calendar(duplicate, [], AS_OF)

    def test_cli_preserva_saida_em_falha_e_protege_entradas(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "base.ics"
            payload = Path(directory) / "events.json"
            output = Path(directory) / "out.ics"
            source.write_bytes(self.base)
            output.write_bytes(b"anterior")
            args = ["--base", str(source), "--events", str(payload), "--as-of", AS_OF.isoformat()]
            payload.write_text(json.dumps([item(title="inválido\n")]), encoding="utf-8")
            with redirect_stderr(StringIO()), self.assertRaises(SystemExit):
                main([*args, "--out", str(output)])
            self.assertEqual(output.read_bytes(), b"anterior")
            payload.write_text("[]", encoding="utf-8")
            with redirect_stderr(StringIO()), self.assertRaises(SystemExit):
                main([*args, "--out", str(source)])
            self.assertEqual(main([*args, "--out", str(output)]), 0)
            self.assertEqual(source.read_bytes(), self.base)
            self.assertEqual(output.read_bytes(), self.base)


if __name__ == "__main__":
    unittest.main()
