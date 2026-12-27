from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction
from fastapi import APIRouter, Depends, HTTPException, Request, status

from apps.accounts.models import Invite, User
from apps.audit.models import AccessLog

from .. import ratelimit
from ..audit import client_ip, log_access
from ..deps import current_user
from ..orm import orm
from ..schemas import LoginIn, ProfileIn, RegisterIn, TokenOut, UserOut
from ..security import create_access_token

router = APIRouter(prefix="/auth", tags=["auth"])


def _token_for(user: User) -> TokenOut:
    return TokenOut(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.get("/invites/{token}", status_code=status.HTTP_204_NO_CONTENT)
@orm
def check_invite(token: str):
    """A tela de cadastro pergunta antes de mostrar o formulário."""
    if not Invite.objects.open().filter(token=token).exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Este convite não vale mais.")


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
@orm
@transaction.atomic
def register(data: RegisterIn):
    # A trava faz dois envios do mesmo link terminarem em uma conta só. Sem convite, nada diz se o e-mail tem conta.
    invite = Invite.objects.open().select_for_update().filter(token=data.invite).first()
    if invite is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "O cadastro precisa de um convite que ainda não foi usado.")
    email = data.email.lower()
    if User.objects.filter(email__iexact=email).exists():
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com esse e-mail.")
    candidate = User(email=email, full_name=data.full_name)
    try:
        validate_password(data.password, candidate)
    except ValidationError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, list(exc.messages))
    user = User.objects.create_user(
        email=email,
        password=data.password,
        full_name=data.full_name.strip(),
        professional_title=data.professional_title.strip(),
        license_number=data.license_number.strip(),
    )
    invite.user = user
    invite.save(update_fields=["user"])
    return _token_for(user)


@router.post("/login", response_model=TokenOut)
@orm
def login(data: LoginIn, request: Request):
    email, ip = data.email.lower(), client_ip(request) or ""
    wait = ratelimit.retry_after(email, ip)
    if wait:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"Muitas tentativas de login. Tente novamente em {-(-wait // 60)} minuto(s).",
            headers={"Retry-After": str(wait)},
        )
    user = authenticate(email=email, password=data.password)
    if user is None:
        ratelimit.register_failure(email, ip)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha incorretos.")
    ratelimit.reset(email, ip)
    return _token_for(user)


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(current_user)):
    return user


@router.patch("/me", response_model=UserOut)
@orm
def update_me(data: ProfileIn, request: Request, user: User = Depends(current_user)):
    """Nome, título e CRO da profissional: saem nos documentos e na arte de antes e depois."""
    fields = data.model_dump()
    for field, value in fields.items():
        setattr(user, field, value)
    user.save(update_fields=list(fields))
    log_access(user, AccessLog.Action.UPDATE, "perfil", user.id, request)
    return user
