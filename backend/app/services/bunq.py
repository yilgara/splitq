"""Thin wrapper around the Bunq SDK.

One context per Splitq user. Context JSON is stored on User.bunq_context.
All SDK state is thread-local, so restore before every call.
"""
from __future__ import annotations

import json
from tempfile import NamedTemporaryFile

import httpx
from bunq.sdk.context.api_context import ApiContext, ApiEnvironmentType
from bunq.sdk.context.bunq_context import BunqContext
from bunq.sdk.model.generated import endpoint as ep
from bunq.sdk.model.generated.object_ import AmountObject as Amount, PointerObject as Pointer

from app.config import BUNQ_ENV

SANDBOX_BASE = "https://public-api.sandbox.bunq.com"


def _env(override: str | None = None) -> ApiEnvironmentType:
    e = (override or BUNQ_ENV or "").lower()
    return (
        ApiEnvironmentType.PRODUCTION
        if e == "production"
        else ApiEnvironmentType.SANDBOX
    )


async def create_sandbox_user() -> str:
    """Mint a disposable sandbox user and return its raw API key."""
    async with httpx.AsyncClient(timeout=30) as client:
        res = await client.post(
            f"{SANDBOX_BASE}/v1/sandbox-user-person",
            headers={
                "Cache-Control": "no-cache",
                "User-Agent": "splitq-dev",
                "x-bunq-client-request-id": "splitq-sandbox",
                "x-bunq-geolocation": "0 0 0 0 000",
                "x-bunq-language": "en_US",
                "x-bunq-region": "en_US",
            },
        )
        if res.status_code >= 400:
            raise RuntimeError(f"bunq sandbox: {res.text[:200]}")
        data = res.json()
    # Response shape: {"Response": [{"ApiKey": {"api_key": "..."}}]}
    for item in data.get("Response", []):
        if "ApiKey" in item:
            return item["ApiKey"]["api_key"]
    raise RuntimeError("bunq: no api_key in response")


def handshake(api_key: str, description: str = "splitq") -> str:
    """Run installation + device + session. Return serialized context JSON."""
    ctx = ApiContext.create(_env(), api_key, description)
    return ctx.to_json()


def load(context_json: str) -> ApiContext:
    """Rehydrate a stored context."""
    return ApiContext.from_json(context_json)


def _activate(context_json: str) -> ApiContext:
    ctx = load(context_json)
    BunqContext.load_api_context(ctx)
    return ctx


def get_primary_account(context_json: str) -> dict | None:
    _activate(context_json)
    accounts = ep.MonetaryAccountBankApiObject.list().value or []
    print(f"[bunq] MonetaryAccountBank.list -> {len(accounts)} accounts")
    for a in accounts:
        print(f"  id={a.id_} status={getattr(a,'status',None)} desc={a.description} aliases={[(al.type_, al.value) for al in (a.alias or [])]}")
    if not accounts:
        wrappers = ep.MonetaryAccountApiObject.list().value or []
        print(f"[bunq] MonetaryAccount.list fallback -> {len(wrappers)} wrappers")
        accounts = [
            w.MonetaryAccountBank for w in wrappers if getattr(w, "MonetaryAccountBank", None)
        ]
    if not accounts:
        return None

    def iban_of(a) -> str | None:
        return next(
            (al.value for al in (a.alias or []) if al.type_ == "IBAN"),
            None,
        )

    # pick first active account with an IBAN; fall back to first account
    chosen = next(
        (a for a in accounts if iban_of(a) and getattr(a, "status", "ACTIVE") == "ACTIVE"),
        None,
    ) or next((a for a in accounts if iban_of(a)), accounts[0])

    return {
        "id": chosen.id_,
        "description": chosen.description,
        "currency": chosen.currency,
        "balance": float(chosen.balance.value) if chosen.balance else 0.0,
        "iban": iban_of(chosen),
    }


def create_payment(context_json: str, amount: float, currency: str, to_alias: dict, description: str) -> int:
    """to_alias = {type: 'IBAN'|'EMAIL'|'PHONE_NUMBER', value, name?}. Returns payment id."""
    _activate(context_json)
    mab = ep.MonetaryAccountBankApiObject.list().value[0]
    pointer = Pointer(
        type_=to_alias["type"],
        value=to_alias["value"],
        name=to_alias.get("name"),
    )
    pid = ep.PaymentApiObject.create(
        amount=Amount(value=f"{amount:.2f}", currency=currency),
        counterparty_alias=pointer,
        description=description[:140],
        monetary_account_id=mab.id_,
    ).value
    return pid


SUGAR_DADDY_EMAIL = "sugardaddy@bunq.com"


def topup_sugardaddy(context_json: str, amount: float, currency: str = "EUR") -> int:
    """Request money from sugardaddy@bunq.com — auto-accepted in sandbox."""
    _activate(context_json)
    mab = ep.MonetaryAccountBankApiObject.list().value[0]
    pointer = Pointer(type_="EMAIL", value=SUGAR_DADDY_EMAIL)
    return ep.RequestInquiryApiObject.create(
        amount_inquired=Amount(value=f"{amount:.2f}", currency=currency),
        counterparty_alias=pointer,
        description="splitq topup",
        allow_bunqme=False,
        monetary_account_id=mab.id_,
    ).value


def create_request(context_json: str, amount: float, currency: str, from_alias: dict, description: str) -> int:
    """Request money from a counterparty. Returns request id."""
    _activate(context_json)
    mab = ep.MonetaryAccountBankApiObject.list().value[0]
    pointer = Pointer(
        type_=from_alias["type"],
        value=from_alias["value"],
        name=from_alias.get("name"),
    )
    rid = ep.RequestInquiryApiObject.create(
        amount_inquired=Amount(value=f"{amount:.2f}", currency=currency),
        counterparty_alias=pointer,
        description=description[:140],
        allow_bunqme=True,
        monetary_account_id=mab.id_,
    ).value
    return rid
