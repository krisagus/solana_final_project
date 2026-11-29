#!/usr/bin/env python3
"""Solana Devnet RPC verifier for Taller 2 (Cashback Token-2022)."""

from __future__ import annotations

import argparse
import json
import sys
import time
from typing import Any

import requests

RPC_URL = "https://api.devnet.solana.com"
PROGRAM_ID = "AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF"
TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
ASSOCIATED_TOKEN_PROGRAM_ID = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
DEFAULT_OWNER = "Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG"
DEFAULT_BENEFICIARY = "3UpdhZyDqHiyevv1YaZN7ed8nqSvWBatQNnm9zLLQLNW"
REGISTRO_PDA = "8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri"


def rpc_call(method: str, params: list[Any], retries: int = 4) -> Any:
    payload = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            resp = requests.post(RPC_URL, json=payload, timeout=20)
            if resp.status_code == 429:
                time.sleep(1.5 * (attempt + 1))
                continue
            resp.raise_for_status()
            data = resp.json()
            if "error" in data:
                raise RuntimeError(f"RPC error ({method}): {data['error']}")
            return data.get("result")
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(1.0 * (attempt + 1))
    raise RuntimeError(f"RPC call failed after {retries} retries ({method}): {last_err}")


def get_recent_signatures(address: str, limit: int = 20) -> list[dict[str, Any]]:
    return rpc_call(
        "getSignaturesForAddress",
        [address, {"limit": limit, "commitment": "confirmed"}],
    ) or []


def get_transaction(signature: str) -> dict[str, Any] | None:
    return rpc_call(
        "getTransaction",
        [
            signature,
            {
                "encoding": "jsonParsed",
                "commitment": "confirmed",
                "maxSupportedTransactionVersion": 0,
            },
        ],
    )


def get_mint_details(mint: str) -> dict[str, Any]:
    res = rpc_call("getAccountInfo", [mint, {"encoding": "jsonParsed", "commitment": "confirmed"}])
    val = (res or {}).get("value")
    if not val:
        return {"exists": False}
    parsed_info = (val.get("data") or {}).get("parsed", {}).get("info", {})
    extensions = parsed_info.get("extensions") or []
    ext_map = {ext.get("extension"): ext.get("state") for ext in extensions if isinstance(ext, dict)}
    return {
        "exists": True,
        "owner_program": val.get("owner"),
        "decimals": parsed_info.get("decimals"),
        "supply": parsed_info.get("supply"),
        "mint_authority": parsed_info.get("mintAuthority"),
        "freeze_authority": parsed_info.get("freezeAuthority"),
        "extensions": sorted(ext_map.keys()),
        "token_metadata": ext_map.get("tokenMetadata"),
        "metadata_pointer": ext_map.get("metadataPointer"),
        "permanent_delegate": ext_map.get("permanentDelegate"),
    }


def get_token_balance(owner: str, mint: str) -> dict[str, Any]:
    res = rpc_call(
        "getTokenAccountsByOwner",
        [owner, {"mint": mint}, {"encoding": "jsonParsed", "commitment": "confirmed"}],
    )
    accounts = (res or {}).get("value") or []
    if not accounts:
        return {"exists": False, "ata": None, "amount_base": "0", "ui_amount": 0.0, "program": None}
    acc = accounts[0]
    info = acc["account"]["data"]["parsed"]["info"]
    tok = info["tokenAmount"]
    return {
        "exists": True,
        "ata": acc["pubkey"],
        "amount_base": tok["amount"],
        "ui_amount": float(tok["uiAmount"] or 0.0),
        "ui_amount_string": tok.get("uiAmountString", "0"),
        "decimals": tok.get("decimals"),
        "program": acc["account"].get("owner"),
    }


def _collect_program_ids(tx: dict[str, Any]) -> list[str]:
    msg = tx.get("transaction", {}).get("message", {})
    out: list[str] = []
    for ix in msg.get("instructions") or []:
        pid = ix.get("programId")
        if pid:
            out.append(pid)
    return out


def _token_deltas(tx: dict[str, Any], mint: str) -> dict[str, float]:
    meta = tx.get("meta") or {}
    pre: dict[str, float] = {}
    post: dict[str, float] = {}
    for entry in meta.get("preTokenBalances") or []:
        if entry.get("mint") == mint and entry.get("owner"):
            pre[entry["owner"]] = float((entry.get("uiTokenAmount") or {}).get("uiAmount") or 0.0)
    for entry in meta.get("postTokenBalances") or []:
        if entry.get("mint") == mint and entry.get("owner"):
            post[entry["owner"]] = float((entry.get("uiTokenAmount") or {}).get("uiAmount") or 0.0)
    owners = set(pre) | set(post)
    return {o: round(post.get(o, 0.0) - pre.get(o, 0.0), 6) for o in owners}


def detect_mint_creation(owner: str, seen_sigs: set[str]) -> dict[str, Any] | None:
    sigs = get_recent_signatures(owner, limit=15)
    for entry in sigs:
        sig = entry["signature"]
        if sig in seen_sigs or entry.get("err") is not None:
            continue
        tx = get_transaction(sig)
        if not tx:
            continue
        programs = _collect_program_ids(tx)
        if TOKEN_2022_PROGRAM_ID not in programs:
            continue
        post_tb = (tx.get("meta") or {}).get("postTokenBalances") or []
        mint_addr = None
        for tb in post_tb:
            if tb.get("owner") == owner and tb.get("programId") == TOKEN_2022_PROGRAM_ID:
                mint_addr = tb.get("mint")
                break
        if not mint_addr:
            for ix in tx.get("transaction", {}).get("message", {}).get("instructions") or []:
                parsed = ix.get("parsed") or {}
                if isinstance(parsed, dict) and parsed.get("type") in ("initializeMint", "initializeMint2"):
                    mint_addr = (parsed.get("info") or {}).get("mint")
                    break
        if not mint_addr:
            continue
        mint_info = get_mint_details(mint_addr)
        reserve = get_token_balance(owner, mint_addr)
        return {
            "signature": sig,
            "explorer": f"https://explorer.solana.com/tx/{sig}?cluster=devnet",
            "mint": mint_addr,
            "mint_explorer": f"https://explorer.solana.com/address/{mint_addr}?cluster=devnet",
            "mint_info": mint_info,
            "reserve_balance": reserve,
            "top_level_programs": programs,
        }
    return None


def detect_program_tx(
    owner: str,
    seen_sigs: set[str],
    mint: str | None = None,
    beneficiary: str | None = None,
    expect_token_delta: float | None = None,
    expect_zero_token_delta: bool = False,
    include_failed: bool = False,
) -> dict[str, Any] | None:
    sigs = get_recent_signatures(owner, limit=15)
    for entry in sigs:
        sig = entry["signature"]
        if sig in seen_sigs:
            continue
        has_err = entry.get("err") is not None
        if has_err and not include_failed:
            continue
        tx = get_transaction(sig)
        if not tx:
            continue
        programs = _collect_program_ids(tx)
        if PROGRAM_ID not in programs:
            continue
        deltas = _token_deltas(tx, mint) if mint else {}
        ben_delta = deltas.get(beneficiary, 0.0) if beneficiary else 0.0
        if not has_err:
            if expect_token_delta is not None and abs(ben_delta - expect_token_delta) > 1e-6:
                continue
            if expect_zero_token_delta and (TOKEN_2022_PROGRAM_ID in programs or abs(ben_delta) > 1e-6):
                continue
        logs = (tx.get("meta") or {}).get("logMessages") or []
        signers = [
            ak["pubkey"]
            for ak in tx.get("transaction", {}).get("message", {}).get("accountKeys") or []
            if ak.get("signer")
        ]
        return {
            "signature": sig,
            "explorer": f"https://explorer.solana.com/tx/{sig}?cluster=devnet",
            "err": entry.get("err"),
            "slot": tx.get("slot"),
            "block_time": tx.get("blockTime"),
            "signers": signers,
            "top_level_programs": programs,
            "token_deltas": deltas,
            "beneficiary_delta": ben_delta,
            "logs_summary": [l for l in logs if "Instruction:" in l or "Error" in l or "already in use" in l][:12],
        }
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify Taller 2 Devnet state via Solana RPC.")
    parser.add_argument("--owner", default=DEFAULT_OWNER)
    parser.add_argument("--beneficiary", default=DEFAULT_BENEFICIARY)
    parser.add_argument("--mint", required=True)
    args = parser.parse_args()

    out = {
        "owner": args.owner,
        "beneficiary": args.beneficiary,
        "mint": args.mint,
        "mint_info": get_mint_details(args.mint),
        "reserve_balance": get_token_balance(args.owner, args.mint),
        "beneficiary_balance": get_token_balance(args.beneficiary, args.mint),
    }
    print(json.dumps(out, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
