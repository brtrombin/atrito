"""Apply verified public events to a local Radar calendar."""
import argparse
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone
import ipaddress
import json
import os
from pathlib import Path
import re
import tempfile
import unicodedata
from urllib.parse import parse_qsl, unquote, urlsplit
from uuid import NAMESPACE_URL, uuid5
from zoneinfo import ZoneInfo

TZID = "America/Sao_Paulo"
KEY = "X-RADAR-KEY"
REQUIRED = {"key", "title", "date", "location", "url", "description"}
OPTIONAL = {"start", "end", "end_date", "uid"}
MANAGED = {"SUMMARY", "DTSTART", "DTEND", "LOCATION", "URL", "DESCRIPTION", KEY}
SENSITIVE = re.compile(
    r"(?i)(?:\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|"
    r"\b(?:password|senha|api[_-]?key|access[_-]?token|secret)\s*[:=])"
)


@dataclass
class Property:
    name: str
    header: str
    value: str
    first: int
    last: int


@dataclass
class Component:
    name: str
    first: int
    last: int = 0
    end_first: int = 0
    properties: list = field(default_factory=list)
    children: list = field(default_factory=list)

    def get(self, name, required=False):
        matches = [prop for prop in self.properties if prop.name == name]
        if len(matches) > 1 or (required and not matches):
            raise ValueError(f"{self.name}: cardinalidade inválida para {name}")
        return matches[0] if matches else None


def parse_calendar(data):
    # Unfold bytes first: older producers can fold inside a UTF-8 character.
    lines = data.replace(b"\r\n", b"\n").split(b"\n")
    if lines[-1] == b"":
        lines.pop()
    logical = []
    for index, line in enumerate(lines):
        if b"\r" in line or not line:
            raise ValueError("linha ICS inválida")
        if line.startswith((b" ", b"\t")):
            if not logical:
                raise ValueError("continuação ICS sem linha anterior")
            first, _, value = logical[-1]
            logical[-1] = first, index + 1, value + line[1:]
        else:
            logical.append((index, index + 1, line))

    stack = []
    root = None
    for first, last, raw in logical:
        line = raw.decode("utf-8")
        # A quoted parameter may itself contain a colon.
        parts = None
        # Scan only the header so quotes in the value are irrelevant.
        quoted = False
        for offset, char in enumerate(line):
            if char == '"':
                quoted = not quoted
            elif char == ":" and not quoted:
                parts = line[:offset], line[offset + 1:]
                break
        if parts is None:
            raise ValueError("propriedade ICS inválida")
        header, value = parts
        name = header.split(";", 1)[0].upper()
        if not re.fullmatch(r"[A-Z0-9-]+", name):
            raise ValueError("nome de propriedade ICS inválido")
        if name == "BEGIN":
            kind = value.upper()
            if header.upper() != name or not re.fullmatch(r"[A-Z0-9-]+", kind):
                raise ValueError("BEGIN inválido")
            component = Component(kind, first)
            if stack:
                stack[-1].children.append(component)
            elif root is not None or kind != "VCALENDAR":
                raise ValueError("esperado um VCALENDAR")
            else:
                root = component
            if (kind == "VCALENDAR" and stack
                    or kind in {"VEVENT", "VTIMEZONE"}
                    and (not stack or stack[-1] is not root)):
                raise ValueError("componente ICS fora do nível esperado")
            stack.append(component)
        elif name == "END":
            if not stack or stack[-1].name != value.upper() or header.upper() != name:
                raise ValueError("END sem BEGIN correspondente")
            component = stack.pop()
            component.end_first, component.last = first, last
        elif stack:
            stack[-1].properties.append(Property(name, header, value, first, last))
        else:
            raise ValueError("propriedade fora do VCALENDAR")
    if root is None or stack or root.get("VERSION", True).value != "2.0":
        raise ValueError("VCALENDAR 2.0 inválido")
    root.get("PRODID", True)
    return lines, root


def parse_date(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError("data esperada no formato YYYY-MM-DD")
    return date.fromisoformat(value)


def parse_time(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{2}:[0-9]{2}", value):
        raise ValueError("horário esperado no formato HH:MM")
    return time.fromisoformat(value)


def public_url(value):
    if (not re.fullmatch(r"[A-Za-z0-9:/?#\[\]@!$&'()*+,;=._~%-]+", value)
            or re.search(r"%(?![0-9a-fA-F]{2})", value)):
        raise ValueError("URL pública inválida")
    try:
        parsed = urlsplit(value)
        port = parsed.port
    except ValueError:
        raise ValueError("URL pública inválida") from None
    host = (parsed.hostname or "").rstrip(".")
    decoded = unquote(value)
    if (any(unicodedata.category(c) in {"Cc", "Zl", "Zp"} for c in decoded)
            or SENSITIVE.search(decoded)):
        raise ValueError("URL contém dado potencialmente privado")
    if (parsed.scheme not in {"http", "https"} or parsed.username is not None
            or port == 0 or "%" in host):
        raise ValueError("URL pública inválida")
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        domain = r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}"
        if (not re.fullmatch(domain, host) or host.split(".")[-1] in {
            "local", "localhost", "internal", "intranet", "lan", "home",
            "test", "invalid", "example", "onion", "corp",
        }):
            raise ValueError("URL requer um domínio público")
    else:
        if not address.is_global or address.is_multicast:
            raise ValueError("URL requer um endereço público")
    for name, content in parse_qsl(parsed.query, keep_blank_values=True):
        if (re.search(r"token|secret|pass(?:word|code)?|auth|signature|session|api.?key|email",
                      name, re.I) or name.lower() in {"sig", "key", "code"} or SENSITIVE.search(content)):
            raise ValueError("URL contém parâmetro potencialmente privado")


def escape_text(value):
    return value.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")


def unescape_text(value):
    return re.sub(r"\\([nN,;\\])", lambda match: (
        "\n" if match[1].lower() == "n" else match[1]
    ), value)


def normalized_title(title):
    return " ".join(unicodedata.normalize("NFKC", title).casefold().split())


def temporal_value(day, clock):
    if clock is None:
        return ";VALUE=DATE", day.isoformat().replace("-", "")
    return f";TZID={TZID}", day.isoformat().replace("-", "") + "T" + clock.strftime("%H%M%S")


def event_input(item):
    if (not isinstance(item, dict) or not REQUIRED <= item.keys()
            or item.keys() - REQUIRED - OPTIONAL):
        raise ValueError("campos do evento inválidos")
    for name, value in item.items():
        if (not isinstance(value, str) or not value.strip()
                or any(unicodedata.category(c) in {"Cc", "Cs", "Zl", "Zp"} for c in value)):
            raise ValueError(f"campo inválido: {name}")
    key = item["key"]
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", key) or len(key) > 128:
        raise ValueError("key deve ser um slug de até 128 caracteres")
    for name in ("title", "location", "description"):
        if SENSITIVE.search(item[name]):
            raise ValueError(f"possível dado privado no campo {name}")
    if len(item["description"]) > 500:
        raise ValueError("description deve ter até 500 caracteres")
    public_url(item["url"])
    day = parse_date(item["date"])
    start = parse_time(item["start"]) if "start" in item else None
    fields = {"DTSTART": temporal_value(day, start)}
    if "end" in item or "end_date" in item:
        if (start is None and "end" in item) or (start is not None and "end" not in item):
            raise ValueError("fim de evento com hora exige end; evento de dia inteiro usa end_date")
        end_day = parse_date(item["end_date"]) if "end_date" in item else day
        end = parse_time(item["end"]) if "end" in item else None
        if (end_day, end or time.min) <= (day, start or time.min):
            raise ValueError("fim deve ser posterior ao início")
        fields["DTEND"] = temporal_value(end_day, end)
    for prop, name in (("SUMMARY", "title"), ("LOCATION", "location"),
                       ("DESCRIPTION", "description"), ("URL", "url"), (KEY, "key")):
        fields[prop] = "", item[name] if prop in {"URL", KEY} else escape_text(item[name])
    return day, (normalized_title(item["title"]), day, start), fields


def start_identity(prop):
    value = prop.value
    if re.fullmatch(r"[0-9]{8}", value):
        return datetime.strptime(value, "%Y%m%d").date(), None
    if not re.fullmatch(r"[0-9]{8}T[0-9]{6}Z?", value):
        raise ValueError("DTSTART inválido")
    start = datetime.strptime(value.rstrip("Z"), "%Y%m%dT%H%M%S")
    tz = re.search(r'(?:^|;)TZID=(?:"([^"]+)"|([^;]+))', prop.header, re.I)
    if tz or value.endswith("Z"):
        source = ZoneInfo(tz[1] or tz[2]) if tz else timezone.utc
        start = start.replace(tzinfo=source).astimezone(ZoneInfo(TZID))
    return start.date(), start.time()


def index_events(root):
    by_uid, by_key, by_identity = {}, {}, {}
    for event in root.children:
        if event.name != "VEVENT":
            continue
        uid = event.get("UID", True).value
        if not uid.strip() or uid in by_uid:
            raise ValueError("UID ausente ou duplicado no ICS")
        by_uid[uid] = event
        key = event.get(KEY)
        if key:
            if key.value in by_key:
                raise ValueError("key duplicada no ICS")
            by_key[key.value] = uid
        title = event.get("SUMMARY")
        start = event.get("DTSTART")
        if title and start:
            identity = normalized_title(unescape_text(title.value)), *start_identity(start)
            by_identity.setdefault(identity, set()).add(uid)
    return by_uid, by_key, by_identity


def fold(line):
    parts = []
    part = bytearray()
    for char in line:
        encoded = char.encode("utf-8")
        if len(part) + len(encoded) > 75:
            parts.append(bytes(part))
            part = bytearray(b" ")
        part.extend(encoded)
    parts.append(bytes(part))
    return parts


def render_event(lines, event, uid, fields, stamp):
    if event is None:
        result = [b"BEGIN:VEVENT", *fold(f"UID:{uid}")]
        pending = dict(fields, DTSTAMP=("", stamp), SEQUENCE=("", "0"))
    else:
        existing = {name: event.get(name) for name in MANAGED}
        changed = {
            name for name, prop in existing.items()
            if (None if prop is None else (prop.header[len(name):], prop.value)) != fields.get(name)
        }
        if not changed:
            return lines[event.first:event.last]
        if any(event.get(name) for name in ("RRULE", "RDATE", "EXDATE", "RECURRENCE-ID")):
            raise ValueError("alteração de evento recorrente é ambígua")
        sequence = event.get("SEQUENCE")
        if sequence and not re.fullmatch(r"[0-9]+", sequence.value):
            raise ValueError("SEQUENCE inválido")
        next_sequence = int(sequence.value if sequence else "0") + 1
        if next_sequence > 2147483647:
            raise ValueError("SEQUENCE excede o limite")
        pending = {name: value for name, value in fields.items() if name in changed}
        previous_stamp = event.get("DTSTAMP")
        if (previous_stamp and re.fullmatch(r"[0-9]{8}T[0-9]{6}Z", previous_stamp.value)
                and previous_stamp.value >= stamp):
            stamp = (datetime.strptime(previous_stamp.value, "%Y%m%dT%H%M%SZ")
                     + timedelta(seconds=1)).strftime("%Y%m%dT%H%M%SZ")
        pending.update(DTSTAMP=("", stamp), SEQUENCE=("", str(next_sequence)))
        # DURATION and DTEND are mutually exclusive. JSON owns the confirmed end.
        replaced = changed | {"DTSTAMP", "SEQUENCE", "DURATION"}
        result = []
        cursor = event.first
        for prop in event.properties:
            if prop.name in replaced:
                result.extend(lines[cursor:prop.first])
                if prop.name in pending:
                    suffix, value = pending.pop(prop.name)
                    result.extend(fold(f"{prop.name}{suffix}:{value}"))
                cursor = prop.last
        result.extend(lines[cursor:event.end_first])
    for name, (suffix, value) in pending.items():
        result.extend(fold(f"{name}{suffix}:{value}"))
    return result + ([b"END:VEVENT"] if event is None else lines[event.end_first:event.last])


def merge_calendar(data, items, as_of):
    if not isinstance(items, list):
        raise ValueError("JSON deve conter um array")
    lines, root = parse_calendar(data)
    by_uid, by_key, by_identity = index_events(root)
    expected = {uid: lines[event.first:event.last] for uid, event in by_uid.items()}
    edits = {}
    additions = []
    keys, identities, targets = set(), set(), set()
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    for item in items:
        day, identity, fields = event_input(item)
        key = item["key"]
        explicit = item.get("uid")
        if explicit is not None and explicit not in by_uid:
            raise ValueError("uid informado não existe no ICS base")
        if not 0 <= (day - as_of).days < 7:
            continue
        stable = f"radar-{uuid5(NAMESPACE_URL, f'urn:radar-poa:{key}')}@radar-poa"
        candidates = set(by_identity.get(identity, ()))
        candidates.update(uid for uid in (explicit, by_key.get(key), stable) if uid in by_uid)
        if len(candidates) > 1 or key in keys or identity in identities:
            raise ValueError("evento ambíguo ou duplicado")
        uid = next(iter(candidates), stable)
        if uid in targets:
            raise ValueError("mais de um evento aponta para o mesmo UID")
        event = by_uid.get(uid)
        previous_key = event.get(KEY) if event else None
        if previous_key and previous_key.value != key:
            raise ValueError("UID já associado a outra key")
        keys.add(key)
        identities.add(identity)
        targets.add(uid)
        rendered = render_event(lines, event, uid, fields, stamp)
        if event is None:
            additions.extend(rendered)
        elif rendered != expected[uid]:
            edits[event.first] = (event.last, rendered)
        expected[uid] = rendered

    if not edits and not additions:
        return data
    output = []
    cursor = 0
    for first, (last, replacement) in sorted(edits.items()):
        output.extend(lines[cursor:first])
        output.extend(replacement)
        cursor = last
    output.extend(lines[cursor:root.end_first])
    output.extend(additions)
    output.extend(lines[root.end_first:])
    merged = b"\r\n".join(output) + b"\r\n"
    checked_lines, checked_root = parse_calendar(merged)
    checked, _, _ = index_events(checked_root)
    if {uid: checked_lines[event.first:event.last] for uid, event in checked.items()} != expected:
        raise ValueError("verificação dos VEVENTs e UIDs falhou")

    def metadata(physical, calendar):
        result = list(physical)
        for event in sorted(calendar.children, key=lambda component: component.first, reverse=True):
            if event.name == "VEVENT":
                del result[event.first:event.last]
        return result

    if metadata(lines, root) != metadata(checked_lines, checked_root):
        raise ValueError("verificação dos metadados do calendário falhou")
    return merged


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("chave repetida em objeto JSON")
        result[key] = value
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("base", "events", "as-of", "out"):
        parser.add_argument(f"--{flag}", required=True)
    args = parser.parse_args(argv)
    base, events, out = map(Path, (args.base, args.events, args.out))
    try:
        for source in (base, events):
            if out.resolve() == source.resolve() or (out.exists() and out.samefile(source)):
                raise ValueError("a saída deve ser distinta dos arquivos de entrada")
        items = json.loads(events.read_text(encoding="utf-8"), object_pairs_hook=unique_object)
        result = merge_calendar(base.read_bytes(), items, parse_date(args.as_of))
        temporary = None
        try:
            with tempfile.NamedTemporaryFile(dir=out.parent, delete=False) as handle:
                temporary = Path(handle.name)
                handle.write(result)
            os.replace(temporary, out)
        finally:
            if temporary is not None:
                temporary.unlink(missing_ok=True)
    except (OSError, ValueError, OverflowError, KeyError) as error:
        # Do not echo potentially private JSON values, including decoder errors.
        message = str(error) if type(error) is ValueError and error.args else type(error).__name__
        parser.exit(1, f"radar_ics: {message}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
