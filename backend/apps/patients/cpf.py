"""CPF do paciente: guardado só com dígitos, conferido pelos dígitos verificadores e formatado só para exibir."""

import re


def normalize_cpf(value: str) -> str:
    """Só os dígitos 0-9: `529.982.247-25` e `52998224725` são o mesmo CPF. Dígito de outro alfabeto (largura
    total, arábico) não conta: `\\d` e `int()` aceitariam."""
    return re.sub(r"[^0-9]", "", value or "")


def _check_digit(digits: str) -> int:
    weight = len(digits) + 1
    total = sum(int(d) * (weight - i) for i, d in enumerate(digits))
    rest = (total * 10) % 11
    return 0 if rest == 10 else rest


def is_valid_cpf(digits: str) -> bool:
    """11 dígitos com os dois verificadores certos. Sequências repetidas (`111.111.111-11`) passam na conta, mas não existem."""
    if not re.fullmatch(r"[0-9]{11}", digits or "") or len(set(digits)) == 1:
        return False
    return _check_digit(digits[:9]) == int(digits[9]) and _check_digit(digits[:10]) == int(digits[10])


def format_cpf(digits: str) -> str:
    """`000.000.000-00` para exibir; vazio continua vazio."""
    if not digits:
        return ""
    return f"{digits[:3]}.{digits[3:6]}.{digits[6:9]}-{digits[9:11]}"
