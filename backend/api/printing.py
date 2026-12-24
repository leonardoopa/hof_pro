"""Documentos impressos pelo servidor (termo assinado e cartão de rastreabilidade), só por rotas autenticadas.

A mesma folha da ficha completa e das orientações (frontend/src/styles/sheet.css). As letras Figtree e Jost quem põe é o
frontend, ao abrir a página (api/printable.js); sem elas vale a letra do sistema.
"""

import re
from html import escape

from django.utils import timezone

from apps.accounts.models import User

CSS = """
body{margin:0;padding:0 16px 64px;background:#e2d6f5;color:#2a2236;font:15px/1.5 Figtree,system-ui,-apple-system,'Segoe UI',sans-serif}
.bar,.sheet{max-width:880px;margin:0 auto}
.bar{padding:14px 0;text-align:right}
.bar button{min-height:42px;padding:0 20px;border:0;border-radius:12px;background:#6c4f9c;color:#fff;font:inherit;font-weight:500;cursor:pointer}
.bar button:hover{background:#573e83}
.bar button:focus-visible{outline:3px solid #6c4f9c;outline-offset:3px}
.sheet{box-sizing:border-box;padding:48px 56px 56px;border-radius:8px;background:#fff}
.by{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 32px}
.by p{display:flex;flex-wrap:wrap;gap:0 18px;margin:0}
strong,th{font-weight:600}
h1,h2,.day th{font-family:Jost,Figtree,system-ui,sans-serif;font-weight:300}
h1{margin:36px 0 0;font-size:42px;line-height:1.08;letter-spacing:-.012em}
h2{margin:34px 0 10px;padding-top:24px;border-top:1px solid #e6e0ef;color:#573e83;font-size:27px;line-height:1.15}
.by span,.by p+p,dt,small,.muted,thead th{color:#645a77}
dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:3px 20px;margin:18px 0 32px}
dd{margin:0;overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:8px 16px 8px 0;border-top:1px solid #e6e0ef;text-align:left;vertical-align:top}
th:last-child,td:last-child{padding-right:0;text-align:right;white-space:nowrap}
thead th{border-top:0;font-size:12px;font-weight:500}
.day th{padding-top:22px;font-size:22px;text-align:left}
.day+tr td{border-top:0}
small{display:block;font-size:13px}
.term{max-width:76ch;overflow-wrap:anywhere;white-space:pre-wrap}
.sig{display:inline-block;min-width:280px;border-bottom:1px solid #2a2236}
.sig img{display:block;max-height:110px}
.hash{overflow-wrap:anywhere;font:13px/1.5 ui-monospace,Menlo,monospace}
.wrong{padding:14px 18px;border-radius:12px;background:#f8e1e3;color:#a83742;font-weight:600}
@media screen and (max-width:700px){
.sheet{padding:26px 18px 36px}
h1{margin-top:22px;font-size:32px}
thead{display:none}
table,tbody,.day,.day th{display:block}
tr:not(.day){display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 16px;padding:10px 0;border-top:1px solid #e6e0ef}
.day+tr{border-top:0}
td{grid-column:1/-1;padding:0;border:0}
td:first-child{grid-column:1;font-weight:600}
td:last-child{grid-area:1/2;font-weight:600}
td:nth-child(3)::before{content:"Lote "}
td:nth-child(n+2) small{display:inline;margin-left:8px}
}
@media print{
.bar{display:none}
body{padding:0;background:none;font-size:14px}
.sheet{max-width:none;padding:0;border-radius:0}
h1{margin-top:22px;font-size:34px}
h2{margin-top:20px;padding-top:16px;font-size:24px;break-after:avoid}
dl{margin-bottom:22px}
tr,.end{break-inside:avoid}
.day{break-after:avoid}
.wrong{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
"""


def esc(value) -> str:
    return escape("" if value is None else str(value))


def _css_text(value: str) -> str:
    """Texto entre aspas numa regra de CSS dentro de <style>: aspas, barra e "<" viram escapes, nunca marcação."""
    return re.sub(r'[\\"<]', lambda m: f"\\{ord(m[0]):x} ", re.sub(r"[\x00-\x1f\x7f]+", " ", value))


def _footer(title: str) -> str:
    font = "font:9pt Figtree,system-ui,sans-serif;color:#645a77"
    return (
        "@page{size:A4;margin:13mm 16mm 16mm;"
        f'@bottom-left{{content:"{_css_text(title)}";{font}}}'
        f'@bottom-right{{content:counter(page) " de " counter(pages);{font}}}}}'
    )


def page(title: str, user: User, heading: str, facts: list[tuple[str, str]], body: str) -> str:
    """title nomeia o PDF e o rodapé das folhas; user é quem assina; facts sai como "nome: valor", sem os vazios."""
    who = [user.full_name, user.professional_title, user.license_number]
    who = " ".join(f"<{tag}>{esc(text)}</{tag}>" for tag, text in zip(("strong", "span", "span"), who, strict=True) if text)
    issued = timezone.localtime().strftime("%d/%m/%Y, às %H:%M")
    rows = "".join(f"<dt>{esc(name)}</dt><dd>{esc(text)}</dd>" for name, text in facts if text)
    return (
        '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        f"<title>{esc(title)}</title><style>{CSS}{_footer(title)}</style></head><body>"
        '<div class="bar"><button onclick="window.print()">Imprimir ou salvar em PDF</button></div>'
        f'<main class="sheet"><header class="by"><p>{who}</p><p>Emitido em {issued}</p></header>'
        f"<h1>{esc(heading)}</h1><dl>{rows}</dl>{body}</main></body></html>"
    )
